using GamingEdu.API.Services.GameEngines;
using System.Text;
using System.Threading.RateLimiting;
using System.Security.Claims;
using System.IdentityModel.Tokens.Jwt;
using GamingEdu.API.Data;
using GamingEdu.API.Hubs;
using GamingEdu.API.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;
using Microsoft.Extensions.Caching.Memory;

var builder = WebApplication.CreateBuilder(args);

// ─── UPLOAD LIMITS (tài liệu PDF/DOCX giáo trình dung lượng lớn) ─────────────
// Mặc định Kestrel chỉ cho phép body tối đa 30MB → file lớn hơn bị ngắt kết nối (ERR_CONNECTION_RESET).
const long MaxUploadBytes = 200L * 1024 * 1024; // 200MB
builder.WebHost.ConfigureKestrel(options =>
{
    options.Limits.MaxRequestBodySize = MaxUploadBytes;
});
builder.Services.Configure<Microsoft.AspNetCore.Http.Features.FormOptions>(options =>
{
    options.MultipartBodyLengthLimit = MaxUploadBytes;
    options.ValueLengthLimit = int.MaxValue;
});

// ─── CONTROLLERS + JSON ───────────────────────────────────────────────────
builder.Services.AddControllers()
    .AddJsonOptions(opt =>
    {
        opt.JsonSerializerOptions.PropertyNamingPolicy =
            System.Text.Json.JsonNamingPolicy.CamelCase;
    });

// ─── SWAGGER ──────────────────────────────────────────────────────────────
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(c =>
{
    c.SwaggerDoc("v1", new OpenApiInfo
    {
        Title       = "Gaming Edu API",
        Version     = "v1",
        Description = "Backend API cho nền tảng học tập gamified Gaming Edu.\n\n" +
                      "Auth: POST /api/auth/register + /api/auth/login → lấy JWT token.\n" +
                      "SignalR Hub: /hubs/game",
        Contact     = new OpenApiContact { Name = "Gaming Edu Team" },
    });

    // Add JWT Bearer auth button in Swagger UI
    c.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Name         = "Authorization",
        Type         = SecuritySchemeType.ApiKey,
        Scheme       = "Bearer",
        BearerFormat = "JWT",
        In           = ParameterLocation.Header,
        Description  = "Nhập: Bearer {your_jwt_token}",
    });
    c.AddSecurityRequirement(new OpenApiSecurityRequirement
    {
        {
            new OpenApiSecurityScheme
            {
                Reference = new OpenApiReference { Type = ReferenceType.SecurityScheme, Id = "Bearer" }
            },
            Array.Empty<string>()
        }
    });
});

// ─── DATABASE (EF Core + SQL Server) ─────────────────────────────────────
builder.Services.AddDbContext<ApplicationDbContext>(options =>
    options
        .UseSqlServer(
            builder.Configuration.GetConnectionString("DefaultConnection"),
            sqlOptions =>
            {
                sqlOptions.EnableRetryOnFailure(
                    maxRetryCount: 5,
                    maxRetryDelay: TimeSpan.FromSeconds(10),
                    errorNumbersToAdd: null);
            }
        )
        .UseSnakeCaseNamingConvention()
);

// ─── AUTHENTICATION (JWT) ─────────────────────────────────────────────────
var jwtKey = builder.Configuration["Jwt:Key"]
    ?? throw new InvalidOperationException("Jwt:Key is required in appsettings.json");

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer           = true,
            ValidateAudience         = true,
            ValidateLifetime         = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer              = builder.Configuration["Jwt:Issuer"],
            ValidAudience            = builder.Configuration["Jwt:Audience"],
            IssuerSigningKey         = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey)),
            ClockSkew                = TimeSpan.FromMinutes(1),
        };

        // Allow JWT tokens via SignalR query string (?access_token=...) and Validate Single Session
        options.Events = new JwtBearerEvents
        {
            OnMessageReceived = ctx =>
            {
                var accessToken = ctx.Request.Query["access_token"];
                var path        = ctx.HttpContext.Request.Path;
                if (!string.IsNullOrEmpty(accessToken) && path.StartsWithSegments("/hubs"))
                    ctx.Token = accessToken;
                return Task.CompletedTask;
            },
            OnTokenValidated = async ctx =>
            {
                var userId = ctx.Principal?.FindFirst(ClaimTypes.NameIdentifier)?.Value
                    ?? ctx.Principal?.FindFirst(JwtRegisteredClaimNames.Sub)?.Value
                    ?? ctx.Principal?.FindFirst("sub")?.Value;
                var jti = ctx.Principal?.FindFirst(JwtRegisteredClaimNames.Jti)?.Value
                    ?? ctx.Principal?.FindFirst("jti")?.Value;
                if (userId != null && jti != null)
                {
                    var store = ctx.HttpContext.RequestServices.GetRequiredService<ICacheStore>();
                    var activeSession = await store.GetStringAsync($"session:{userId}");
                    if (activeSession == null)
                    {
                        // Cache was reset or server restarted: re-populate session from cryptographically valid token
                        await store.SetStringAsync($"session:{userId}", jti, TimeSpan.FromDays(1));
                    }
                    else if (activeSession != jti)
                    {
                        ctx.Fail("Phiên đăng nhập không hợp lệ hoặc bạn đã đăng nhập ở nơi khác.");
                    }
                }
            },
            OnChallenge = async ctx =>
            {
                if (!ctx.Response.HasStarted)
                {
                    ctx.HandleResponse();
                    ctx.Response.StatusCode = StatusCodes.Status401Unauthorized;
                    ctx.Response.ContentType = "application/json";
                    
                    var message = "Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.";
                    if (ctx.AuthenticateFailure is SecurityTokenExpiredException || ctx.AuthenticateFailure?.Message?.Contains("IDX10223") == true || ctx.AuthenticateFailure?.Message?.Contains("expired") == true)
                    {
                        message = "Phiên đăng nhập của bạn đã hết hạn. Vui lòng đăng nhập lại để tiếp tục.";
                    }
                    else if (ctx.AuthenticateFailure != null && !string.IsNullOrWhiteSpace(ctx.AuthenticateFailure.Message) && !ctx.AuthenticateFailure.Message.StartsWith("IDX"))
                    {
                        message = ctx.AuthenticateFailure.Message;
                    }

                    var result = System.Text.Json.JsonSerializer.Serialize(new
                    {
                        success = false,
                        message = message,
                        data = (object?)null
                    });
                    await ctx.Response.WriteAsync(result);
                }
            }
        };
    });

builder.Services.AddAuthorization(options =>
{
    options.AddPolicy("RequireAdmin", policy => policy.RequireClaim("is_admin", "true"));
});

var redisConn = builder.Configuration.GetConnectionString("Redis");
var useRedis = !string.IsNullOrWhiteSpace(redisConn);

// ─── SIGNALR ──────────────────────────────────────────────────────────────
// 1. Đăng ký dịch vụ SignalR và các Service xử lý logic Hải Chiến
var signalRBuilder = builder.Services.AddSignalR(options =>
{
    options.EnableDetailedErrors = true;
    options.KeepAliveInterval = TimeSpan.FromSeconds(15);
    options.MaximumReceiveMessageSize = 32 * 1024; // 32 KB
});

// Redis backplane: nhiều instance API vẫn broadcast đúng tới người chơi ở instance khác
if (useRedis)
{
    signalRBuilder.AddStackExchangeRedis(redisConn!, o =>
        o.Configuration.ChannelPrefix = StackExchange.Redis.RedisChannel.Literal("GamingEdu"));
}

// ─── CACHING (Redis nếu có cấu hình, fallback MemoryCache) ───────────────
builder.Services.AddMemoryCache();
if (useRedis)
{
    builder.Services.AddSingleton<StackExchange.Redis.IConnectionMultiplexer>(
        _ => StackExchange.Redis.ConnectionMultiplexer.Connect(redisConn!));
    builder.Services.AddSingleton<ICacheStore, RedisCacheStore>();
    builder.Services.AddSingleton<ILeaderboardStore, RedisLeaderboardStore>();
}
else
{
    builder.Services.AddSingleton<ICacheStore, MemoryCacheStore>();
    builder.Services.AddSingleton<ILeaderboardStore, MemoryLeaderboardStore>();
}


// ─── RATE LIMITING ────────────────────────────────────────────────────────
builder.Services.AddRateLimiter(options =>
{
    options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: httpContext.Connection.RemoteIpAddress?.ToString() ?? httpContext.Request.Headers.Host.ToString(),
            factory: partition => new FixedWindowRateLimiterOptions
            {
                AutoReplenishment = true,
                PermitLimit = 100,
                QueueLimit = 0,
                Window = TimeSpan.FromMinutes(1)
            }));
            
    options.AddPolicy("OtpRateLimit", httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            factory: partition => new FixedWindowRateLimiterOptions
            {
                AutoReplenishment = true,
                PermitLimit = builder.Environment.IsDevelopment() ? 100 : 5, // 5 requests per hour in Prod, 100 in Dev
                QueueLimit = 0,
                Window = TimeSpan.FromHours(1)
            }));
    options.RejectionStatusCode = 429;
});

// ─── CORS ─────────────────────────────────────────────────────────────────
// 2. Cấu hình CORS cho phép Frontend kết nối WebSockets / SignalR
// (Lưu ý: SignalR bắt buộc phải có .AllowCredentials() và chỉ định rõ URL của FE)
builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowFrontend", policy =>
    {
        policy
            .SetIsOriginAllowed(_ => true)
            .AllowAnyHeader()
            .AllowAnyMethod()
            .AllowCredentials() // Bắt buộc cho SignalR
            .WithExposedHeaders("Content-Disposition");
    });

    options.AddPolicy("GamingEduFrontend", policy =>
    {
        policy
            .SetIsOriginAllowed(_ => true)
            .AllowAnyHeader()
            .AllowAnyMethod()
            .AllowCredentials()
            .WithExposedHeaders("Content-Disposition");
    });
});

// ─── APPLICATION SERVICES ─────────────────────────────────────────────────
builder.Services.AddScoped<IEmailService, EmailService>();
builder.Services.AddHttpClient<IGeminiApiService, GeminiApiService>(client =>
{
    // Tài liệu dài cần nhiều thời gian để Gemini phân tích
    client.Timeout = TimeSpan.FromMinutes(4);
});
builder.Services.AddScoped<IAuthService,        AuthService>();
builder.Services.AddScoped<IQuizService,        QuizService>();
builder.Services.AddScoped<IRoomService,        RoomService>();
builder.Services.AddScoped<IGroupService,       GroupService>();
builder.Services.AddScoped<IQAService,          QAService>();
builder.Services.AddScoped<INavalMapService,    NavalMapService>();
builder.Services.AddScoped<INavalCombatService, NavalCombatService>();
// ─── 7 CHẾ ĐỘ MULTI-GAME ENGINES ───────────────────────────────────────
builder.Services.AddScoped<IGameModeEngine, HexConquestEngine>();
builder.Services.AddScoped<IGameModeEngine, TowerDefenseEngine>();
builder.Services.AddScoped<IGameModeEngine, DragonBoatEngine>();
builder.Services.AddScoped<IGameModeEngine, RunawayTrainEngine>();
builder.Services.AddScoped<IGameModeEngine, ArtilleryDuelEngine>();
builder.Services.AddScoped<IGameModeEngine, EduAmongUsEngine>();
builder.Services.AddScoped<IGameModeEngine, QuizBombermanEngine>();
builder.Services.AddScoped<IGameEngineFactory, GameEngineFactory>();

// FuzzyMatchingService: stateless, dùng Singleton để tránh allocation mỗi request
builder.Services.AddSingleton<FuzzyMatchingService>();

// Queue Service for Answer processing
builder.Services.AddSingleton<AnswerQueueService>();
builder.Services.AddSingleton<ISlideTimerService, SlideTimerService>();

// Background Service: AI Job Worker (polls ai_jobs table every 10s)
builder.Services.AddHostedService<AIJobWorker>();

// Background Service: Answer Processing Worker (Message Queue simulation)
builder.Services.AddHostedService<AnswerProcessingWorker>();

// Background Service: Auto-close rooms when configured lifetime (15m / 30m / 60m) expires
builder.Services.AddHostedService<RoomExpirationWorker>();

// ─── LOGGING ──────────────────────────────────────────────────────────────
builder.Services.AddLogging(logging =>
{
    logging.ClearProviders();
    logging.AddConsole();
    if (builder.Environment.IsDevelopment())
        logging.SetMinimumLevel(LogLevel.Debug);
});

// ─────────────────────────────────────────────────────────────────────────
var app = builder.Build();
// ─────────────────────────────────────────────────────────────────────────

if (args.Contains("--self-test"))
{
    using var testScope = app.Services.CreateScope();
    var sp = testScope.ServiceProvider;
    var controller = new GamingEdu.API.Controllers.SystemDiagnosticsController(
        sp.GetRequiredService<FuzzyMatchingService>(),
        sp.GetRequiredService<ICacheStore>(),
        sp.GetRequiredService<ILeaderboardStore>(),
        sp.GetRequiredService<IGameEngineFactory>(),
        sp.GetRequiredService<INavalMapService>(),
        sp.GetRequiredService<ApplicationDbContext>(),
        sp.GetRequiredService<IRoomService>(),
        sp.GetRequiredService<INavalCombatService>());
    var actionResult = await controller.RunAutomatedSelfTests() as Microsoft.AspNetCore.Mvc.OkObjectResult;
    Console.WriteLine(System.Text.Json.JsonSerializer.Serialize(actionResult?.Value, new System.Text.Json.JsonSerializerOptions { WriteIndented = true }));
    return;
}

// ─── MIDDLEWARE PIPELINE ──────────────────────────────────────────────────
var forwardedHeadersOptions = new Microsoft.AspNetCore.Builder.ForwardedHeadersOptions
{
    ForwardedHeaders = Microsoft.AspNetCore.HttpOverrides.ForwardedHeaders.XForwardedFor
                     | Microsoft.AspNetCore.HttpOverrides.ForwardedHeaders.XForwardedProto
};
forwardedHeadersOptions.KnownIPNetworks.Clear();
forwardedHeadersOptions.KnownProxies.Clear();
app.UseForwardedHeaders(forwardedHeadersOptions);

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI(c =>
    {
        c.SwaggerEndpoint("/swagger/v1/swagger.json", "Gaming Edu API v1");
        c.RoutePrefix = string.Empty; // Swagger at root URL
    });
}

// Auto-apply migrations on startup (with safe fallback)
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
    try
    {
        await db.Database.MigrateAsync();
    }
    catch (Exception ex)
    {
        var logger = scope.ServiceProvider.GetRequiredService<ILogger<Program>>();
        logger.LogWarning(ex, "MigrateAsync encountered an issue. Falling back to EnsureCreatedAsync.");
        await db.Database.EnsureCreatedAsync();
    }

    // Đảm bảo bảng questions_qa có đầy đủ cột phục vụ Khung Chat & Trả lời Hỏi Đáp 2 chiều
    try
    {
        await db.Database.ExecuteSqlRawAsync(@"
            IF OBJECT_ID('questions_qa', 'U') IS NOT NULL
            BEGIN
                ALTER TABLE questions_qa ALTER COLUMN player_id UNIQUEIDENTIFIER NULL;
                IF COL_LENGTH('questions_qa', 'host_reply') IS NULL
                    ALTER TABLE questions_qa ADD host_reply NVARCHAR(1000) NULL;
                IF COL_LENGTH('questions_qa', 'replied_at') IS NULL
                    ALTER TABLE questions_qa ADD replied_at DATETIME2 NULL;
                IF COL_LENGTH('questions_qa', 'sender_role') IS NULL
                    ALTER TABLE questions_qa ADD sender_role NVARCHAR(20) NOT NULL CONSTRAINT DF_questions_qa_sender_role DEFAULT 'PLAYER';
                IF COL_LENGTH('questions_qa', 'sender_name') IS NULL
                    ALTER TABLE questions_qa ADD sender_name NVARCHAR(100) NULL;
                IF COL_LENGTH('questions_qa', 'sender_avatar') IS NULL
                    ALTER TABLE questions_qa ADD sender_avatar NVARCHAR(500) NULL;
            END
        ");
    }
    catch (Exception ex)
    {
        var logger = scope.ServiceProvider.GetRequiredService<ILogger<Program>>();
        logger.LogWarning(ex, "Non-fatal warning while ensuring questions_qa chat columns.");
    }
}

// Ensure uploads folder exists
var uploadsPath = Path.Combine(app.Environment.WebRootPath ?? Path.Combine(builder.Environment.ContentRootPath, "wwwroot"), "uploads");
if (!Directory.Exists(uploadsPath))
{
    Directory.CreateDirectory(uploadsPath);
}

app.UseStaticFiles();

// CORS must be before Auth
app.UseCors("AllowFrontend");

app.UseRateLimiter();

app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

// ─── SIGNALR HUB ──────────────────────────────────────────────────────────
// 3. Mở endpoint cho NavalWarHub
app.MapHub<GameHub>("/hubs/game");
app.MapHub<NotificationHub>("/hubs/notifications");
app.MapHub<QAHub>("/hubs/qa");
app.MapHub<NavalWarHub>("/hubs/naval-war");
app.MapHub<NavalWarHub>("/hubs/naval");
app.MapHub<MultiGameHub>("/hubs/multi-game");

app.Run();
