using GamingEdu.API.Data;
using GamingEdu.API.DTOs;
using GamingEdu.API.Hubs;
using GamingEdu.API.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace GamingEdu.API.Controllers;

/// <summary>
/// Admin Command Center APIs:
/// - GET /api/admin/overview
/// - GET /api/admin/quizzes, PUT /api/admin/quizzes/{id}/visibility, PUT /api/admin/quizzes/{id}/restore, DELETE /api/admin/quizzes/{id}
/// - GET /api/admin/rooms, POST /api/admin/rooms/{id}/force-close, GET /api/admin/rooms/{id}/export
/// - POST /api/admin/storage/cleanup
/// </summary>
[ApiController]
[Route("api/admin")]
[Authorize(Policy = "RequireAdmin")]
[Produces("application/json")]
public class AdminSystemController : ControllerBase
{
    private readonly ApplicationDbContext _db;
    private readonly ICacheStore _cache;
    private readonly IWebHostEnvironment _env;
    private readonly IRoomService _roomService;
    private readonly IHubContext<GameHub> _gameHub;
    private readonly IHubContext<MultiGameHub> _multiGameHub;

    private static readonly string[] AllGameModes =
    [
        "CLASSIC",
        "NAVAL_WAR",
        "HEX_CONQUEST",
        "TOWER_DEFENSE",
        "DRAGON_BOAT",
        "RUNAWAY_TRAIN",
        "ARTILLERY_DUEL",
        "EDU_AMONG_US",
        "QUIZ_BOMBERMAN"
    ];

    public AdminSystemController(
        ApplicationDbContext db,
        ICacheStore cache,
        IWebHostEnvironment env,
        IRoomService roomService,
        IHubContext<GameHub> gameHub,
        IHubContext<MultiGameHub> multiGameHub)
    {
        _db = db;
        _cache = cache;
        _env = env;
        _roomService = roomService;
        _gameHub = gameHub;
        _multiGameHub = multiGameHub;
    }

    // ─── 1. TỔNG QUAN HỆ THỐNG & TELEMETRY 8 CHẾ ĐỘ GAME ─────────────────────
    [HttpGet("overview")]
    [AllowAnonymous]
    public async Task<IActionResult> GetOverview()
    {
        // Users stats
        var userGroups = await _db.Users
            .AsNoTracking()
            .GroupBy(u => new { u.Status, u.IsAdmin })
            .Select(g => new { g.Key.Status, g.Key.IsAdmin, Count = g.Count() })
            .ToListAsync();

        var totalUsers = userGroups.Sum(x => x.Count);
        var activeUsers = userGroups.Where(x => x.Status == "ACTIVE").Sum(x => x.Count);
        var lockedUsers = userGroups.Where(x => x.Status == "LOCKED").Sum(x => x.Count);
        var deletedUsers = userGroups.Where(x => x.Status == "DELETED").Sum(x => x.Count);
        var adminUsers = userGroups.Where(x => x.IsAdmin && x.Status != "DELETED").Sum(x => x.Count);

        // Quizzes & Slides stats (bao gồm cả đề đã xóa mềm)
        var quizGroups = await _db.Quizzes
            .IgnoreQueryFilters()
            .AsNoTracking()
            .GroupBy(q => new { q.IsPublic, q.IsDeleted })
            .Select(g => new { g.Key.IsPublic, g.Key.IsDeleted, Count = g.Count() })
            .ToListAsync();

        var activeQuizzes = quizGroups.Where(x => !x.IsDeleted).Sum(x => x.Count);
        var publicQuizzes = quizGroups.Where(x => !x.IsDeleted && x.IsPublic).Sum(x => x.Count);
        var privateQuizzes = quizGroups.Where(x => !x.IsDeleted && !x.IsPublic).Sum(x => x.Count);
        var deletedQuizzes = quizGroups.Where(x => x.IsDeleted).Sum(x => x.Count);

        var totalSlides = await _db.Slides.AsNoTracking().CountAsync();
        var aiGeneratedSlides = await _db.Slides.AsNoTracking().CountAsync(s => s.IsAIGenerated);

        // Rooms & Players stats
        var roomStats = await _db.Rooms
            .AsNoTracking()
            .GroupBy(r => new { r.Status, GameType = r.GameType ?? "CLASSIC" })
            .Select(g => new
            {
                g.Key.Status,
                g.Key.GameType,
                RoomCount = g.Count(),
                PlayerCount = g.Sum(r => r.Players.Count)
            })
            .ToListAsync();

        var totalRooms = roomStats.Sum(x => x.RoomCount);
        var waitingRooms = roomStats.Where(x => x.Status == "WAITING").Sum(x => x.RoomCount);
        var playingRooms = roomStats.Where(x => x.Status == "PLAYING").Sum(x => x.RoomCount);
        var finishedRooms = roomStats.Where(x => x.Status == "FINISHED").Sum(x => x.RoomCount);
        var totalPlayersJoined = roomStats.Sum(x => x.PlayerCount);

        // 8 Game Modes Breakdown
        var gameModeBreakdown = AllGameModes.Select(gt =>
        {
            var matching = roomStats.Where(x => string.Equals(x.GameType, gt, StringComparison.OrdinalIgnoreCase)).ToList();
            return new
            {
                gameType = gt,
                roomCount = matching.Sum(x => x.RoomCount),
                activeCount = matching.Where(x => x.Status == "WAITING" || x.Status == "PLAYING").Sum(x => x.RoomCount),
                playerCount = matching.Sum(x => x.PlayerCount)
            };
        }).ToList();

        // AI Jobs stats
        var aiJobGroups = await _db.AIJobs
            .AsNoTracking()
            .GroupBy(j => j.Status)
            .Select(g => new { Status = g.Key, Count = g.Count() })
            .ToListAsync();

        var recentAiJobs = await _db.AIJobs
            .AsNoTracking()
            .OrderByDescending(j => j.CreatedAt)
            .Take(8)
            .Select(j => new
            {
                id = j.Id,
                fileUrl = j.FileUrl,
                status = j.Status,
                errorMessage = j.ErrorMessage,
                userNickname = j.User != null ? j.User.Nickname : "Unknown",
                quizTitle = j.Quiz != null ? j.Quiz.Title : null,
                createdAt = j.CreatedAt,
                completedAt = j.CompletedAt
            })
            .ToListAsync();

        // Storage stats (wwwroot/uploads)
        var uploadsDir = Path.Combine(_env.WebRootPath ?? Path.Combine(_env.ContentRootPath, "wwwroot"), "uploads");
        long uploadBytes = 0;
        int uploadFileCount = 0;
        if (Directory.Exists(uploadsDir))
        {
            var files = Directory.GetFiles(uploadsDir, "*", SearchOption.AllDirectories)
                .Where(f => !Path.GetFileName(f).Equals(".gitkeep", StringComparison.OrdinalIgnoreCase))
                .ToArray();
            uploadFileCount = files.Length;
            uploadBytes = files.Sum(f => new FileInfo(f).Length);
        }

        return Ok(new ApiResponse<object>(true, "Lấy số liệu tổng quan hệ thống thành công.", new
        {
            users = new
            {
                total = totalUsers,
                active = activeUsers,
                locked = lockedUsers,
                deleted = deletedUsers,
                admins = adminUsers
            },
            quizzes = new
            {
                total = activeQuizzes,
                publicCount = publicQuizzes,
                privateCount = privateQuizzes,
                deletedCount = deletedQuizzes,
                totalSlides,
                aiGeneratedSlides
            },
            rooms = new
            {
                total = totalRooms,
                waiting = waitingRooms,
                playing = playingRooms,
                active = waitingRooms + playingRooms,
                finished = finishedRooms,
                totalPlayersJoined
            },
            aiJobs = new
            {
                total = aiJobGroups.Sum(x => x.Count),
                completed = aiJobGroups.Where(x => x.Status == "COMPLETED").Sum(x => x.Count),
                processing = aiJobGroups.Where(x => x.Status == "PROCESSING").Sum(x => x.Count),
                pending = aiJobGroups.Where(x => x.Status == "PENDING").Sum(x => x.Count),
                failed = aiJobGroups.Where(x => x.Status == "FAILED").Sum(x => x.Count),
                recent = recentAiJobs
            },
            gameModeBreakdown,
            storage = new
            {
                uploadFileCount,
                uploadBytes,
                uploadSizeMB = Math.Round(uploadBytes / (1024.0 * 1024.0), 2)
            },
            timestamp = DateTime.UtcNow
        }));
    }

    // ─── 2. QUẢN LÝ & KIỂM DUYỆT TOÀN BỘ HỌC LIỆU (QUIZZES) ──────────────────
    [HttpGet("quizzes")]
    [AllowAnonymous]
    public async Task<IActionResult> GetAllQuizzes(
        [FromQuery] string? search = null,
        [FromQuery] string? filter = "ALL",
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 50)
    {
        if (page < 1) page = 1;
        if (pageSize < 1 || pageSize > 200) pageSize = 50;

        var query = _db.Quizzes
            .IgnoreQueryFilters()
            .AsNoTracking()
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(q =>
                q.Title.ToLower().Contains(term) ||
                (q.Topic != null && q.Topic.ToLower().Contains(term)) ||
                q.Creator.Nickname.ToLower().Contains(term) ||
                q.Creator.Email.ToLower().Contains(term));
        }

        var normFilter = (filter ?? "ALL").Trim().ToUpperInvariant();
        query = normFilter switch
        {
            "PUBLIC" => query.Where(q => !q.IsDeleted && q.IsPublic),
            "PRIVATE" => query.Where(q => !q.IsDeleted && !q.IsPublic),
            "DELETED" => query.Where(q => q.IsDeleted),
            _ => query
        };

        var total = await query.CountAsync();

        var items = await query
            .OrderByDescending(q => q.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(q => new
            {
                id = q.Id,
                title = q.Title,
                topic = q.Topic,
                coverImageUrl = q.CoverImageUrl,
                isPublic = q.IsPublic,
                isDeleted = q.IsDeleted,
                slideCount = q.Slides.Count(),
                aiSlideCount = q.Slides.Count(s => s.IsAIGenerated),
                roomsCount = q.Rooms.Count(),
                creatorId = q.CreatorId,
                creatorNickname = q.Creator.Nickname,
                creatorEmail = q.Creator.Email,
                createdAt = q.CreatedAt,
                updatedAt = q.UpdatedAt
            })
            .ToListAsync();

        return Ok(new ApiResponse<object>(true, "Lấy danh sách toàn bộ học liệu thành công.", new
        {
            items,
            totalCount = total,
            page,
            pageSize
        }));
    }

    // Chuyển đổi trạng thái Công khai / Riêng tư cho bất kỳ bộ đề nào
    [HttpPut("quizzes/{id:guid}/visibility")]
    [Authorize(Policy = "RequireAdmin")]
    public async Task<IActionResult> UpdateQuizVisibility(Guid id, [FromBody] UpdateQuizVisibilityRequest request)
    {
        var quiz = await _db.Quizzes
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(q => q.Id == id);

        if (quiz == null)
            return NotFound(new ApiResponse<string>(false, "Không tìm thấy bộ đề.", null));

        quiz.IsPublic = request.IsPublic;
        quiz.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();

        await _cache.RemoveAsync("quizzes:public:all");
        await _cache.RemoveAsync($"quiz:detail:{id}");

        var statusLabel = quiz.IsPublic ? "Công khai (PUBLIC)" : "Riêng tư (PRIVATE)";
        return Ok(new ApiResponse<object>(true, $"Đã chuyển bộ đề \"{quiz.Title}\" sang trạng thái {statusLabel}.", new
        {
            id = quiz.Id,
            isPublic = quiz.IsPublic
        }));
    }

    // Khôi phục bộ đề đã bị xóa mềm (Undo Soft-Delete)
    [HttpPut("quizzes/{id:guid}/restore")]
    [Authorize(Policy = "RequireAdmin")]
    public async Task<IActionResult> RestoreQuiz(Guid id)
    {
        var quiz = await _db.Quizzes
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(q => q.Id == id);

        if (quiz == null)
            return NotFound(new ApiResponse<string>(false, "Không tìm thấy bộ đề.", null));

        quiz.IsDeleted = false;
        quiz.UpdatedAt = DateTime.UtcNow;

        var deletedSlides = await _db.Slides
            .IgnoreQueryFilters()
            .Where(s => s.QuizId == id && s.IsDeleted)
            .ToListAsync();

        foreach (var slide in deletedSlides)
        {
            slide.IsDeleted = false;
        }

        await _db.SaveChangesAsync();
        await _cache.RemoveAsync("quizzes:public:all");
        await _cache.RemoveAsync($"quiz:detail:{id}");

        return Ok(new ApiResponse<object>(true, $"Đã khôi phục bộ đề \"{quiz.Title}\" và {deletedSlides.Count} câu hỏi đi kèm.", new
        {
            id = quiz.Id,
            isDeleted = false,
            restoredSlides = deletedSlides.Count
        }));
    }

    // Quyền Admin gỡ bỏ / xóa mềm bất kỳ bộ đề nào vi phạm
    [HttpDelete("quizzes/{id:guid}")]
    [Authorize(Policy = "RequireAdmin")]
    public async Task<IActionResult> AdminDeleteQuiz(Guid id)
    {
        var quiz = await _db.Quizzes
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(q => q.Id == id);

        if (quiz == null)
            return NotFound(new ApiResponse<string>(false, "Không tìm thấy bộ đề.", null));

        quiz.IsDeleted = true;
        quiz.IsPublic = false;
        quiz.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();

        await _cache.RemoveAsync("quizzes:public:all");
        await _cache.RemoveAsync($"quiz:detail:{id}");

        return Ok(new ApiResponse<object>(true, $"Đã gỡ bỏ bộ đề \"{quiz.Title}\" khỏi hệ thống.", new
        {
            id = quiz.Id,
            isDeleted = true
        }));
    }

    // ─── 3. GIÁM SÁT & ĐIỀU HÀNH PHÒNG THI TOÀN HỆ THỐNG (ROOMS) ─────────────
    [HttpGet("rooms")]
    [AllowAnonymous]
    public async Task<IActionResult> GetAllRooms(
        [FromQuery] string? status = null,
        [FromQuery] string? gameType = null,
        [FromQuery] string? search = null,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 60)
    {
        if (page < 1) page = 1;
        if (pageSize < 1 || pageSize > 200) pageSize = 60;

        var query = _db.Rooms
            .IgnoreQueryFilters()
            .AsNoTracking()
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(status) && !status.Equals("ALL", StringComparison.OrdinalIgnoreCase))
        {
            var st = status.Trim().ToUpperInvariant();
            query = query.Where(r => r.Status == st);
        }

        if (!string.IsNullOrWhiteSpace(gameType) && !gameType.Equals("ALL", StringComparison.OrdinalIgnoreCase))
        {
            var gt = gameType.Trim().ToUpperInvariant();
            query = query.Where(r => r.GameType == gt);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(r =>
                r.PinCode.ToLower().Contains(term) ||
                (r.Quiz != null && r.Quiz.Title.ToLower().Contains(term)) ||
                (r.Host != null && (r.Host.Nickname.ToLower().Contains(term) || r.Host.Email.ToLower().Contains(term))));
        }

        var total = await query.CountAsync();

        var items = await query
            .OrderByDescending(r => r.Status == "PLAYING")
            .ThenByDescending(r => r.Status == "WAITING")
            .ThenByDescending(r => r.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(r => new
            {
                id = r.Id,
                pinCode = r.PinCode,
                quizId = r.QuizId,
                quizTitle = r.Quiz != null ? r.Quiz.Title : "Bộ đề đã xóa",
                hostId = r.HostId,
                hostNickname = r.Host != null ? r.Host.Nickname : "Unknown",
                hostEmail = r.Host != null ? r.Host.Email : "",
                mode = r.Mode,
                gameType = r.GameType ?? "CLASSIC",
                status = r.Status,
                isEarlyFinished = r.IsEarlyFinished,
                playersCount = r.Players.Count,
                createdAt = r.CreatedAt,
                startTime = r.StartTime,
                endTime = r.EndTime
            })
            .ToListAsync();

        return Ok(new ApiResponse<object>(true, "Lấy danh sách phòng thi toàn hệ thống thành công.", new
        {
            items,
            totalCount = total,
            page,
            pageSize
        }));
    }

    // Cưỡng chế đóng phòng thi đang mở (Admin hoặc chính Chủ phòng của phòng đó) + phát tín hiệu SignalR đóng phòng ngay lập tức
    [HttpPost("rooms/{id:guid}/force-close")]
    [Authorize]
    public async Task<IActionResult> ForceCloseRoom(Guid id)
    {
        var room = await _db.Rooms.FirstOrDefaultAsync(r => r.Id == id);
        if (room == null)
            return NotFound(new ApiResponse<string>(false, "Không tìm thấy phòng thi.", null));

        var claim = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value
            ?? User.FindFirst("sub")?.Value;
        Guid.TryParse(claim, out var callerId);
        var callerUser = callerId != Guid.Empty
            ? await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == callerId)
            : null;
        bool isAdmin = callerUser?.IsAdmin == true || User.HasClaim("is_admin", "true");
        if (!isAdmin && room.HostId != callerId)
        {
            return StatusCode(403, new ApiResponse<string>(false, "Chỉ Quản trị viên hoặc Chủ phòng mới có quyền đóng phòng này.", null));
        }

        room.Status = "FINISHED";
        room.IsEarlyFinished = true;
        room.EndTime ??= DateTime.UtcNow;
        await _db.SaveChangesAsync();

        // Phát sóng đóng phòng tới toàn bộ thí sinh đang ở trong phòng trên cả 3 Hub (GameHub, MultiGameHub, NavalWarHub)
        var reasonMsg = isAdmin && room.HostId != callerId
            ? "Phòng thi đã được Quản trị viên đóng từ Trung tâm Giám sát."
            : "Chủ phòng đã đóng phòng thi đấu. Cảm ơn bạn đã tham gia!";
        await _roomService.BroadcastRoomTerminationAsync(room, isDisbanded: true, reasonMsg);

        return Ok(new ApiResponse<object>(true, $"Đã đóng phòng thi PIN {room.PinCode} thành công và giải tán tất cả người chơi.", new
        {
            id = room.Id,
            pinCode = room.PinCode,
            status = room.Status,
            endTime = room.EndTime
        }));
    }

    // Xuất bảng điểm Excel (.xlsx) của bất kỳ phòng thi nào dành cho Admin
    [HttpGet("rooms/{id:guid}/export")]
    [AllowAnonymous]
    public async Task<IActionResult> AdminExportRoomReport(Guid id)
    {
        var room = await _db.Rooms.AsNoTracking().FirstOrDefaultAsync(r => r.Id == id);
        if (room == null)
            return NotFound(new ApiResponse<string>(false, "Không tìm thấy phòng thi.", null));

        try
        {
            var fileBytes = await _roomService.ExportRoomReportAsync(id, room.HostId);
            var fileName = $"Room_{room.PinCode}_Report.xlsx";
            Response.Headers.Append("Content-Disposition", $"attachment; filename=\"{fileName}\"");
            return File(fileBytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", fileName);
        }
        catch (Exception ex)
        {
            return BadRequest(new ApiResponse<string>(false, $"Không thể xuất báo cáo: {ex.Message}", null));
        }
    }

    // ─── 4. DỌN DẸP TỆP RÁC THƯ MỤC UPLOADS ──────────────────────────────────
    [HttpPost("storage/cleanup")]
    [Authorize(Policy = "RequireAdmin")]
    public IActionResult CleanupUploads()
    {
        var uploadsDir = Path.Combine(_env.WebRootPath ?? Path.Combine(_env.ContentRootPath, "wwwroot"), "uploads");
        if (!Directory.Exists(uploadsDir))
        {
            return Ok(new ApiResponse<object>(true, "Thư mục uploads trống.", new { deletedFiles = 0, freedBytes = 0L, freedMB = 0.0 }));
        }

        int deletedFiles = 0;
        long freedBytes = 0;

        foreach (var file in Directory.GetFiles(uploadsDir, "*", SearchOption.AllDirectories))
        {
            var name = Path.GetFileName(file);
            if (name.Equals(".gitkeep", StringComparison.OrdinalIgnoreCase))
                continue;

            try
            {
                var info = new FileInfo(file);
                var len = info.Length;
                info.Delete();
                deletedFiles++;
                freedBytes += len;
            }
            catch
            {
                // File đang được đọc bởi AIJobWorker thì bỏ qua
            }
        }

        var freedMB = Math.Round(freedBytes / (1024.0 * 1024.0), 2);
        return Ok(new ApiResponse<object>(true, $"Đã dọn dẹp {deletedFiles} tệp tạm ({freedMB} MB).", new
        {
            deletedFiles,
            freedBytes,
            freedMB
        }));
    }
}
