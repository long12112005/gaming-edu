using GamingEdu.API.Data;
using GamingEdu.API.DTOs;
using GamingEdu.API.Models;
using Microsoft.EntityFrameworkCore;

namespace GamingEdu.API.Services;

public class QAService : IQAService
{
    private readonly ApplicationDbContext _db;

    public QAService(ApplicationDbContext db)
    {
        _db = db;
    }

    private static QuestionQADto MapToDto(QuestionQA qa)
    {
        string senderRole = string.IsNullOrWhiteSpace(qa.SenderRole) ? "PLAYER" : qa.SenderRole;
        string displayName = !string.IsNullOrWhiteSpace(qa.SenderName)
            ? qa.SenderName!
            : qa.Player?.Nickname
              ?? (senderRole == "HOST" ? "Chủ Phòng" : "Người tham gia");
        string? avatar = !string.IsNullOrWhiteSpace(qa.SenderAvatar)
            ? qa.SenderAvatar
            : qa.Player?.AvatarUrl;
        bool isPinned = qa.Status == "PINNED";
        bool isResolved = qa.Status == "RESOLVED" || !string.IsNullOrWhiteSpace(qa.HostReply);

        return new QuestionQADto(
            qa.Id,
            qa.RoomId,
            qa.PlayerId,
            displayName,
            displayName,
            avatar,
            qa.Content,
            qa.Upvotes,
            qa.Status,
            qa.CreatedAt,
            senderRole,
            qa.HostReply,
            qa.RepliedAt,
            isPinned,
            isResolved
        );
    }

    public async Task<QuestionQADto> AskQuestionAsync(
        Guid roomId,
        Guid? playerId,
        string content,
        string? fallbackNickname = null,
        string? fallbackAvatar = null)
    {
        if (string.IsNullOrWhiteSpace(content))
            throw new ArgumentException("Nội dung tin nhắn không được để trống.");

        var roomExists = await _db.Rooms.AsNoTracking().AnyAsync(r => r.Id == roomId);
        if (!roomExists)
            throw new KeyNotFoundException("Không tìm thấy phòng chơi.");

        RoomPlayer? player = null;
        if (playerId.HasValue && playerId.Value != Guid.Empty)
        {
            player = await _db.RoomPlayers.FirstOrDefaultAsync(
                rp => rp.Id == playerId.Value && rp.RoomId == roomId);
        }

        string senderName = player?.Nickname
            ?? (!string.IsNullOrWhiteSpace(fallbackNickname) ? fallbackNickname.Trim() : "Người tham gia");
        string? senderAvatar = player?.AvatarUrl
            ?? (!string.IsNullOrWhiteSpace(fallbackAvatar) ? fallbackAvatar.Trim() : null);

        var qa = new QuestionQA
        {
            Id = Guid.NewGuid(),
            RoomId = roomId,
            PlayerId = player?.Id,
            SenderRole = "PLAYER",
            SenderName = senderName,
            SenderAvatar = senderAvatar,
            Content = content.Trim(),
            Status = "PENDING",
            CreatedAt = DateTime.UtcNow,
            Upvotes = 0
        };

        _db.QuestionsQA.Add(qa);
        await _db.SaveChangesAsync();

        qa.Player = player;
        return MapToDto(qa);
    }

    public async Task<QuestionQADto> SendHostMessageAsync(Guid roomId, Guid hostId, string content)
    {
        if (string.IsNullOrWhiteSpace(content))
            throw new ArgumentException("Nội dung tin nhắn không được để trống.");

        var room = await _db.Rooms.AsNoTracking().FirstOrDefaultAsync(r => r.Id == roomId)
            ?? throw new KeyNotFoundException("Không tìm thấy phòng chơi.");

        if (room.HostId != hostId)
            throw new UnauthorizedAccessException("Chỉ chủ phòng mới có quyền gửi thông báo Chủ phòng.");

        var hostUser = await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == hostId);
        string hostName = !string.IsNullOrWhiteSpace(hostUser?.Nickname)
            ? hostUser.Nickname
            : "Chủ Phòng";

        var qa = new QuestionQA
        {
            Id = Guid.NewGuid(),
            RoomId = roomId,
            PlayerId = null,
            SenderRole = "HOST",
            SenderName = hostName,
            SenderAvatar = hostUser?.AvatarUrl,
            Content = content.Trim(),
            Status = "HOST_MSG",
            CreatedAt = DateTime.UtcNow,
            Upvotes = 0
        };

        _db.QuestionsQA.Add(qa);
        await _db.SaveChangesAsync();

        return MapToDto(qa);
    }

    public async Task<QuestionQADto> ReplyQuestionAsync(
        Guid roomId,
        Guid hostId,
        Guid questionId,
        string replyContent)
    {
        if (string.IsNullOrWhiteSpace(replyContent))
            throw new ArgumentException("Vui lòng nhập nội dung câu trả lời.");

        var room = await _db.Rooms.AsNoTracking().FirstOrDefaultAsync(r => r.Id == roomId)
            ?? throw new KeyNotFoundException("Không tìm thấy phòng chơi.");

        if (room.HostId != hostId)
            throw new UnauthorizedAccessException("Chỉ chủ phòng mới có quyền trả lời câu hỏi.");

        var qa = await _db.QuestionsQA
            .Include(q => q.Player)
            .FirstOrDefaultAsync(q => q.Id == questionId && q.RoomId == roomId)
            ?? throw new KeyNotFoundException("Không tìm thấy câu hỏi cần trả lời.");

        qa.HostReply = replyContent.Trim();
        qa.RepliedAt = DateTime.UtcNow;
        if (qa.Status == "PENDING")
        {
            qa.Status = "RESOLVED";
        }

        await _db.SaveChangesAsync();
        return MapToDto(qa);
    }

    public async Task<int> UpvoteQuestionAsync(Guid roomId, Guid questionId)
    {
        var qa = await _db.QuestionsQA.FirstOrDefaultAsync(q => q.Id == questionId && q.RoomId == roomId)
            ?? throw new KeyNotFoundException("Không tìm thấy tin nhắn.");

        qa.Upvotes += 1;
        await _db.SaveChangesAsync();

        return qa.Upvotes;
    }

    public async Task PinQuestionAsync(Guid roomId, Guid hostId, Guid questionId, bool isPinned)
    {
        var room = await _db.Rooms.FindAsync(roomId) ?? throw new KeyNotFoundException("Không tìm thấy phòng.");
        if (room.HostId != hostId) throw new UnauthorizedAccessException("Chỉ chủ phòng mới có quyền ghim tin nhắn.");

        var qa = await _db.QuestionsQA.FirstOrDefaultAsync(q => q.Id == questionId && q.RoomId == roomId)
            ?? throw new KeyNotFoundException("Không tìm thấy tin nhắn.");

        if (isPinned)
        {
            var currentlyPinned = await _db.QuestionsQA
                .Where(q => q.RoomId == roomId && q.Status == "PINNED")
                .ToListAsync();
            foreach (var p in currentlyPinned)
            {
                p.Status = p.SenderRole == "HOST"
                    ? "HOST_MSG"
                    : (!string.IsNullOrWhiteSpace(p.HostReply) ? "RESOLVED" : "PENDING");
            }
            qa.Status = "PINNED";
        }
        else
        {
            qa.Status = qa.SenderRole == "HOST"
                ? "HOST_MSG"
                : (!string.IsNullOrWhiteSpace(qa.HostReply) ? "RESOLVED" : "PENDING");
        }

        await _db.SaveChangesAsync();
    }

    public async Task HideQuestionAsync(Guid roomId, Guid hostId, Guid questionId)
    {
        var room = await _db.Rooms.FindAsync(roomId) ?? throw new KeyNotFoundException("Không tìm thấy phòng.");
        if (room.HostId != hostId) throw new UnauthorizedAccessException("Chỉ chủ phòng mới có quyền ẩn tin nhắn.");

        var qa = await _db.QuestionsQA.FirstOrDefaultAsync(q => q.Id == questionId && q.RoomId == roomId)
            ?? throw new KeyNotFoundException("Không tìm thấy tin nhắn.");

        qa.Status = "HIDDEN";
        await _db.SaveChangesAsync();
    }

    public async Task ResolveQuestionAsync(Guid roomId, Guid hostId, Guid questionId)
    {
        var room = await _db.Rooms.FindAsync(roomId) ?? throw new KeyNotFoundException("Không tìm thấy phòng.");
        if (room.HostId != hostId) throw new UnauthorizedAccessException("Chỉ chủ phòng mới có quyền đánh dấu đã giải đáp.");

        var qa = await _db.QuestionsQA.FirstOrDefaultAsync(q => q.Id == questionId && q.RoomId == roomId)
            ?? throw new KeyNotFoundException("Không tìm thấy tin nhắn.");

        qa.Status = "RESOLVED";
        await _db.SaveChangesAsync();
    }

    public async Task<IEnumerable<QuestionQADto>> GetQuestionsAsync(Guid roomId)
    {
        var items = await _db.QuestionsQA
            .AsNoTracking()
            .Include(q => q.Player)
            .Where(q => q.RoomId == roomId && q.Status != "HIDDEN")
            .OrderBy(q => q.CreatedAt)
            .ToListAsync();

        return items.Select(MapToDto).ToList();
    }
}
