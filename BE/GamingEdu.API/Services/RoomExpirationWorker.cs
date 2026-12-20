using GamingEdu.API.Data;
using Microsoft.EntityFrameworkCore;

namespace GamingEdu.API.Services;

/// <summary>
/// Background Worker tự động kiểm tra và đóng các phòng thi đã hết thời gian tồn tại (15p / 30p / 60p hoặc hạn giải đấu),
/// đồng thời phát sóng SignalR giải tán người chơi theo thời gian thực ngay cả khi Chủ phòng đã đóng trình duyệt.
/// </summary>
public class RoomExpirationWorker : BackgroundService
{
    private readonly IServiceProvider _serviceProvider;
    private readonly ILogger<RoomExpirationWorker> _logger;

    public RoomExpirationWorker(
        IServiceProvider serviceProvider,
        ILogger<RoomExpirationWorker> logger)
    {
        _serviceProvider = serviceProvider;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        _logger.LogInformation("RoomExpirationWorker started (checking expired rooms every 5s).");
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(5));

        while (!stoppingToken.IsCancellationRequested && await timer.WaitForNextTickAsync(stoppingToken))
        {
            try
            {
                using var scope = _serviceProvider.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
                var roomService = scope.ServiceProvider.GetRequiredService<IRoomService>();

                var now = DateTime.UtcNow;
                var expiredRooms = await db.Rooms
                    .Where(r => r.Status != "FINISHED" && r.EndTime != null && r.EndTime <= now)
                    .ToListAsync(stoppingToken);

                if (expiredRooms.Count == 0)
                    continue;

                foreach (var room in expiredRooms)
                {
                    room.Status = "FINISHED";
                    room.IsEarlyFinished = true;
                }

                await db.SaveChangesAsync(stoppingToken);

                foreach (var room in expiredRooms)
                {
                    _logger.LogInformation(
                        "Auto-closed expired room PIN={PinCode} (Id={RoomId}, EndTime={EndTime:O})",
                        room.PinCode, room.Id, room.EndTime);

                    await roomService.BroadcastRoomTerminationAsync(
                        room,
                        isDisbanded: true,
                        "⏰ Phòng thi đấu đã hết thời gian tồn tại và tự động đóng lại!");
                }
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "RoomExpirationWorker encountered an error while checking expired rooms.");
            }
        }
    }
}
