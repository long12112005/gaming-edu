-- =============================================================================
-- SCRIPT ĐỒNG BỘ SCHEMA & DỮ LIỆU HIỆN TẠI CỦA DỰ ÁN GAMING-EDU VÀO SQL SERVER (SSMS)
-- Database: GameEdu
-- Bao gồm đầy đủ 17 bảng (Core + Naval War + 7 Multi-Game Modes) & Dữ liệu mẫu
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
        [avatar_frame] nvarchar(100) NULL,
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
        ALTER TABLE [dbo].[users] ADD [avatar_frame] nvarchar(100) NULL;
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
        [quiz_id] uniqueidentifier NOT NULL REFERENCES [dbo].[quizzes]([id]),
        [file_url] nvarchar(500) NOT NULL,
        [status] nvarchar(50) NOT NULL DEFAULT N'PENDING',
        [error_message] nvarchar(max) NULL,
        [created_at] datetime2 NOT NULL DEFAULT (GETUTCDATE()),
        [completed_at] datetime2 NULL
    );
END
GO

-- 9. Bảng rooms (Hỗ trợ đầy đủ 8 chế độ Game + Tournament)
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

-- 10. Bảng room_players (Hỗ trợ đầy đủ Naval War + 7 Multi-Game Modes)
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
ELSE
BEGIN
    IF COL_LENGTH('dbo.room_players', 'team_side') IS NULL
        ALTER TABLE [dbo].[room_players] ADD [team_side] nvarchar(10) NULL;
    IF COL_LENGTH('dbo.room_players', 'current_combo') IS NULL
        ALTER TABLE [dbo].[room_players] ADD [current_combo] int NOT NULL DEFAULT 0;
    IF COL_LENGTH('dbo.room_players', 'max_combo') IS NULL
        ALTER TABLE [dbo].[room_players] ADD [max_combo] int NOT NULL DEFAULT 0;
    IF COL_LENGTH('dbo.room_players', 'energy_points') IS NULL
        ALTER TABLE [dbo].[room_players] ADD [energy_points] int NOT NULL DEFAULT 0;
    IF COL_LENGTH('dbo.room_players', 'shots_earned') IS NULL
        ALTER TABLE [dbo].[room_players] ADD [shots_earned] int NOT NULL DEFAULT 0;
    IF COL_LENGTH('dbo.room_players', 'valid_shots_count') IS NULL
        ALTER TABLE [dbo].[room_players] ADD [valid_shots_count] int NOT NULL DEFAULT 0;
    IF COL_LENGTH('dbo.room_players', 'hits_count') IS NULL
        ALTER TABLE [dbo].[room_players] ADD [hits_count] int NOT NULL DEFAULT 0;
    IF COL_LENGTH('dbo.room_players', 'ships_sunk_contribution') IS NULL
        ALTER TABLE [dbo].[room_players] ADD [ships_sunk_contribution] int NOT NULL DEFAULT 0;
    IF COL_LENGTH('dbo.room_players', 'skills_used_count') IS NULL
        ALTER TABLE [dbo].[room_players] ADD [skills_used_count] int NOT NULL DEFAULT 0;
    IF COL_LENGTH('dbo.room_players', 'player_role') IS NULL
        ALTER TABLE [dbo].[room_players] ADD [player_role] nvarchar(30) NOT NULL DEFAULT N'MEMBER';
    IF COL_LENGTH('dbo.room_players', 'action_points') IS NULL
        ALTER TABLE [dbo].[room_players] ADD [action_points] int NOT NULL DEFAULT 0;
    IF COL_LENGTH('dbo.room_players', 'is_isolated') IS NULL
        ALTER TABLE [dbo].[room_players] ADD [is_isolated] bit NOT NULL DEFAULT 0;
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

-- 16. Bảng room_game_states (Lưu trạng thái bản đồ & HP của 7 chế độ Multi-Game)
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

-- 17. Bảng room_game_actions (Nhật ký hành động của 7 chế độ Multi-Game)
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

-- Đồng bộ bảng __EFMigrationsHistory để EF Core không báo lỗi lệch Migration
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
-- SEED DATA: CẬP NHẬT DỮ LIỆU ĐẦY ĐỦ CHO BỘ ĐỀ & 8 CHẾ ĐỘ GAME TRONG SSMS
-- =============================================================================
DECLARE @HostUserId uniqueidentifier = '11111111-1111-1111-1111-111111111111';
DECLARE @StudentUser1 uniqueidentifier = '22222222-2222-2222-2222-222222222222';
DECLARE @StudentUser2 uniqueidentifier = '33333333-3333-3333-3333-333333333333';

IF EXISTS (SELECT 1 FROM [dbo].[users] WHERE [email] = N'nhatlong12112005@gmail.com')
BEGIN
    SELECT TOP 1 @HostUserId = [id] FROM [dbo].[users] WHERE [email] = N'nhatlong12112005@gmail.com';
END
ELSE IF NOT EXISTS (SELECT 1 FROM [dbo].[users] WHERE [id] = @HostUserId)
BEGIN
    INSERT INTO [dbo].[users] ([id], [email], [password_hash], [nickname], [is_admin], [status])
    VALUES (@HostUserId, N'nhatlong12112005@gmail.com', N'$2a$11$K7gJ8Q9Z0X1Y2W3V4U5T6O7P8Q9R0S1T2U3V4W5X6Y7Z8A9B0C1D2', N'Nguyễn Nhật Long (Host)', 1, N'ACTIVE');

    INSERT INTO [dbo].[user_quotas] ([id], [user_id], [ai_generation_limit], [ai_used_today], [max_room_capacity])
    VALUES (NEWID(), @HostUserId, 50, 2, 100);
END

IF EXISTS (SELECT 1 FROM [dbo].[users] WHERE [email] = N'daokimnghia@gamingedu.vn')
BEGIN
    SELECT TOP 1 @StudentUser1 = [id] FROM [dbo].[users] WHERE [email] = N'daokimnghia@gamingedu.vn';
END
ELSE IF NOT EXISTS (SELECT 1 FROM [dbo].[users] WHERE [id] = @StudentUser1)
BEGIN
    INSERT INTO [dbo].[users] ([id], [email], [password_hash], [nickname], [is_admin], [status])
    VALUES (@StudentUser1, N'daokimnghia@gamingedu.vn', N'$2a$11$K7gJ8Q9Z0X1Y2W3V4U5T6O7P8Q9R0S1T2U3V4W5X6Y7Z8A9B0C1D2', N'Đào Kim Nghĩa', 0, N'ACTIVE');

    INSERT INTO [dbo].[user_quotas] ([id], [user_id], [ai_generation_limit], [ai_used_today], [max_room_capacity])
    VALUES (NEWID(), @StudentUser1, 20, 1, 50);
END

IF EXISTS (SELECT 1 FROM [dbo].[users] WHERE [email] = N'sv23ct111@gamingedu.vn')
BEGIN
    SELECT TOP 1 @StudentUser2 = [id] FROM [dbo].[users] WHERE [email] = N'sv23ct111@gamingedu.vn';
END
ELSE IF NOT EXISTS (SELECT 1 FROM [dbo].[users] WHERE [id] = @StudentUser2)
BEGIN
    INSERT INTO [dbo].[users] ([id], [email], [password_hash], [nickname], [is_admin], [status])
    VALUES (@StudentUser2, N'sv23ct111@gamingedu.vn', N'$2a$11$K7gJ8Q9Z0X1Y2W3V4U5T6O7P8Q9R0S1T2U3V4W5X6Y7Z8A9B0C1D2', N'Chiến Binh Tri Thức 23CT111', 0, N'ACTIVE');

    INSERT INTO [dbo].[user_quotas] ([id], [user_id], [ai_generation_limit], [ai_used_today], [max_room_capacity])
    VALUES (NEWID(), @StudentUser2, 20, 0, 50);
END

-- Tạo Nhóm học tập mẫu (Lớp 23CT111)
DECLARE @GroupId uniqueidentifier = '44444444-4444-4444-4444-444444444444';
IF EXISTS (SELECT 1 FROM [dbo].[groups] WHERE [group_code] = N'23CT111')
BEGIN
    SELECT TOP 1 @GroupId = [id] FROM [dbo].[groups] WHERE [group_code] = N'23CT111';
END
ELSE IF NOT EXISTS (SELECT 1 FROM [dbo].[groups] WHERE [id] = @GroupId)
BEGIN
    INSERT INTO [dbo].[groups] ([id], [host_id], [name], [description], [group_code], [status])
    VALUES (@GroupId, @HostUserId, N'Lớp 23CT111 - Kiểm Thử Phần Mềm & Đấu Trường Tri Thức', N'Nhóm học tập và thi đấu 8 chế độ Game Giáo Dục', N'23CT111', N'ACTIVE');
END

IF NOT EXISTS (SELECT 1 FROM [dbo].[group_members] WHERE [group_id] = @GroupId AND [user_id] = @HostUserId)
    INSERT INTO [dbo].[group_members] ([id], [group_id], [user_id], [status]) VALUES (NEWID(), @GroupId, @HostUserId, N'ACTIVE');
IF NOT EXISTS (SELECT 1 FROM [dbo].[group_members] WHERE [group_id] = @GroupId AND [user_id] = @StudentUser1)
    INSERT INTO [dbo].[group_members] ([id], [group_id], [user_id], [status]) VALUES (NEWID(), @GroupId, @StudentUser1, N'ACTIVE');
IF NOT EXISTS (SELECT 1 FROM [dbo].[group_members] WHERE [group_id] = @GroupId AND [user_id] = @StudentUser2)
    INSERT INTO [dbo].[group_members] ([id], [group_id], [user_id], [status]) VALUES (NEWID(), @GroupId, @StudentUser2, N'ACTIVE');

-- Tạo Bộ đề Tổng hợp Đấu Trường Tri Thức
DECLARE @QuizId uniqueidentifier = '55555555-5555-5555-5555-555555555555';
DECLARE @Slide1Id uniqueidentifier = '55555555-0001-0001-0001-555555555555';
DECLARE @Slide2Id uniqueidentifier = '55555555-0002-0002-0002-555555555555';
DECLARE @Slide3Id uniqueidentifier = '55555555-0003-0003-0003-555555555555';
DECLARE @Slide4Id uniqueidentifier = '55555555-0004-0004-0004-555555555555';

IF NOT EXISTS (SELECT 1 FROM [dbo].[quizzes] WHERE [id] = @QuizId)
BEGIN
    INSERT INTO [dbo].[quizzes] ([id], [creator_id], [title], [topic], [is_public], [is_deleted])
    VALUES (@QuizId, @HostUserId, N'Đấu Trường Tri Thức Liên Môn: Thuật Toán, Lịch Sử Cổ Trang & Vật Lý', N'Tổng hợp 8 Game', 1, 0);

    INSERT INTO [dbo].[slides] ([id], [quiz_id], [type], [question_text], [time_limit], [points], [status], [order_index], [is_deleted], [is_ai_generated])
    VALUES
        (@Slide1Id, @QuizId, N'QUIZ', N'Thuật toán nào thường được dùng để tìm đường đi ngắn nhất hoặc loang vùng lãnh thổ trên lưới (Hex Conquest)?', 30, 100, N'PUBLISHED', 0, 0, 0),
        (@Slide2Id, @QuizId, N'QUIZ', N'Trong vật lý ném xiên (bắn pháo Parabol) không có lực cản không khí, góc bắn nào cho tầm xa cực đại?', 30, 100, N'PUBLISHED', 1, 0, 0),
        (@Slide3Id, @QuizId, N'QUIZ', N'Chiến thắng Bạch Đằng năm 938 gắn liền với vị anh hùng dân tộc nào?', 30, 100, N'PUBLISHED', 2, 0, 0),
        (@Slide4Id, @QuizId, N'QUIZ', N'Hành tinh nào được mệnh danh là Hành tinh Đỏ trong Hệ Mặt Trời?', 30, 100, N'PUBLISHED', 3, 0, 0);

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

-- Tạo 8 Phòng chơi đại diện cho đủ 8 Chế độ Game (1 Naval War + 7 Multi-Game Modes)
DECLARE @RoomTdId uniqueidentifier = '66666666-0002-0002-0002-666666666666';
DECLARE @RoomHexId uniqueidentifier = '66666666-0001-0001-0001-666666666666';
DECLARE @RoomBoatId uniqueidentifier = '66666666-0003-0003-0003-666666666666';
DECLARE @RoomTrainId uniqueidentifier = '66666666-0004-0004-0004-666666666666';
DECLARE @RoomArtilleryId uniqueidentifier = '66666666-0005-0005-0005-666666666666';
DECLARE @RoomAmongUsId uniqueidentifier = '66666666-0006-0006-0006-666666666666';
DECLARE @RoomBomberId uniqueidentifier = '66666666-0007-0007-0007-666666666666';
DECLARE @RoomNavalId uniqueidentifier = '66666666-0008-0008-0008-666666666666';

IF NOT EXISTS (SELECT 1 FROM [dbo].[rooms] WHERE [id] = @RoomTdId)
BEGIN
    INSERT INTO [dbo].[rooms] ([id], [host_id], [quiz_id], [pin_code], [mode], [game_type], [status], [map_size])
    VALUES
        (@RoomHexId,       @HostUserId, @QuizId, N'HEX101', N'PLAYER_PACED', N'HEX_CONQUEST',   N'PLAYING', 11),
        (@RoomTdId,        @HostUserId, @QuizId, N'TD2026', N'PLAYER_PACED', N'TOWER_DEFENSE',  N'PLAYING', 8),
        (@RoomBoatId,      @HostUserId, @QuizId, N'BOAT88', N'PLAYER_PACED', N'DRAGON_BOAT',    N'PLAYING', 10),
        (@RoomTrainId,     @HostUserId, @QuizId, N'RAIL99', N'PLAYER_PACED', N'RUNAWAY_TRAIN',  N'PLAYING', 12),
        (@RoomArtilleryId, @HostUserId, @QuizId, N'CANNON', N'PLAYER_PACED', N'ARTILLERY_DUEL', N'PLAYING', 10),
        (@RoomAmongUsId,   @HostUserId, @QuizId, N'SPACE9', N'PLAYER_PACED', N'EDU_AMONG_US',   N'PLAYING', 10),
        (@RoomBomberId,    @HostUserId, @QuizId, N'BOMB15', N'PLAYER_PACED', N'QUIZ_BOMBERMAN', N'PLAYING', 15),
        (@RoomNavalId,     @HostUserId, @QuizId, N'NAVAL1', N'PLAYER_PACED', N'NAVAL_WAR',      N'PLAYING', 15);

    -- Thêm người chơi vào phòng Thủ Thành Cổ Trang (TD2026) & Hải Tặc Tri Thức (NAVAL1)
    DECLARE @PlayerLongTd uniqueidentifier = '77777777-0001-0001-0001-777777777777';
    DECLARE @PlayerNghiaTd uniqueidentifier = '77777777-0002-0002-0002-777777777777';

    INSERT INTO [dbo].[room_players] ([id], [room_id], [user_id], [nickname], [total_score], [team_side], [current_combo], [max_combo], [player_role], [action_points], [is_isolated])
    VALUES
        (@PlayerLongTd,  @RoomTdId, @HostUserId,   N'Nguyễn Nhật Long (Long Thành)', 450, N'TEAM_A', 3, 3, N'CAPTAIN', 200, 0),
        (@PlayerNghiaTd, @RoomTdId, @StudentUser1, N'Đào Kim Nghĩa (Hổ Quan)',       300, N'TEAM_B', 2, 2, N'CAPTAIN', 150, 0);

    -- Lưu trạng thái bản đồ mẫu vào bảng room_game_states cho cả 7 Game mới
    INSERT INTO [dbo].[room_game_states] ([id], [room_id], [team_or_group], [hp_or_progress], [board_state_json], [skills_state_json])
    VALUES
        (NEWID(), @RoomHexId,       N'GLOBAL_MAP', 70,   N'{"rows":11,"cols":11,"teamACells":12,"teamBCells":9}', N'{"shieldUsedA":false,"bombUsedA":false}'),
        (NEWID(), @RoomTdId,        N'GLOBAL_MAP', 1000, N'{"teamABaseHp":1000,"teamBBaseHp":820,"towers":[{"id":"t1","ownerTeam":"TEAM_A","x":0,"y":2,"lane":0,"type":"ARCHER","level":2},{"id":"t2","ownerTeam":"TEAM_A","x":2,"y":3,"lane":0,"type":"FREEZE","level":1},{"id":"t3","ownerTeam":"TEAM_A","x":4,"y":4,"lane":1,"type":"LASER","level":2}]}', N'{"globalFreeze":1,"towerBoost":1}'),
        (NEWID(), @RoomBoatId,      N'GLOBAL_MAP', 450,  N'{"boatA":{"distance":450,"currentLane":1},"boatB":{"distance":390,"currentLane":2}}', N'{"nitroBoost":1,"windShield":1}'),
        (NEWID(), @RoomTrainId,     N'GLOBAL_MAP', 50,   N'{"gridCols":12,"gridRows":8,"train":{"x":5,"y":2,"dx":1,"dy":0,"isDerailed":false}}', N'{"emergencyBrake":1}'),
        (NEWID(), @RoomArtilleryId, N'GLOBAL_MAP', 1000, N'{"fortressHpA":1000,"fortressHpB":760,"basePosA":12,"basePosB":88,"mountainHeight":28,"currentWind":3}', N'{"domeShield":1,"piercingShell":1}'),
        (NEWID(), @RoomAmongUsId,   N'GLOBAL_MAP', 64,   N'{"stationProgress":64,"meltdownActive":false,"meetingActive":false}', N'{"biometricScan":1,"systemShield":1}'),
        (NEWID(), @RoomBomberId,    N'GLOBAL_MAP', 100,  N'{"size":15,"players":[{"nickname":"Nguyễn Nhật Long","r":1,"c":1,"hp":5},{"nickname":"Đào Kim Nghĩa","r":13,"c":13,"hp":4}]}', N'{"longFire":1,"kickBomb":1}');

    -- Lưu nhật ký hành động mẫu vào bảng room_game_actions
    INSERT INTO [dbo].[room_game_actions] ([id], [room_id], [player_id], [slide_id], [action_type], [action_payload_json], [action_result])
    VALUES
        (NEWID(), @RoomTdId, @PlayerLongTd,  @Slide1Id, N'BUILD_TOWER', N'{"x":0,"y":2,"lane":0,"towerType":"ARCHER"}', N'SUCCESS_BUILT_ARCHER_TOWER'),
        (NEWID(), @RoomTdId, @PlayerLongTd,  @Slide2Id, N'BUILD_TOWER', N'{"x":4,"y":4,"lane":1,"towerType":"LASER"}',  N'SUCCESS_BUILT_CANNON_TOWER'),
        (NEWID(), @RoomTdId, @PlayerNghiaTd, @Slide3Id, N'SPAWN_CREEP', N'{"creepType":"TANK","lane":1}',              N'SUCCESS_SPAWNED_TANK_300HP');

    -- Lưu phản hồi câu hỏi mẫu (player_responses) & Hỏi đáp (questions_qa) & AI Job (ai_jobs)
    INSERT INTO [dbo].[player_responses] ([id], [room_player_id], [slide_id], [answer_data], [is_correct], [score_awarded], [response_time_ms])
    VALUES
        (NEWID(), @PlayerLongTd,  @Slide1Id, N'{"selectedOptionIndex":0}', 1, 150, 3200),
        (NEWID(), @PlayerLongTd,  @Slide2Id, N'{"selectedOptionIndex":1}', 1, 150, 2800),
        (NEWID(), @PlayerNghiaTd, @Slide3Id, N'{"selectedOptionIndex":1}', 1, 150, 4100);

    INSERT INTO [dbo].[questions_qa] ([id], [room_id], [player_id], [content], [upvotes], [status])
    VALUES
        (NEWID(), @RoomTdId, @PlayerNghiaTd, N'Thầy ơi cho em hỏi trụ Gia Cát Liên Nỏ Đài nâng cấp tối đa được mấy cấp ạ?', 5, N'ANSWERED');

    INSERT INTO [dbo].[ai_jobs] ([id], [user_id], [quiz_id], [status], [file_url], [completed_at])
    VALUES
        (NEWID(), @HostUserId, @QuizId, N'COMPLETED', N'https://gamingedu.vn/uploads/bo_de_lien_mon_8_game_2026.pdf', GETUTCDATE());

    -- Lưu dữ liệu mẫu cho Hải Tặc Tri Thức (naval_teams, naval_ships, naval_actions)
    INSERT INTO [dbo].[naval_teams] ([id], [room_id], [team_side], [radar_remaining], [shield_remaining], [precision_shot_remaining], [team_combo], [ships_remaining])
    VALUES
        (NEWID(), @RoomNavalId, N'TEAM_A', 2, 2, 1, 3, 5),
        (NEWID(), @RoomNavalId, N'TEAM_B', 1, 2, 1, 1, 4);

    INSERT INTO [dbo].[naval_ships] ([id], [room_id], [team_side], [ship_type], [coordinates], [is_sunk])
    VALUES
        (NEWID(), @RoomNavalId, N'TEAM_A', 5, N'[{"r":2,"c":2,"hit":false},{"r":2,"c":3,"hit":false},{"r":2,"c":4,"hit":false},{"r":2,"c":5,"hit":false},{"r":2,"c":6,"hit":false}]', 0),
        (NEWID(), @RoomNavalId, N'TEAM_B', 3, N'[{"r":5,"c":5,"hit":true},{"r":5,"c":6,"hit":true},{"r":5,"c":7,"hit":true}]', 1);

    INSERT INTO [dbo].[naval_actions] ([id], [room_id], [player_id], [attacker_team], [target_team], [action_type], [target_row], [target_col], [result], [sunk_ship_type])
    VALUES
        (NEWID(), @RoomNavalId, @PlayerLongTd, N'TEAM_A', N'TEAM_B', N'FIRE_SHOT', 5, 7, N'SUNK', 3);
END
GO

-- Hiển thị danh sách toàn bộ các bảng trong CSDL GameEdu và số dòng hiện tại
SELECT 
    t.name AS [Ten_Bang_Trong_SSMS],
    SUM(p.rows) AS [So_Dong_Du_Lieu]
FROM sys.tables t
INNER JOIN sys.partitions p ON t.object_id = p.object_id
WHERE p.index_id IN (0, 1)
GROUP BY t.name
ORDER BY t.name;
GO
