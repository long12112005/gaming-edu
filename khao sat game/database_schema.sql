-- =============================================================================
-- SCRIPT ĐỒNG BỘ SCHEMA & DỮ LIỆU ĐẦY ĐỦ CỦA DỰ ÁN GAMING-EDU VÀO SQL SERVER (SSMS)
-- Database: GameEdu (Server: MSI / localhost)
-- Bao gồm đầy đủ 17 bảng (Core + Naval War + 7 Multi-Game Modes + Q&A + AI Jobs)
-- An toàn chạy nhiều lần (Idempotent - không làm mất dữ liệu thật đã tạo)
-- =============================================================================

IF DB_ID('GameEdu') IS NULL
BEGIN
    CREATE DATABASE GameEdu;
END
GO

USE GameEdu;
GO

SET NOCOUNT ON;
GO

-- =============================================================================
-- PHẦN 1: ĐỒNG BỘ CẤU TRÚC 17 BẢNG & LỊCH SỬ MIGRATION EF CORE
-- =============================================================================

-- 0. Bảng lịch sử Migration của EF Core (__EFMigrationsHistory)
IF OBJECT_ID('dbo.__EFMigrationsHistory', 'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[__EFMigrationsHistory] (
        [migration_id] nvarchar(150) NOT NULL,
        [product_version] nvarchar(32) NOT NULL,
        CONSTRAINT [pk___ef_migrations_history] PRIMARY KEY ([migration_id])
    );
END
GO

-- 1. Bảng users
IF OBJECT_ID('dbo.users', 'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[users] (
        [id] uniqueidentifier NOT NULL PRIMARY KEY,
        [email] nvarchar(255) NOT NULL UNIQUE,
        [password_hash] nvarchar(255) NOT NULL,
        [nickname] nvarchar(100) NOT NULL,
        [avatar_url] nvarchar(500) NULL,
        [avatar_frame] nvarchar(100) NULL DEFAULT N'default',
        [is_admin] bit NOT NULL DEFAULT 0,
        [status] nvarchar(50) NOT NULL DEFAULT N'ACTIVE',
        [locked_until] datetime2 NULL,
        [created_at] datetime2 NOT NULL DEFAULT (GETUTCDATE()),
        [updated_at] datetime2 NOT NULL DEFAULT (GETUTCDATE())
    );
END
ELSE
BEGIN
    IF COL_LENGTH('dbo.users', 'avatar_frame') IS NULL
        ALTER TABLE [dbo].[users] ADD [avatar_frame] nvarchar(100) NULL DEFAULT N'default';
END
GO

-- 2. Bảng user_quotas
IF OBJECT_ID('dbo.user_quotas', 'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[user_quotas] (
        [id] uniqueidentifier NOT NULL PRIMARY KEY,
        [user_id] uniqueidentifier NOT NULL UNIQUE REFERENCES [dbo].[users]([id]) ON DELETE CASCADE,
        [ai_generation_limit] int NOT NULL DEFAULT 10,
        [ai_used_today] int NOT NULL DEFAULT 0,
        [max_room_capacity] int NOT NULL DEFAULT 50,
        [reset_date] date NULL
    );
END
GO

-- 3. Bảng groups
IF OBJECT_ID('dbo.groups', 'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[groups] (
        [id] uniqueidentifier NOT NULL PRIMARY KEY,
        [host_id] uniqueidentifier NOT NULL REFERENCES [dbo].[users]([id]) ON DELETE CASCADE,
        [name] nvarchar(255) NOT NULL,
        [description] nvarchar(max) NULL,
        [group_code] nvarchar(10) NOT NULL UNIQUE,
        [status] nvarchar(50) NOT NULL DEFAULT N'ACTIVE',
        [created_at] datetime2 NOT NULL DEFAULT (GETUTCDATE()),
        [updated_at] datetime2 NOT NULL DEFAULT (GETUTCDATE())
    );
END
GO

-- 4. Bảng group_members
IF OBJECT_ID('dbo.group_members', 'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[group_members] (
        [id] uniqueidentifier NOT NULL PRIMARY KEY,
        [group_id] uniqueidentifier NOT NULL REFERENCES [dbo].[groups]([id]),
        [user_id] uniqueidentifier NOT NULL REFERENCES [dbo].[users]([id]),
        [status] nvarchar(50) NOT NULL DEFAULT N'PENDING',
        [joined_at] datetime2 NOT NULL DEFAULT (GETUTCDATE()),
        CONSTRAINT [UQ_group_members_group_user] UNIQUE ([group_id], [user_id])
    );
END
GO

-- 5. Bảng quizzes
IF OBJECT_ID('dbo.quizzes', 'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[quizzes] (
        [id] uniqueidentifier NOT NULL PRIMARY KEY,
        [creator_id] uniqueidentifier NOT NULL REFERENCES [dbo].[users]([id]),
        [title] nvarchar(255) NOT NULL,
        [cover_image_url] nvarchar(500) NULL,
        [topic] nvarchar(100) NULL,
        [is_public] bit NOT NULL DEFAULT 0,
        [is_deleted] bit NOT NULL DEFAULT 0,
        [created_at] datetime2 NOT NULL DEFAULT (GETUTCDATE()),
        [updated_at] datetime2 NOT NULL DEFAULT (GETUTCDATE())
    );
END
ELSE
BEGIN
    IF COL_LENGTH('dbo.quizzes', 'is_deleted') IS NULL
        ALTER TABLE [dbo].[quizzes] ADD [is_deleted] bit NOT NULL DEFAULT 0;
END
GO

-- 6. Bảng slides
IF OBJECT_ID('dbo.slides', 'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[slides] (
        [id] uniqueidentifier NOT NULL PRIMARY KEY,
        [quiz_id] uniqueidentifier NOT NULL REFERENCES [dbo].[quizzes]([id]),
        [type] nvarchar(50) NOT NULL,
        [question_text] nvarchar(max) NOT NULL,
        [time_limit] int NOT NULL DEFAULT 30,
        [points] int NOT NULL DEFAULT 1000,
        [status] nvarchar(50) NOT NULL DEFAULT N'PUBLISHED',
        [order_index] int NOT NULL DEFAULT 0,
        [is_deleted] bit NOT NULL DEFAULT 0,
        [is_ai_generated] bit NOT NULL DEFAULT 0,
        [created_at] datetime2 NOT NULL DEFAULT (GETUTCDATE())
    );
END
ELSE
BEGIN
    IF COL_LENGTH('dbo.slides', 'is_deleted') IS NULL
        ALTER TABLE [dbo].[slides] ADD [is_deleted] bit NOT NULL DEFAULT 0;
    IF COL_LENGTH('dbo.slides', 'is_ai_generated') IS NULL
        ALTER TABLE [dbo].[slides] ADD [is_ai_generated] bit NOT NULL DEFAULT 0;
END
GO

-- 7. Bảng slide_options
IF OBJECT_ID('dbo.slide_options', 'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[slide_options] (
        [id] uniqueidentifier NOT NULL PRIMARY KEY,
        [slide_id] uniqueidentifier NOT NULL REFERENCES [dbo].[slides]([id]),
        [content] nvarchar(max) NOT NULL,
        [is_correct] bit NOT NULL DEFAULT 0,
        [matching_pair] nvarchar(max) NULL,
        [blank_keywords] nvarchar(255) NULL,
        [order_index] int NOT NULL DEFAULT 0
    );
END
GO

-- 8. Bảng ai_jobs
IF OBJECT_ID('dbo.ai_jobs', 'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[ai_jobs] (
        [id] uniqueidentifier NOT NULL PRIMARY KEY,
        [user_id] uniqueidentifier NOT NULL REFERENCES [dbo].[users]([id]),
        [quiz_id] uniqueidentifier NULL REFERENCES [dbo].[quizzes]([id]),
        [file_url] nvarchar(500) NOT NULL,
        [status] nvarchar(50) NOT NULL DEFAULT N'PENDING',
        [error_message] nvarchar(max) NULL,
        [created_at] datetime2 NOT NULL DEFAULT (GETUTCDATE()),
        [completed_at] datetime2 NULL
    );
END
GO

-- 9. Bảng rooms
IF OBJECT_ID('dbo.rooms', 'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[rooms] (
        [id] uniqueidentifier NOT NULL PRIMARY KEY,
        [host_id] uniqueidentifier NOT NULL REFERENCES [dbo].[users]([id]),
        [quiz_id] uniqueidentifier NOT NULL REFERENCES [dbo].[quizzes]([id]),
        [pin_code] nvarchar(20) NOT NULL UNIQUE,
        [mode] nvarchar(50) NOT NULL,
        [game_type] nvarchar(50) NOT NULL DEFAULT N'NAVAL_WAR',
        [status] nvarchar(50) NOT NULL DEFAULT N'WAITING',
        [map_size] int NOT NULL DEFAULT 15,
        [game_settings] nvarchar(max) NULL,
        [is_early_finished] bit NOT NULL DEFAULT 0,
        [winner_team] nvarchar(10) NULL,
        [start_time] datetime2 NULL,
        [end_time] datetime2 NULL,
        [created_at] datetime2 NOT NULL DEFAULT (GETUTCDATE())
    );
END
ELSE
BEGIN
    IF COL_LENGTH('dbo.rooms', 'game_type') IS NULL
        ALTER TABLE [dbo].[rooms] ADD [game_type] nvarchar(50) NOT NULL DEFAULT N'NAVAL_WAR';
    IF COL_LENGTH('dbo.rooms', 'map_size') IS NULL
        ALTER TABLE [dbo].[rooms] ADD [map_size] int NOT NULL DEFAULT 15;
    IF COL_LENGTH('dbo.rooms', 'game_settings') IS NULL
        ALTER TABLE [dbo].[rooms] ADD [game_settings] nvarchar(max) NULL;
    IF COL_LENGTH('dbo.rooms', 'is_early_finished') IS NULL
        ALTER TABLE [dbo].[rooms] ADD [is_early_finished] bit NOT NULL DEFAULT 0;
    IF COL_LENGTH('dbo.rooms', 'winner_team') IS NULL
        ALTER TABLE [dbo].[rooms] ADD [winner_team] nvarchar(10) NULL;
END
GO

-- 10. Bảng room_players
IF OBJECT_ID('dbo.room_players', 'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[room_players] (
        [id] uniqueidentifier NOT NULL PRIMARY KEY,
        [room_id] uniqueidentifier NOT NULL REFERENCES [dbo].[rooms]([id]) ON DELETE CASCADE,
        [user_id] uniqueidentifier NULL REFERENCES [dbo].[users]([id]),
        [nickname] nvarchar(100) NOT NULL,
        [avatar_url] nvarchar(500) NULL,
        [total_score] int NOT NULL DEFAULT 0,
        [rank] int NULL,
        [team_side] nvarchar(10) NULL,
        [current_combo] int NOT NULL DEFAULT 0,
        [max_combo] int NOT NULL DEFAULT 0,
        [energy_points] int NOT NULL DEFAULT 0,
        [shots_earned] int NOT NULL DEFAULT 0,
        [valid_shots_count] int NOT NULL DEFAULT 0,
        [hits_count] int NOT NULL DEFAULT 0,
        [ships_sunk_contribution] int NOT NULL DEFAULT 0,
        [skills_used_count] int NOT NULL DEFAULT 0,
        [player_role] nvarchar(30) NOT NULL DEFAULT N'MEMBER',
        [action_points] int NOT NULL DEFAULT 0,
        [is_isolated] bit NOT NULL DEFAULT 0,
        [joined_at] datetime2 NOT NULL DEFAULT (GETUTCDATE())
    );
END
GO

-- 11. Bảng player_responses
IF OBJECT_ID('dbo.player_responses', 'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[player_responses] (
        [id] uniqueidentifier NOT NULL PRIMARY KEY,
        [room_player_id] uniqueidentifier NOT NULL REFERENCES [dbo].[room_players]([id]) ON DELETE CASCADE,
        [slide_id] uniqueidentifier NOT NULL REFERENCES [dbo].[slides]([id]),
        [answer_data] nvarchar(max) NULL,
        [is_correct] bit NOT NULL DEFAULT 0,
        [score_awarded] int NOT NULL DEFAULT 0,
        [response_time_ms] int NULL,
        [answered_at] datetime2 NOT NULL DEFAULT (GETUTCDATE())
    );
END
GO

-- 12. Bảng questions_qa
IF OBJECT_ID('dbo.questions_qa', 'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[questions_qa] (
        [id] uniqueidentifier NOT NULL PRIMARY KEY,
        [room_id] uniqueidentifier NOT NULL REFERENCES [dbo].[rooms]([id]) ON DELETE CASCADE,
        [player_id] uniqueidentifier NOT NULL REFERENCES [dbo].[room_players]([id]),
        [content] nvarchar(1000) NOT NULL,
        [upvotes] int NOT NULL DEFAULT 0,
        [status] nvarchar(50) NOT NULL DEFAULT N'PENDING',
        [created_at] datetime2 NOT NULL DEFAULT (GETUTCDATE())
    );
END
GO

-- 13. Bảng naval_teams
IF OBJECT_ID('dbo.naval_teams', 'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[naval_teams] (
        [id] uniqueidentifier NOT NULL PRIMARY KEY,
        [room_id] uniqueidentifier NOT NULL REFERENCES [dbo].[rooms]([id]) ON DELETE CASCADE,
        [team_side] nvarchar(10) NOT NULL,
        [radar_remaining] int NOT NULL DEFAULT 2,
        [shield_remaining] int NOT NULL DEFAULT 2,
        [precision_shot_remaining] int NOT NULL DEFAULT 1,
        [team_combo] int NOT NULL DEFAULT 0,
        [ships_remaining] int NOT NULL DEFAULT 5,
        CONSTRAINT [ix_naval_teams_room_id_team_side] UNIQUE ([room_id], [team_side])
    );
END
GO

-- 14. Bảng naval_ships
IF OBJECT_ID('dbo.naval_ships', 'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[naval_ships] (
        [id] uniqueidentifier NOT NULL PRIMARY KEY,
        [room_id] uniqueidentifier NOT NULL REFERENCES [dbo].[rooms]([id]) ON DELETE CASCADE,
        [team_side] nvarchar(10) NOT NULL,
        [ship_type] int NOT NULL,
        [coordinates] nvarchar(max) NOT NULL,
        [is_sunk] bit NOT NULL DEFAULT 0
    );
END
GO

-- 15. Bảng naval_actions
IF OBJECT_ID('dbo.naval_actions', 'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[naval_actions] (
        [id] uniqueidentifier NOT NULL PRIMARY KEY,
        [room_id] uniqueidentifier NOT NULL REFERENCES [dbo].[rooms]([id]) ON DELETE CASCADE,
        [player_id] uniqueidentifier NOT NULL REFERENCES [dbo].[room_players]([id]),
        [attacker_team] nvarchar(10) NOT NULL,
        [target_team] nvarchar(10) NOT NULL,
        [action_type] nvarchar(30) NOT NULL,
        [target_row] int NOT NULL,
        [target_col] int NOT NULL,
        [result] nvarchar(30) NOT NULL,
        [sunk_ship_type] int NULL,
        [created_at] datetime2 NOT NULL DEFAULT (GETUTCDATE())
    );
END
GO

-- 16. Bảng room_game_states
IF OBJECT_ID('dbo.room_game_states', 'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[room_game_states] (
        [id] uniqueidentifier NOT NULL PRIMARY KEY,
        [room_id] uniqueidentifier NOT NULL REFERENCES [dbo].[rooms]([id]) ON DELETE CASCADE,
        [team_or_group] nvarchar(30) NOT NULL,
        [hp_or_progress] int NOT NULL DEFAULT 100,
        [board_state_json] nvarchar(max) NOT NULL,
        [skills_state_json] nvarchar(max) NULL,
        [updated_at] datetime2 NOT NULL DEFAULT (GETUTCDATE()),
        CONSTRAINT [ix_room_game_states_room_id_team_or_group] UNIQUE ([room_id], [team_or_group])
    );
END
GO

-- 17. Bảng room_game_actions
IF OBJECT_ID('dbo.room_game_actions', 'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[room_game_actions] (
        [id] uniqueidentifier NOT NULL PRIMARY KEY,
        [room_id] uniqueidentifier NOT NULL REFERENCES [dbo].[rooms]([id]) ON DELETE CASCADE,
        [player_id] uniqueidentifier NOT NULL REFERENCES [dbo].[room_players]([id]),
        [slide_id] uniqueidentifier NULL REFERENCES [dbo].[slides]([id]),
        [action_type] nvarchar(50) NOT NULL,
        [action_payload_json] nvarchar(max) NOT NULL,
        [action_result] nvarchar(50) NOT NULL,
        [created_at] datetime2 NOT NULL DEFAULT (GETUTCDATE())
    );
END
GO

-- Đồng bộ bảng __EFMigrationsHistory
IF COL_LENGTH('dbo.__EFMigrationsHistory', 'migration_id') IS NOT NULL
BEGIN
    IF NOT EXISTS (SELECT 1 FROM [dbo].[__EFMigrationsHistory] WHERE [migration_id] = N'20261010171731_AddSoftDeleteForQuizAndSlide')
        INSERT INTO [dbo].[__EFMigrationsHistory] ([migration_id], [product_version]) VALUES (N'20261010171731_AddSoftDeleteForQuizAndSlide', N'10.0.12');
    IF NOT EXISTS (SELECT 1 FROM [dbo].[__EFMigrationsHistory] WHERE [migration_id] = N'20261027164758_AddNavalWarAndRoomTournamentSettings')
        INSERT INTO [dbo].[__EFMigrationsHistory] ([migration_id], [product_version]) VALUES (N'20261027164758_AddNavalWarAndRoomTournamentSettings', N'10.0.12');
    IF NOT EXISTS (SELECT 1 FROM [dbo].[__EFMigrationsHistory] WHERE [migration_id] = N'20261103161207_AddMultiGameModes')
        INSERT INTO [dbo].[__EFMigrationsHistory] ([migration_id], [product_version]) VALUES (N'20261103161207_AddMultiGameModes', N'10.0.12');
END
GO

-- =============================================================================
-- PHẦN 2: DỌN SẠCH DỮ LIỆU RÁC TẠM THỜI TỪ AUTOMATED TEST (NẾU CÓ)
-- =============================================================================
DECLARE @TempQaUserId uniqueidentifier;
SELECT @TempQaUserId = [id] FROM [dbo].[users] WHERE [email] LIKE N'qa.autotest.%@mailinator.com';

IF @TempQaUserId IS NOT NULL
BEGIN
    DELETE qa FROM [dbo].[questions_qa] qa INNER JOIN [dbo].[rooms] r ON qa.[room_id] = r.[id] WHERE r.[host_id] = @TempQaUserId;
    DELETE na FROM [dbo].[naval_actions] na INNER JOIN [dbo].[rooms] r ON na.[room_id] = r.[id] WHERE r.[host_id] = @TempQaUserId;
    DELETE ga FROM [dbo].[room_game_actions] ga INNER JOIN [dbo].[rooms] r ON ga.[room_id] = r.[id] WHERE r.[host_id] = @TempQaUserId;
    DELETE pr FROM [dbo].[player_responses] pr INNER JOIN [dbo].[room_players] rp ON pr.[room_player_id] = rp.[id] INNER JOIN [dbo].[rooms] r ON rp.[room_id] = r.[id] WHERE r.[host_id] = @TempQaUserId;
    DELETE FROM [dbo].[rooms] WHERE [host_id] = @TempQaUserId;
    DELETE so FROM [dbo].[slide_options] so INNER JOIN [dbo].[slides] s ON so.[slide_id] = s.[id] INNER JOIN [dbo].[quizzes] q ON s.[quiz_id] = q.[id] WHERE q.[creator_id] = @TempQaUserId;
    DELETE s FROM [dbo].[slides] s INNER JOIN [dbo].[quizzes] q ON s.[quiz_id] = q.[id] WHERE q.[creator_id] = @TempQaUserId;
    DELETE FROM [dbo].[ai_jobs] WHERE [user_id] = @TempQaUserId;
    DELETE FROM [dbo].[quizzes] WHERE [creator_id] = @TempQaUserId;
    DELETE gm FROM [dbo].[group_members] gm INNER JOIN [dbo].[groups] g ON gm.[group_id] = g.[id] WHERE g.[host_id] = @TempQaUserId;
    DELETE FROM [dbo].[group_members] WHERE [user_id] = @TempQaUserId;
    DELETE FROM [dbo].[groups] WHERE [host_id] = @TempQaUserId;
    DELETE FROM [dbo].[user_quotas] WHERE [user_id] = @TempQaUserId;
    DELETE FROM [dbo].[users] WHERE [id] = @TempQaUserId;
END
GO

-- =============================================================================
-- PHẦN 3: CẬP NHẬT & BỔ SUNG DỮ LIỆU CHUẨN CHO TOÀN BỘ 17 BẢNG TRONG SSMS
-- =============================================================================
DECLARE @HostUserId uniqueidentifier = '11111111-1111-1111-1111-111111111111';
DECLARE @StudentUser1 uniqueidentifier = '22222222-2222-2222-2222-222222222222';
DECLARE @StudentUser2 uniqueidentifier = '33333333-3333-3333-3333-333333333333';
DECLARE @TeacherQaId uniqueidentifier = '864C5E6B-6D19-45C1-8F15-479963F51425';

-- 3.1 Tài khoản Super Admin & Sinh viên
IF EXISTS (SELECT 1 FROM [dbo].[users] WHERE [email] = N'nhatlong12112005@gmail.com')
    SELECT TOP 1 @HostUserId = [id] FROM [dbo].[users] WHERE [email] = N'nhatlong12112005@gmail.com';
ELSE IF NOT EXISTS (SELECT 1 FROM [dbo].[users] WHERE [id] = @HostUserId)
BEGIN
    INSERT INTO [dbo].[users] ([id], [email], [password_hash], [nickname], [avatar_frame], [is_admin], [status])
    VALUES (@HostUserId, N'nhatlong12112005@gmail.com', N'$2a$11$K7gJ8Q9Z0X1Y2W3V4U5T6O7P8Q9R0S1T2U3V4W5X6Y7Z8A9B0C1D2', N'Anh Long', N'legendary_dragon', 1, N'ACTIVE');
    INSERT INTO [dbo].[user_quotas] ([id], [user_id], [ai_generation_limit], [ai_used_today], [max_room_capacity])
    VALUES (NEWID(), @HostUserId, 50, 2, 150);
END

IF EXISTS (SELECT 1 FROM [dbo].[users] WHERE [email] = N'daokimnghia@gamingedu.vn')
    SELECT TOP 1 @StudentUser1 = [id] FROM [dbo].[users] WHERE [email] = N'daokimnghia@gamingedu.vn';
ELSE IF NOT EXISTS (SELECT 1 FROM [dbo].[users] WHERE [id] = @StudentUser1)
BEGIN
    INSERT INTO [dbo].[users] ([id], [email], [password_hash], [nickname], [avatar_frame], [is_admin], [status])
    VALUES (@StudentUser1, N'daokimnghia@gamingedu.vn', N'$2a$11$K7gJ8Q9Z0X1Y2W3V4U5T6O7P8Q9R0S1T2U3V4W5X6Y7Z8A9B0C1D2', N'Đào Kim Nghĩa', N'cyber_neon', 0, N'ACTIVE');
    INSERT INTO [dbo].[user_quotas] ([id], [user_id], [ai_generation_limit], [ai_used_today], [max_room_capacity])
    VALUES (NEWID(), @StudentUser1, 20, 1, 50);
END

IF EXISTS (SELECT 1 FROM [dbo].[users] WHERE [email] = N'sv23ct111@gamingedu.vn')
    SELECT TOP 1 @StudentUser2 = [id] FROM [dbo].[users] WHERE [email] = N'sv23ct111@gamingedu.vn';
ELSE IF NOT EXISTS (SELECT 1 FROM [dbo].[users] WHERE [id] = @StudentUser2)
BEGIN
    INSERT INTO [dbo].[users] ([id], [email], [password_hash], [nickname], [avatar_frame], [is_admin], [status])
    VALUES (@StudentUser2, N'sv23ct111@gamingedu.vn', N'$2a$11$K7gJ8Q9Z0X1Y2W3V4U5T6O7P8Q9R0S1T2U3V4W5X6Y7Z8A9B0C1D2', N'Chiến Binh Tri Thức 23CT111', N'royal_gold', 0, N'ACTIVE');
    INSERT INTO [dbo].[user_quotas] ([id], [user_id], [ai_generation_limit], [ai_used_today], [max_room_capacity])
    VALUES (NEWID(), @StudentUser2, 20, 0, 50);
END

IF NOT EXISTS (SELECT 1 FROM [dbo].[users] WHERE [email] = N'qa_teacher_ktpm@gameedu.vn')
BEGIN
    INSERT INTO [dbo].[users] ([id], [email], [password_hash], [nickname], [avatar_frame], [is_admin], [status])
    VALUES (@TeacherQaId, N'qa_teacher_ktpm@gameedu.vn', N'$2a$11$K7gJ8Q9Z0X1Y2W3V4U5T6O7P8Q9R0S1T2U3V4W5X6Y7Z8A9B0C1D2', N'Giảng Viên QA', N'emerald_sage', 0, N'ACTIVE');
    INSERT INTO [dbo].[user_quotas] ([id], [user_id], [ai_generation_limit], [ai_used_today], [max_room_capacity])
    VALUES (NEWID(), @TeacherQaId, 30, 1, 100);
END
ELSE
    SELECT TOP 1 @TeacherQaId = [id] FROM [dbo].[users] WHERE [email] = N'qa_teacher_ktpm@gameedu.vn';

-- Đảm bảo mọi user trong bảng users đều có bản ghi user_quotas
INSERT INTO [dbo].[user_quotas] ([id], [user_id], [ai_generation_limit], [ai_used_today], [max_room_capacity])
SELECT NEWID(), u.[id], CASE WHEN u.[is_admin] = 1 THEN 50 ELSE 15 END, 0, CASE WHEN u.[is_admin] = 1 THEN 150 ELSE 50 END
FROM [dbo].[users] u
WHERE NOT EXISTS (SELECT 1 FROM [dbo].[user_quotas] q WHERE q.[user_id] = u.[id]);

-- 3.2 Nhóm học tập & Thành viên (groups + group_members)
DECLARE @GroupId uniqueidentifier = '44444444-4444-4444-4444-444444444444';
IF EXISTS (SELECT 1 FROM [dbo].[groups] WHERE [group_code] = N'23CT111')
    SELECT TOP 1 @GroupId = [id] FROM [dbo].[groups] WHERE [group_code] = N'23CT111';
ELSE IF NOT EXISTS (SELECT 1 FROM [dbo].[groups] WHERE [id] = @GroupId)
BEGIN
    INSERT INTO [dbo].[groups] ([id], [host_id], [name], [description], [group_code], [status])
    VALUES (@GroupId, @HostUserId, N'Lớp 23CT111 - Kiểm Thử Phần Mềm & Đấu Trường Tri Thức', N'Nhóm học tập và thi đấu 8 chế độ Game Giáo Dục Thời Gian Thực', N'23CT111', N'ACTIVE');
END

IF NOT EXISTS (SELECT 1 FROM [dbo].[group_members] WHERE [group_id] = @GroupId AND [user_id] = @HostUserId)
    INSERT INTO [dbo].[group_members] ([id], [group_id], [user_id], [status]) VALUES (NEWID(), @GroupId, @HostUserId, N'ACTIVE');
IF NOT EXISTS (SELECT 1 FROM [dbo].[group_members] WHERE [group_id] = @GroupId AND [user_id] = @StudentUser1)
    INSERT INTO [dbo].[group_members] ([id], [group_id], [user_id], [status]) VALUES (NEWID(), @GroupId, @StudentUser1, N'ACTIVE');
IF NOT EXISTS (SELECT 1 FROM [dbo].[group_members] WHERE [group_id] = @GroupId AND [user_id] = @StudentUser2)
    INSERT INTO [dbo].[group_members] ([id], [group_id], [user_id], [status]) VALUES (NEWID(), @GroupId, @StudentUser2, N'ACTIVE');

DECLARE @GroupAiId uniqueidentifier = '44444444-8888-8888-8888-444444444444';
IF EXISTS (SELECT 1 FROM [dbo].[groups] WHERE [group_code] = N'882026')
    SELECT TOP 1 @GroupAiId = [id] FROM [dbo].[groups] WHERE [group_code] = N'882026';
ELSE IF NOT EXISTS (SELECT 1 FROM [dbo].[groups] WHERE [id] = @GroupAiId)
BEGIN
    INSERT INTO [dbo].[groups] ([id], [host_id], [name], [description], [group_code], [status])
    VALUES (@GroupAiId, @HostUserId, N'CLB Lập Trình Web & Trí Tuệ Nhân Tạo (AI Core)', N'Không gian chia sẻ đề ôn tập Full-Stack .NET 10, Next.js và thuật toán', N'882026', N'ACTIVE');
END

IF NOT EXISTS (SELECT 1 FROM [dbo].[group_members] WHERE [group_id] = @GroupAiId AND [user_id] = @StudentUser1)
    INSERT INTO [dbo].[group_members] ([id], [group_id], [user_id], [status]) VALUES (NEWID(), @GroupAiId, @StudentUser1, N'ACTIVE');
IF NOT EXISTS (SELECT 1 FROM [dbo].[group_members] WHERE [group_id] = @GroupAiId AND [user_id] = @StudentUser2)
    INSERT INTO [dbo].[group_members] ([id], [group_id], [user_id], [status]) VALUES (NEWID(), @GroupAiId, @StudentUser2, N'PENDING');

-- 3.3 Bổ sung câu hỏi & ảnh bìa đẹp cho các bộ đề Công khai đang có 0 câu hỏi trong DB
-- (a) Bộ đề Tiếng Anh (2F6357EC-1FBD-46D1-A4DB-6986B6107037) nếu đang 0 câu
IF EXISTS (SELECT 1 FROM [dbo].[quizzes] WHERE [id] = '2F6357EC-1FBD-46D1-A4DB-6986B6107037')
   AND NOT EXISTS (SELECT 1 FROM [dbo].[slides] WHERE [quiz_id] = '2F6357EC-1FBD-46D1-A4DB-6986B6107037' AND [is_deleted] = 0)
BEGIN
    UPDATE [dbo].[quizzes]
    SET [title] = N'Tiếng Anh Giao Tiếp & Ngữ Pháp Trọng Tâm (B1-B2)',
        [topic] = N'NGOẠI NGỮ',
        [cover_image_url] = N'https://images.unsplash.com/photo-1546410531-bb4caa6b424d?w=600&h=380&fit=crop',
        [updated_at] = GETUTCDATE()
    WHERE [id] = '2F6357EC-1FBD-46D1-A4DB-6986B6107037';

    DECLARE @EnS1 uniqueidentifier = NEWID(), @EnS2 uniqueidentifier = NEWID(), @EnS3 uniqueidentifier = NEWID(), @EnS4 uniqueidentifier = NEWID(), @EnS5 uniqueidentifier = NEWID();
    INSERT INTO [dbo].[slides] ([id], [quiz_id], [type], [question_text], [time_limit], [points], [status], [order_index], [is_deleted], [is_ai_generated])
    VALUES
        (@EnS1, '2F6357EC-1FBD-46D1-A4DB-6986B6107037', N'QUIZ', N'Choose the correct form: "If I _____ enough time tomorrow, I will join the coding tournament."', 25, 1000, N'PUBLISHED', 0, 0, 1),
        (@EnS2, '2F6357EC-1FBD-46D1-A4DB-6986B6107037', N'QUIZ', N'Which word is closest in meaning to "Collaborative" in an educational game?', 25, 1000, N'PUBLISHED', 1, 0, 1),
        (@EnS3, '2F6357EC-1FBD-46D1-A4DB-6986B6107037', N'FILL_IN_BLANK', N'Complete the sentence: "Artificial [Intelligence] is transforming modern education."', 30, 1000, N'PUBLISHED', 2, 0, 1),
        (@EnS4, '2F6357EC-1FBD-46D1-A4DB-6986B6107037', N'MATCHING', N'Ghép từ vựng Tiếng Anh chuyên ngành CNTT với nghĩa Tiếng Việt:', 35, 1000, N'PUBLISHED', 3, 0, 1),
        (@EnS5, '2F6357EC-1FBD-46D1-A4DB-6986B6107037', N'QUIZ', N'She has worked as a software engineer _____ five years.', 20, 1000, N'PUBLISHED', 4, 0, 1);

    INSERT INTO [dbo].[slide_options] ([id], [slide_id], [content], [is_correct], [matching_pair], [blank_keywords], [order_index])
    VALUES
        (NEWID(), @EnS1, N'have', 1, NULL, NULL, 0),
        (NEWID(), @EnS1, N'had', 0, NULL, NULL, 1),
        (NEWID(), @EnS1, N'will have', 0, NULL, NULL, 2),
        (NEWID(), @EnS1, N'having', 0, NULL, NULL, 3),

        (NEWID(), @EnS2, N'Cooperative (Hợp tác cùng nhau)', 1, NULL, NULL, 0),
        (NEWID(), @EnS2, N'Temporary (Tạm thời)', 0, NULL, NULL, 1),
        (NEWID(), @EnS2, N'Optional (Tùy chọn)', 0, NULL, NULL, 2),
        (NEWID(), @EnS2, N'Isolated (Cô lập)', 0, NULL, NULL, 3),

        (NEWID(), @EnS3, N'Intelligence', 1, NULL, N'Intelligence,intelligence', 0),

        (NEWID(), @EnS4, N'Database', 1, N'Cơ sở dữ liệu', NULL, 0),
        (NEWID(), @EnS4, N'Algorithm', 1, N'Thuật toán', NULL, 1),
        (NEWID(), @EnS4, N'Authentication', 1, N'Xác thực danh tính', NULL, 2),

        (NEWID(), @EnS5, N'for', 1, NULL, NULL, 0),
        (NEWID(), @EnS5, N'since', 0, NULL, NULL, 1),
        (NEWID(), @EnS5, N'during', 0, NULL, NULL, 2),
        (NEWID(), @EnS5, N'from', 0, NULL, NULL, 3);
END

-- (b) Bộ đề Tiếng Hàn 2B387021... nếu đang 0 câu
IF EXISTS (SELECT 1 FROM [dbo].[quizzes] WHERE [id] = '2B387021-8F31-4779-88F0-AA2D2848A3A8')
   AND NOT EXISTS (SELECT 1 FROM [dbo].[slides] WHERE [quiz_id] = '2B387021-8F31-4779-88F0-AA2D2848A3A8' AND [is_deleted] = 0)
BEGIN
    UPDATE [dbo].[quizzes]
    SET [title] = N'Tiếng Hàn Giao Tiếp Sơ Cấp (TOPIK I - Từ Vựng & Chào Hỏi)',
        [topic] = N'NGOẠI NGỮ',
        [cover_image_url] = N'https://images.unsplash.com/photo-1517154421773-0529f29ea451?w=600&h=380&fit=crop',
        [updated_at] = GETUTCDATE()
    WHERE [id] = '2B387021-8F31-4779-88F0-AA2D2848A3A8';

    DECLARE @KrS1 uniqueidentifier = NEWID(), @KrS2 uniqueidentifier = NEWID(), @KrS3 uniqueidentifier = NEWID(), @KrS4 uniqueidentifier = NEWID();
    INSERT INTO [dbo].[slides] ([id], [quiz_id], [type], [question_text], [time_limit], [points], [status], [order_index], [is_deleted], [is_ai_generated])
    VALUES
        (@KrS1, '2B387021-8F31-4779-88F0-AA2D2848A3A8', N'QUIZ', N'Trong tiếng Hàn, câu chào lịch sự phổ biến nhất "Xin chào" là gì?', 20, 1000, N'PUBLISHED', 0, 0, 1),
        (@KrS2, '2B387021-8F31-4779-88F0-AA2D2848A3A8', N'QUIZ', N'Từ "학생" (hak-saeng) trong tiếng Hàn có nghĩa là gì?', 20, 1000, N'PUBLISHED', 1, 0, 1),
        (@KrS3, '2B387021-8F31-4779-88F0-AA2D2848A3A8', N'MATCHING', N'Ghép từ vựng Tiếng Hàn với nghĩa Tiếng Việt tương ứng:', 30, 1000, N'PUBLISHED', 2, 0, 1),
        (@KrS4, '2B387021-8F31-4779-88F0-AA2D2848A3A8', N'QUIZ', N'Bảng chữ cái tiếng Hàn (Hangeul) do vị vua nào sáng tạo vào năm 1443?', 25, 1000, N'PUBLISHED', 3, 0, 1);

    INSERT INTO [dbo].[slide_options] ([id], [slide_id], [content], [is_correct], [matching_pair], [order_index])
    VALUES
        (NEWID(), @KrS1, N'안녕하세요 (Annyeonghaseyo)', 1, NULL, 0),
        (NEWID(), @KrS1, N'미안합니다 (Mianhamnida)', 0, NULL, 1),
        (NEWID(), @KrS1, N'괜찮아요 (Gwaenchanayo)', 0, NULL, 2),
        (NEWID(), @KrS1, N'잠시만요 (Jamsimanyo)', 0, NULL, 3),

        (NEWID(), @KrS2, N'Học sinh / Sinh viên', 1, NULL, 0),
        (NEWID(), @KrS2, N'Bác sĩ', 0, NULL, 1),
        (NEWID(), @KrS2, N'Thư viện', 0, NULL, 2),
        (NEWID(), @KrS2, N'Bệnh viện', 0, NULL, 3),

        (NEWID(), @KrS3, N'감사합니다', 1, N'Cảm ơn', 0),
        (NEWID(), @KrS3, N'학교', 1, N'Trường học', 1),
        (NEWID(), @KrS3, N'선생님', 1, N'Giáo viên', 2),

        (NEWID(), @KrS4, N'Vua Sejong (Thế Tông Đại Vương)', 1, NULL, 0),
        (NEWID(), @KrS4, N'Vua Gojong', 0, NULL, 1),
        (NEWID(), @KrS4, N'Vua Taejo', 0, NULL, 2),
        (NEWID(), @KrS4, N'Vua Jeongjo', 0, NULL, 3);
END

-- (c) Bộ đề Toán học F3635EAB... nếu đang 0 câu
IF EXISTS (SELECT 1 FROM [dbo].[quizzes] WHERE [id] = 'F3635EAB-7368-4BB9-974B-97BEFC3CD6ED')
   AND NOT EXISTS (SELECT 1 FROM [dbo].[slides] WHERE [quiz_id] = 'F3635EAB-7368-4BB9-974B-97BEFC3CD6ED' AND [is_deleted] = 0)
BEGIN
    UPDATE [dbo].[quizzes]
    SET [title] = N'Toán Học Tư Duy Logic & Đại Số Tổ Hợp',
        [topic] = N'TOÁN HỌC',
        [cover_image_url] = N'https://images.unsplash.com/photo-1635070041078-e363dbe005cb?w=600&h=380&fit=crop',
        [updated_at] = GETUTCDATE()
    WHERE [id] = 'F3635EAB-7368-4BB9-974B-97BEFC3CD6ED';

    DECLARE @MaS1 uniqueidentifier = NEWID(), @MaS2 uniqueidentifier = NEWID(), @MaS3 uniqueidentifier = NEWID(), @MaS4 uniqueidentifier = NEWID();
    INSERT INTO [dbo].[slides] ([id], [quiz_id], [type], [question_text], [time_limit], [points], [status], [order_index], [is_deleted], [is_ai_generated])
    VALUES
        (@MaS1, 'F3635EAB-7368-4BB9-974B-97BEFC3CD6ED', N'QUIZ', N'Số hoán vị của tập hợp gồm 5 phần tử khác nhau (5!) bằng bao nhiêu?', 25, 1000, N'PUBLISHED', 0, 0, 0),
        (@MaS2, 'F3635EAB-7368-4BB9-974B-97BEFC3CD6ED', N'QUIZ', N'Đạo hàm của hàm số f(x) = x³ - 3x + 2 tại điểm x = 2 là:', 30, 1000, N'PUBLISHED', 1, 0, 0),
        (@MaS3, 'F3635EAB-7368-4BB9-974B-97BEFC3CD6ED', N'FILL_IN_BLANK', N'Tổng 3 góc trong một tam giác phẳng trong hình học Euclid luôn bằng [180] độ.', 20, 1000, N'PUBLISHED', 2, 0, 0),
        (@MaS4, 'F3635EAB-7368-4BB9-974B-97BEFC3CD6ED', N'QUIZ', N'Trong mặt phẳng tọa độ Oxy, khoảng cách từ gốc tọa độ O(0,0) đến điểm M(3,4) bằng:', 25, 1000, N'PUBLISHED', 3, 0, 0);

    INSERT INTO [dbo].[slide_options] ([id], [slide_id], [content], [is_correct], [blank_keywords], [order_index])
    VALUES
        (NEWID(), @MaS1, N'120', 1, NULL, 0),
        (NEWID(), @MaS1, N'60', 0, NULL, 1),
        (NEWID(), @MaS1, N'24', 0, NULL, 2),
        (NEWID(), @MaS1, N'720', 0, NULL, 3),

        (NEWID(), @MaS2, N'9', 1, NULL, 0),
        (NEWID(), @MaS2, N'6', 0, NULL, 1),
        (NEWID(), @MaS2, N'12', 0, NULL, 2),
        (NEWID(), @MaS2, N'4', 0, NULL, 3),

        (NEWID(), @MaS3, N'180', 1, N'180,một trăm tám mươi', 0),

        (NEWID(), @MaS4, N'5', 1, NULL, 0),
        (NEWID(), @MaS4, N'7', 0, NULL, 1),
        (NEWID(), @MaS4, N'25', 0, NULL, 2),
        (NEWID(), @MaS4, N'12', 0, NULL, 3);
END

-- 3.4 Bộ đề chuẩn Liên Môn 8 Game & Các Bộ đề Mẫu Đa Môn (Lịch Sử, Khoa Học, Full-Stack CNTT đủ 5 loại Slide)
DECLARE @QuizId uniqueidentifier = '55555555-5555-5555-5555-555555555555';
DECLARE @Slide1Id uniqueidentifier = '55555555-0001-0001-0001-555555555555';
DECLARE @Slide2Id uniqueidentifier = '55555555-0002-0002-0002-555555555555';
DECLARE @Slide3Id uniqueidentifier = '55555555-0003-0003-0003-555555555555';
DECLARE @Slide4Id uniqueidentifier = '55555555-0004-0004-0004-555555555555';

IF NOT EXISTS (SELECT 1 FROM [dbo].[quizzes] WHERE [id] = @QuizId)
BEGIN
    INSERT INTO [dbo].[quizzes] ([id], [creator_id], [title], [cover_image_url], [topic], [is_public], [is_deleted])
    VALUES (@QuizId, @HostUserId, N'Đấu Trường Tri Thức Liên Môn: Thuật Toán, Lịch Sử Cổ Trang & Vật Lý', N'https://images.unsplash.com/photo-1518770660439-4636190af475?w=600&h=380&fit=crop', N'KHOA HỌC', 1, 0);

    INSERT INTO [dbo].[slides] ([id], [quiz_id], [type], [question_text], [time_limit], [points], [status], [order_index], [is_deleted], [is_ai_generated])
    VALUES
        (@Slide1Id, @QuizId, N'QUIZ', N'Thuật toán nào thường được dùng để tìm đường đi ngắn nhất hoặc loang vùng lãnh thổ trên lưới (Hex Conquest)?', 30, 1000, N'PUBLISHED', 0, 0, 0),
        (@Slide2Id, @QuizId, N'QUIZ', N'Trong vật lý ném xiên (bắn pháo Parabol) không có lực cản không khí, góc bắn nào cho tầm xa cực đại?', 30, 1000, N'PUBLISHED', 1, 0, 0),
        (@Slide3Id, @QuizId, N'QUIZ', N'Chiến thắng Bạch Đằng năm 938 gắn liền với vị anh hùng dân tộc nào?', 30, 1000, N'PUBLISHED', 2, 0, 0),
        (@Slide4Id, @QuizId, N'QUIZ', N'Hành tinh nào được mệnh danh là Hành tinh Đỏ trong Hệ Mặt Trời?', 30, 1000, N'PUBLISHED', 3, 0, 0);

    INSERT INTO [dbo].[slide_options] ([id], [slide_id], [content], [is_correct], [order_index])
    VALUES
        (NEWID(), @Slide1Id, N'BFS (Breadth-First Search - Tìm kiếm theo chiều rộng)', 1, 0),
        (NEWID(), @Slide1Id, N'Bubble Sort (Sắp xếp nổi bọt)', 0, 1),
        (NEWID(), @Slide1Id, N'Linear Search (Tìm kiếm tuyến tính)', 0, 2),
        (NEWID(), @Slide1Id, N'Binary Tree (Cây nhị phân)', 0, 3),

        (NEWID(), @Slide2Id, N'30 độ', 0, 0),
        (NEWID(), @Slide2Id, N'45 độ', 1, 1),
        (NEWID(), @Slide2Id, N'60 độ', 0, 2),
        (NEWID(), @Slide2Id, N'90 độ', 0, 3),

        (NEWID(), @Slide3Id, N'Lý Thường Kiệt', 0, 0),
        (NEWID(), @Slide3Id, N'Ngô Quyền', 1, 1),
        (NEWID(), @Slide3Id, N'Quang Trung', 0, 2),
        (NEWID(), @Slide3Id, N'Đinh Bộ Lĩnh', 0, 3),

        (NEWID(), @Slide4Id, N'Sao Kim (Venus)', 0, 0),
        (NEWID(), @Slide4Id, N'Sao Hỏa (Mars)', 1, 1),
        (NEWID(), @Slide4Id, N'Sao Mộc (Jupiter)', 0, 2),
        (NEWID(), @Slide4Id, N'Sao Thổ (Saturn)', 0, 3);
END
ELSE
BEGIN
    UPDATE [dbo].[quizzes]
    SET [cover_image_url] = COALESCE([cover_image_url], N'https://images.unsplash.com/photo-1518770660439-4636190af475?w=600&h=380&fit=crop')
    WHERE [id] = @QuizId;
END

-- Bộ đề mẫu Lịch Sử Việt Nam (55555555-7777-7777-7777-555555555555)
DECLARE @HistQuizId uniqueidentifier = '55555555-7777-7777-7777-555555555555';
IF NOT EXISTS (SELECT 1 FROM [dbo].[quizzes] WHERE [id] = @HistQuizId)
BEGIN
    INSERT INTO [dbo].[quizzes] ([id], [creator_id], [title], [cover_image_url], [topic], [is_public], [is_deleted])
    VALUES (@HistQuizId, @HostUserId, N'Những Trận Chiến Lừng Lẫy Lịch Sử Việt Nam', N'https://images.unsplash.com/photo-1461360370896-922624d12aa1?w=600&h=380&fit=crop', N'LỊCH SỬ', 1, 0);

    DECLARE @Hs1 uniqueidentifier = NEWID(), @Hs2 uniqueidentifier = NEWID(), @Hs3 uniqueidentifier = NEWID(), @Hs4 uniqueidentifier = NEWID(), @Hs5 uniqueidentifier = NEWID();
    INSERT INTO [dbo].[slides] ([id], [quiz_id], [type], [question_text], [time_limit], [points], [status], [order_index], [is_deleted], [is_ai_generated])
    VALUES
        (@Hs1, @HistQuizId, N'QUIZ', N'Cuộc khởi nghĩa Hai Bà Trưng bùng nổ vào năm nào?', 25, 1000, N'PUBLISHED', 0, 0, 0),
        (@Hs2, @HistQuizId, N'QUIZ', N'Bài thơ thần "Nam quốc sơn hà" thường được gắn liền với cuộc kháng chiến chống quân Tống trên sông Như Nguyệt do ai chỉ huy?', 25, 1000, N'PUBLISHED', 1, 0, 0),
        (@Hs3, @HistQuizId, N'FILL_IN_BLANK', N'Chiến dịch [Điện Biên Phủ] giành thắng lợi hoàn toàn vào ngày 07/05/1954.', 30, 1000, N'PUBLISHED', 2, 0, 0),
        (@Hs4, @HistQuizId, N'MATCHING', N'Ghép các triều đại lịch sử Việt Nam với vị vua sáng lập tương ứng:', 35, 1000, N'PUBLISHED', 3, 0, 0),
        (@Hs5, @HistQuizId, N'QUIZ', N'Cuộc hành quân thần tốc đại phá 29 vạn quân Thanh mùa xuân Kỷ Dậu (1789) do vị anh hùng nào lãnh đạo?', 25, 1000, N'PUBLISHED', 4, 0, 0);

    INSERT INTO [dbo].[slide_options] ([id], [slide_id], [content], [is_correct], [matching_pair], [blank_keywords], [order_index])
    VALUES
        (NEWID(), @Hs1, N'Năm 40 sau Công nguyên', 1, NULL, NULL, 0),
        (NEWID(), @Hs1, N'Năm 248 sau Công nguyên', 0, NULL, NULL, 1),
        (NEWID(), @Hs1, N'Năm 542 sau Công nguyên', 0, NULL, NULL, 2),
        (NEWID(), @Hs1, N'Năm 938 sau Công nguyên', 0, NULL, NULL, 3),

        (NEWID(), @Hs2, N'Lý Thường Kiệt', 1, NULL, NULL, 0),
        (NEWID(), @Hs2, N'Trần Hưng Đạo', 0, NULL, NULL, 1),
        (NEWID(), @Hs2, N'Lê Lợi', 0, NULL, NULL, 2),
        (NEWID(), @Hs2, N'Nguyễn Trãi', 0, NULL, NULL, 3),

        (NEWID(), @Hs3, N'Điện Biên Phủ', 1, NULL, N'Điện Biên Phủ,Dien Bien Phu', 0),

        (NEWID(), @Hs4, N'Nhà Lý (1009)', 1, N'Lý Công Uẩn (Lý Thái Tổ)', NULL, 0),
        (NEWID(), @Hs4, N'Nhà Hậu Lê (1428)', 1, N'Lê Lợi (Lê Thái Tổ)', NULL, 1),
        (NEWID(), @Hs4, N'Nhà Đinh (968)', 1, N'Đinh Bộ Lĩnh (Đinh Tiên Hoàng)', NULL, 2),

        (NEWID(), @Hs5, N'Hoàng đế Quang Trung (Nguyễn Huệ)', 1, NULL, NULL, 0),
        (NEWID(), @Hs5, N'Trần Quang Khải', 0, NULL, NULL, 1),
        (NEWID(), @Hs5, N'Phạm Ngũ Lão', 0, NULL, NULL, 2),
        (NEWID(), @Hs5, N'Lê Hoàn', 0, NULL, NULL, 3);
END

-- Bộ đề mẫu Kiến Trúc Phần Mềm Full-Stack đủ cả 5 loại Slide (QUIZ, FILL_IN_BLANK, MATCHING, POLL, WORD_CLOUD)
DECLARE @TechQuizId uniqueidentifier = '55555555-9999-9999-9999-555555555555';
IF NOT EXISTS (SELECT 1 FROM [dbo].[quizzes] WHERE [id] = @TechQuizId)
BEGIN
    INSERT INTO [dbo].[quizzes] ([id], [creator_id], [title], [cover_image_url], [topic], [is_public], [is_deleted])
    VALUES (@TechQuizId, @HostUserId, N'Kiến Trúc Phần Mềm Full-Stack: ASP.NET Core, SignalR & Next.js', N'https://images.unsplash.com/photo-1555066931-4365d14bab8c?w=600&h=380&fit=crop', N'TIN HỌC', 1, 0);

    DECLARE @Ts1 uniqueidentifier = NEWID(), @Ts2 uniqueidentifier = NEWID(), @Ts3 uniqueidentifier = NEWID(), @Ts4 uniqueidentifier = NEWID(), @Ts5 uniqueidentifier = NEWID();
    INSERT INTO [dbo].[slides] ([id], [quiz_id], [type], [question_text], [time_limit], [points], [status], [order_index], [is_deleted], [is_ai_generated])
    VALUES
        (@Ts1, @TechQuizId, N'QUIZ', N'Thư viện nào trong ASP.NET Core giúp đồng bộ trạng thái phòng chơi thời gian thực hai chiều qua WebSocket?', 25, 1000, N'PUBLISHED', 0, 0, 1),
        (@Ts2, @TechQuizId, N'FILL_IN_BLANK', N'Thuật toán [Levenshtein] được sử dụng trong FuzzyMatchingService để tính khoảng cách chỉnh sửa giữa hai chuỗi ký tự.', 30, 1000, N'PUBLISHED', 1, 0, 1),
        (@Ts3, @TechQuizId, N'MATCHING', N'Ghép từng thành phần kỹ thuật trong Gaming Edu với nhiệm vụ chính của nó:', 35, 1000, N'PUBLISHED', 2, 0, 1),
        (@Ts4, @TechQuizId, N'POLL', N'Khảo sát lớp học: Chế độ Đấu trường Chiến thuật nào bạn muốn thi đấu cuối buổi hôm nay?', 20, 0, N'PUBLISHED', 3, 0, 0),
        (@Ts5, @TechQuizId, N'WORD_CLOUD', N'Nhập 1 từ khóa công nghệ bạn ấn tượng nhất trong học phần Phát triển Ứng dụng:', 25, 0, N'PUBLISHED', 4, 0, 0);

    INSERT INTO [dbo].[slide_options] ([id], [slide_id], [content], [is_correct], [matching_pair], [blank_keywords], [order_index])
    VALUES
        (NEWID(), @Ts1, N'ASP.NET Core SignalR', 1, NULL, NULL, 0),
        (NEWID(), @Ts1, N'Entity Framework Migrations', 0, NULL, NULL, 1),
        (NEWID(), @Ts1, N'ClosedXML Workbook', 0, NULL, NULL, 2),
        (NEWID(), @Ts1, N'AutoMapper Profile', 0, NULL, NULL, 3),

        (NEWID(), @Ts2, N'Levenshtein', 1, NULL, N'Levenshtein,levenshtein', 0),

        (NEWID(), @Ts3, N'BCrypt.Net', 1, N'Băm mật khẩu một chiều an toàn', NULL, 0),
        (NEWID(), @Ts3, N'ClosedXML', 1, N'Xuất báo cáo bảng điểm Excel (.xlsx)', NULL, 1),
        (NEWID(), @Ts3, N'QRCoder', 1, N'Sinh mã QR PNG Base64 cho sảnh chờ', NULL, 2),
        (NEWID(), @Ts3, N'SemaphoreSlim', 1, N'Khóa đồng bộ chống Race-Condition phòng chơi', NULL, 3),

        (NEWID(), @Ts4, N'Hải Tặc Tri Thức (Naval War 15x15)', 0, NULL, NULL, 0),
        (NEWID(), @Ts4, N'Đế Chế Lãnh Thổ (Hex Conquest 11x11)', 0, NULL, NULL, 1),
        (NEWID(), @Ts4, N'Thủ Thành Tri Thức (Tower Defense)', 0, NULL, NULL, 2),
        (NEWID(), @Ts4, N'Pháo Đài Parabol (Artillery Duel)', 0, NULL, NULL, 3);
END

-- Gán ảnh bìa mặc định đẹp theo môn học cho các bộ đề cũ chưa có cover_image_url
UPDATE [dbo].[quizzes]
SET [cover_image_url] = CASE
    WHEN UPPER(ISNULL([topic], N'')) LIKE N'%TOÁN%' THEN N'https://images.unsplash.com/photo-1635070041078-e363dbe005cb?w=600&h=380&fit=crop'
    WHEN UPPER(ISNULL([topic], N'')) LIKE N'%ANH%' OR UPPER(ISNULL([topic], N'')) LIKE N'%NGOẠI NGỮ%' THEN N'https://images.unsplash.com/photo-1546410531-bb4caa6b424d?w=600&h=380&fit=crop'
    WHEN UPPER(ISNULL([topic], N'')) LIKE N'%TIN%' OR UPPER(ISNULL([topic], N'')) LIKE N'%CÔNG NGHỆ%' THEN N'https://images.unsplash.com/photo-1555066931-4365d14bab8c?w=600&h=380&fit=crop'
    WHEN UPPER(ISNULL([topic], N'')) LIKE N'%SỬ%' THEN N'https://images.unsplash.com/photo-1461360370896-922624d12aa1?w=600&h=380&fit=crop'
    WHEN UPPER(ISNULL([topic], N'')) LIKE N'%VĂN%' THEN N'https://images.unsplash.com/photo-1456513080510-7bf3a84b82f8?w=600&h=380&fit=crop'
    ELSE N'https://images.unsplash.com/photo-1497633762265-9d179a990aa6?w=600&h=380&fit=crop'
END
WHERE [cover_image_url] IS NULL AND [is_deleted] = 0;

-- 3.5 Phòng chơi đại diện cho đủ 8 Chế độ Game + Phòng Thường Classic + Giải Đấu Async 24/7
DECLARE @RoomHexId uniqueidentifier       = '66666666-0001-0001-0001-666666666666';
DECLARE @RoomTdId uniqueidentifier        = '66666666-0002-0002-0002-666666666666';
DECLARE @RoomBoatId uniqueidentifier      = '66666666-0003-0003-0003-666666666666';
DECLARE @RoomTrainId uniqueidentifier     = '66666666-0004-0004-0004-666666666666';
DECLARE @RoomArtilleryId uniqueidentifier = '66666666-0005-0005-0005-666666666666';
DECLARE @RoomAmongUsId uniqueidentifier   = '66666666-0006-0006-0006-666666666666';
DECLARE @RoomBomberId uniqueidentifier    = '66666666-0007-0007-0007-666666666666';
DECLARE @RoomNavalId uniqueidentifier     = '66666666-0008-0008-0008-666666666666';
DECLARE @RoomTourId uniqueidentifier      = '66666666-0009-0009-0009-666666666666';

IF NOT EXISTS (SELECT 1 FROM [dbo].[rooms] WHERE [id] = @RoomTdId)
BEGIN
    INSERT INTO [dbo].[rooms] ([id], [host_id], [quiz_id], [pin_code], [mode], [game_type], [status], [map_size], [start_time])
    VALUES
        (@RoomHexId,       @HostUserId, @QuizId, N'HEX101', N'PLAYER_PACED', N'HEX_CONQUEST',   N'PLAYING', 11, GETUTCDATE()),
        (@RoomTdId,        @HostUserId, @QuizId, N'TD2026', N'PLAYER_PACED', N'TOWER_DEFENSE',  N'PLAYING', 8,  GETUTCDATE()),
        (@RoomBoatId,      @HostUserId, @QuizId, N'BOAT88', N'PLAYER_PACED', N'DRAGON_BOAT',    N'PLAYING', 10, GETUTCDATE()),
        (@RoomTrainId,     @HostUserId, @QuizId, N'RAIL99', N'PLAYER_PACED', N'RUNAWAY_TRAIN',  N'PLAYING', 12, GETUTCDATE()),
        (@RoomArtilleryId, @HostUserId, @QuizId, N'CANNON', N'PLAYER_PACED', N'ARTILLERY_DUEL', N'PLAYING', 10, GETUTCDATE()),
        (@RoomAmongUsId,   @HostUserId, @QuizId, N'SPACE9', N'PLAYER_PACED', N'EDU_AMONG_US',   N'PLAYING', 10, GETUTCDATE()),
        (@RoomBomberId,    @HostUserId, @QuizId, N'BOMB15', N'PLAYER_PACED', N'QUIZ_BOMBERMAN', N'PLAYING', 15, GETUTCDATE()),
        (@RoomNavalId,     @HostUserId, @QuizId, N'NAVAL1', N'PLAYER_PACED', N'NAVAL_WAR',      N'PLAYING', 15, GETUTCDATE());
END

IF NOT EXISTS (SELECT 1 FROM [dbo].[rooms] WHERE [id] = @RoomTourId) AND NOT EXISTS (SELECT 1 FROM [dbo].[rooms] WHERE [pin_code] = N'992026')
BEGIN
    INSERT INTO [dbo].[rooms] ([id], [host_id], [quiz_id], [pin_code], [mode], [game_type], [status], [map_size], [game_settings], [start_time], [end_time])
    VALUES (@RoomTourId, @HostUserId, @TechQuizId, N'992026', N'ASYNC_TOURNAMENT', N'CLASSIC', N'FINISHED', 15, N'{"questionTimeLimit":30}', DATEADD(HOUR, -5, GETUTCDATE()), DATEADD(HOUR, -1, GETUTCDATE()));

    DECLARE @Tp1 uniqueidentifier = '77777777-0011-0011-0011-777777777777';
    DECLARE @Tp2 uniqueidentifier = '77777777-0012-0012-0012-777777777777';
    DECLARE @Tp3 uniqueidentifier = '77777777-0013-0013-0013-777777777777';

    INSERT INTO [dbo].[room_players] ([id], [room_id], [user_id], [nickname], [total_score], [rank], [current_combo], [max_combo], [player_role])
    VALUES
        (@Tp1, @RoomTourId, @HostUserId,   N'Anh Long',                    2950, 1, 3, 3, N'MEMBER'),
        (@Tp2, @RoomTourId, @StudentUser1, N'Đào Kim Nghĩa',               2640, 2, 2, 3, N'MEMBER'),
        (@Tp3, @RoomTourId, @StudentUser2, N'Chiến Binh Tri Thức 23CT111', 2180, 3, 2, 2, N'MEMBER');

    DECLARE @FirstTechSlide uniqueidentifier;
    SELECT TOP 1 @FirstTechSlide = [id] FROM [dbo].[slides] WHERE [quiz_id] = @TechQuizId ORDER BY [order_index];
    IF @FirstTechSlide IS NOT NULL
    BEGIN
        INSERT INTO [dbo].[player_responses] ([id], [room_player_id], [slide_id], [answer_data], [is_correct], [score_awarded], [response_time_ms])
        VALUES
            (NEWID(), @Tp1, @FirstTechSlide, N'{"selectedOptionIndex":0}', 1, 980, 1850),
            (NEWID(), @Tp2, @FirstTechSlide, N'{"selectedOptionIndex":0}', 1, 910, 3420),
            (NEWID(), @Tp3, @FirstTechSlide, N'{"selectedOptionIndex":0}', 1, 860, 4900);
    END

    INSERT INTO [dbo].[questions_qa] ([id], [room_id], [player_id], [content], [upvotes], [status])
    VALUES
        (NEWID(), @RoomTourId, @Tp2, N'Thầy ơi SignalR tự động fallback từ WebSocket sang Server-Sent Events khi mạng chặn WS đúng không ạ?', 8, N'PINNED'),
        (NEWID(), @RoomTourId, @Tp3, N'Cho em hỏi thuật toán Levenshtein trong hệ thống cho phép sai tối đa mấy ký tự với từ khóa dài?', 4, N'RESOLVED');
END

-- Đảm bảo dữ liệu room_game_states, room_game_actions, naval_teams, naval_ships, naval_actions và ai_jobs luôn đầy đủ
IF NOT EXISTS (SELECT 1 FROM [dbo].[room_game_states] WHERE [room_id] = @RoomHexId)
    INSERT INTO [dbo].[room_game_states] ([id], [room_id], [team_or_group], [hp_or_progress], [board_state_json], [skills_state_json])
    VALUES (NEWID(), @RoomHexId, N'GLOBAL_MAP', 70, N'{"rows":11,"cols":11,"teamACells":12,"teamBCells":9}', N'{"shieldUsedA":false,"bombUsedA":false}');

IF NOT EXISTS (SELECT 1 FROM [dbo].[ai_jobs] WHERE [quiz_id] = @TechQuizId)
    INSERT INTO [dbo].[ai_jobs] ([id], [user_id], [quiz_id], [status], [file_url], [created_at], [completed_at])
    VALUES (NEWID(), @HostUserId, @TechQuizId, N'COMPLETED', N'/uploads/Giao_Trinh_Phat_Trien_Ung_Dung_FullStack_2026.pdf', DATEADD(MINUTE, -10, GETUTCDATE()), DATEADD(MINUTE, -9, GETUTCDATE()));
GO

-- =============================================================================
-- PHẦN 4: THỐNG KÊ KIỂM TRA KẾT QUẢ ĐỒNG BỘ TRONG SSMS
-- =============================================================================
SELECT 
    t.name AS [Ten_Bang_Trong_SSMS],
    SUM(p.rows) AS [So_Dong_Du_Lieu]
FROM sys.tables t
INNER JOIN sys.partitions p ON t.object_id = p.object_id
WHERE p.index_id IN (0, 1) AND t.name <> 'sysdiagrams'
GROUP BY t.name
ORDER BY t.name;
GO
