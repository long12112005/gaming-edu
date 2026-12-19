using System.Security.Claims;
using GamingEdu.API.DTOs;
using GamingEdu.API.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GamingEdu.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class GroupsController : ControllerBase
{
    private readonly IGroupService _groupService;

    public GroupsController(IGroupService groupService)
    {
        _groupService = groupService;
    }

    private Guid GetCurrentUserId()
    {
        var raw = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        return Guid.Parse(raw!);
    }

    [HttpGet]
    public async Task<IActionResult> GetMyGroups()
    {
        var groups = await _groupService.GetMyGroupsAsync(GetCurrentUserId());
        return Ok(new ApiResponse<IEnumerable<GroupDto>>(true, "Success", groups));
    }

    [HttpPost]
    public async Task<IActionResult> CreateGroup([FromBody] CreateGroupRequest request)
    {
        var group = await _groupService.CreateGroupAsync(GetCurrentUserId(), request);
        return CreatedAtAction(nameof(GetMyGroups), new ApiResponse<GroupDto>(true, "Nhóm đã được tạo thành công.", group));
    }

    [HttpPost("join")]
    public async Task<IActionResult> RequestJoinGroup([FromBody] JoinGroupRequest request)
    {
        try
        {
            await _groupService.RequestJoinGroupAsync(GetCurrentUserId(), request.GroupCode.Trim());
            return Ok(new ApiResponse<string>(true, "Yêu cầu gia nhập đã được gửi tới chủ phòng.", null));
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new ApiResponse<string>(false, ex.Message, null));
        }
    }

    [HttpGet("{id:guid}")]
    [ProducesResponseType(typeof(ApiResponse<GroupDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiResponse<string>), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetGroupById(Guid id)
    {
        var group = await _groupService.GetGroupByIdAsync(GetCurrentUserId(), id);
        if (group == null)
            return NotFound(new ApiResponse<string>(false, "Không tìm thấy nhóm.", null));
        return Ok(new ApiResponse<GroupDto>(true, "Success", group));
    }

    [HttpGet("{groupId}/members")]
    public async Task<IActionResult> GetGroupMembers(Guid groupId)
    {
        var members = await _groupService.GetGroupMembersAsync(groupId);
        return Ok(new ApiResponse<IEnumerable<GroupMemberDto>>(true, "Success", members));
    }

    [HttpPut("{groupId}/members/{memberId}")]
    public async Task<IActionResult> RespondJoinRequest(Guid groupId, Guid memberId, [FromBody] RespondJoinRequest request)
    {
        try
        {
            await _groupService.ApproveOrRejectJoinRequestAsync(GetCurrentUserId(), groupId, memberId, request.IsApproved);
            return Ok(new ApiResponse<string>(true, "Đã xử lý yêu cầu gia nhập.", null));
        }
        catch (Exception ex)
        {
            return BadRequest(new ApiResponse<string>(false, ex.Message, null));
        }
    }

    [HttpPut("{groupId}/members/{memberId}/approve")]
    public async Task<IActionResult> ApproveMember(Guid groupId, Guid memberId)
    {
        try
        {
            await _groupService.ApproveOrRejectJoinRequestAsync(GetCurrentUserId(), groupId, memberId, true);
            return Ok(new ApiResponse<string>(true, "Đã duyệt thành viên thành công.", null));
        }
        catch (Exception ex)
        {
            return BadRequest(new ApiResponse<string>(false, ex.Message, null));
        }
    }

    [HttpPut("{groupId}/members/{memberId}/reject")]
    public async Task<IActionResult> RejectMember(Guid groupId, Guid memberId)
    {
        try
        {
            await _groupService.ApproveOrRejectJoinRequestAsync(GetCurrentUserId(), groupId, memberId, false);
            return Ok(new ApiResponse<string>(true, "Đã từ chối yêu cầu gia nhập.", null));
        }
        catch (Exception ex)
        {
            return BadRequest(new ApiResponse<string>(false, ex.Message, null));
        }
    }

    [HttpDelete("{groupId}/members/{memberId}")]
    public async Task<IActionResult> RemoveMember(Guid groupId, Guid memberId)
    {
        try
        {
            await _groupService.RemoveMemberAsync(GetCurrentUserId(), groupId, memberId);
            return Ok(new ApiResponse<string>(true, "Đã xóa thành viên khỏi nhóm.", null));
        }
        catch (Exception ex)
        {
            return BadRequest(new ApiResponse<string>(false, ex.Message, null));
        }
    }

    [HttpDelete("{groupId}")]
    public async Task<IActionResult> DisbandGroup(Guid groupId)
    {
        try
        {
            await _groupService.DisbandGroupAsync(GetCurrentUserId(), groupId);
            return Ok(new ApiResponse<string>(true, "Đã xóa và giải tán nhóm thành công.", null));
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new ApiResponse<string>(false, ex.Message, null));
        }
        catch (UnauthorizedAccessException ex)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new ApiResponse<string>(false, ex.Message, null));
        }
        catch (Exception ex)
        {
            return BadRequest(new ApiResponse<string>(false, ex.InnerException?.Message ?? ex.Message, null));
        }
    }

    [HttpPost("{id:guid}/leave")]
    [HttpDelete("{id:guid}/leave")]
    [HttpDelete("{id:guid}/members/me")]
    [ProducesResponseType(typeof(ApiResponse<string>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiResponse<string>), StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> LeaveGroup(Guid id)
    {
        try
        {
            await _groupService.LeaveGroupAsync(GetCurrentUserId(), id);
            return Ok(new ApiResponse<string>(true, "Bạn đã rời khỏi nhóm thành công.", null));
        }
        catch (Exception ex)
        {
            return BadRequest(new ApiResponse<string>(false, ex.Message, null));
        }
    }

    [HttpPut("{id:guid}")]
    [ProducesResponseType(typeof(ApiResponse<GroupDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiResponse<string>), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ApiResponse<string>), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> UpdateGroup(Guid id, [FromBody] UpdateGroupRequest request)
    {
        try
        {
            var updatedGroup = await _groupService.UpdateGroupAsync(GetCurrentUserId(), id, request);
            return Ok(new ApiResponse<GroupDto>(true, "Cập nhật thông tin nhóm thành công.", updatedGroup));
        }
        catch (UnauthorizedAccessException ex)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new ApiResponse<string>(false, ex.Message, null));
        }
        catch (Exception ex)
        {
            return BadRequest(new ApiResponse<string>(false, ex.Message, null));
        }
    }
}
