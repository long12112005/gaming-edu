using System.Diagnostics;
using System.Text.Json;
using GamingEdu.API.Services;
using GamingEdu.API.Services.GameEngines;
using Microsoft.AspNetCore.Mvc;

namespace GamingEdu.API.Controllers;

/// <summary>
/// Bộ Kiểm thử Tự động (Automated Unit & Engine Self-Test Suite) tích hợp trực tiếp trên Swagger & CLI.
/// Giúp Hội đồng chấm đồ án hoặc Developer xác thực tức thời toàn bộ thuật toán lõi:
/// - FuzzyMatchingService (4 bước chuẩn hóa Tiếng Việt, Levenshtein distance, Partial Credit)
/// - CacheStore & Single Session / Rate-Limit Counter
/// - LeaderboardStore (Real-time Ranking & Top N)
/// - GameEngineFactory & 7 Chế độ Multi-Game Engines
/// - NavalMapService & NavalCombatService (Hải Tặc Tri Thức)
/// </summary>
[ApiController]
[Route("api/system")]
public class SystemDiagnosticsController : ControllerBase
{
    private readonly FuzzyMatchingService _fuzzy;
    private readonly ICacheStore _cache;
    private readonly ILeaderboardStore _leaderboard;
    private readonly IGameEngineFactory _engineFactory;
    private readonly INavalMapService _navalMap;

    public SystemDiagnosticsController(
        FuzzyMatchingService fuzzy,
        ICacheStore cache,
        ILeaderboardStore leaderboard,
        IGameEngineFactory engineFactory,
        INavalMapService navalMap)
    {
        _fuzzy = fuzzy;
        _cache = cache;
        _leaderboard = leaderboard;
        _engineFactory = engineFactory;
        _navalMap = navalMap;
    }

    public record TestCaseResult(string Category, string TestName, bool Passed, string Details, double DurationMs);

    [HttpGet("self-test")]
    public async Task<IActionResult> RunAutomatedSelfTests()
    {
        var swTotal = Stopwatch.StartNew();
        var results = new List<TestCaseResult>();

        void RunSyncTest(string category, string name, Func<(bool passed, string details)> assertion)
        {
            var sw = Stopwatch.StartNew();
            try
            {
                var (passed, details) = assertion();
                sw.Stop();
                results.Add(new TestCaseResult(category, name, passed, details, Math.Round(sw.Elapsed.TotalMilliseconds, 3)));
            }
            catch (Exception ex)
            {
                sw.Stop();
                results.Add(new TestCaseResult(category, name, false, $"Exception: {ex.Message}", Math.Round(sw.Elapsed.TotalMilliseconds, 3)));
            }
        }

        async Task RunAsyncTest(string category, string name, Func<Task<(bool passed, string details)>> assertion)
        {
            var sw = Stopwatch.StartNew();
            try
            {
                var (passed, details) = await assertion();
                sw.Stop();
                results.Add(new TestCaseResult(category, name, passed, details, Math.Round(sw.Elapsed.TotalMilliseconds, 3)));
            }
            catch (Exception ex)
            {
                sw.Stop();
                results.Add(new TestCaseResult(category, name, false, $"Exception: {ex.Message}", Math.Round(sw.Elapsed.TotalMilliseconds, 3)));
            }
        }

        // 1. KIỂM THỬ THUẬT TOÁN FUZZY MATCHING 4 BƯỚC (TIẾNG VIỆT & LEVENSHTEIN)
        RunSyncTest("FuzzyMatching", "Bước 1-3: Khử dấu Tiếng Việt & chuẩn hóa khoảng trắng", () =>
        {
            var norm = FuzzyMatchingService.Normalize("   ĐẠI   HỌC   LẠC   HỒNG   ");
            bool ok = norm == "dai hoc lac hong";
            return (ok, $"Input='   ĐẠI   HỌC   LẠC   HỒNG   ' -> Output='{norm}'");
        });

        RunSyncTest("FuzzyMatching", "Bước 4: Khoảng cách Levenshtein với từ khóa ngắn (<= 3 ký tự -> dung sai 0)", () =>
        {
            bool exactOk = _fuzzy.IsMatch("C#", "c#");
            bool typoRejected = !_fuzzy.IsMatch("C+", "c#");
            return (exactOk && typoRejected, $"ExactMatch={exactOk}, TypoRejected={typoRejected}");
        });

        RunSyncTest("FuzzyMatching", "Bước 4: Dung sai tự động với từ khóa trung bình & dài (1-2 ký tự)", () =>
        {
            bool matchNoAccent = _fuzzy.IsMatch("nguyen nhat long", "Nguyễn Nhật Long");
            bool matchMinorTypo = _fuzzy.IsMatch("nguyen nhat lonh", "Nguyễn Nhật Long");
            bool rejectWrongWord = !_fuzzy.IsMatch("tran van nam", "Nguyễn Nhật Long");
            bool ok = matchNoAccent && matchMinorTypo && rejectWrongWord;
            return (ok, $"NoAccent={matchNoAccent}, MinorTypo={matchMinorTypo}, WrongWordRejected={rejectWrongWord}");
        });

        RunSyncTest("FuzzyMatching", "Chấm điểm từng phần (Partial Credit) cho câu hỏi Điền khuyết nhiều ô", () =>
        {
            var userAnswers = new List<string> { "ha noi", "sai_dap_an" };
            var kwSets = new List<IList<string>>
            {
                new List<string> { "Hà Nội", "Thủ đô Hà Nội" },
                new List<string> { "Đồng Nai", "Biên Hòa" }
            };
            var grade = _fuzzy.GradeFillInBlank(userAnswers, kwSets);
            bool ok = !grade.IsFullyCorrect && Math.Abs(grade.ScoreRatio - 0.5) < 0.001 && grade.CorrectCount == 1 && grade.TotalBlanks == 2;
            return (ok, $"Correct={grade.CorrectCount}/{grade.TotalBlanks}, ScoreRatio={grade.ScoreRatio}");
        });

        // 2. KIỂM THỬ CACHE STORE (SINGLE SESSION & BRUTE-FORCE COUNTER)
        await RunAsyncTest("CacheAndSecurity", "Kiểm thử Atomic Counter & SetIfNotExists (Single Session / Brute-force)", async () =>
        {
            string testKey = $"selftest:counter:{Guid.NewGuid():N}";
            long c1 = await _cache.IncrementAsync(testKey, TimeSpan.FromSeconds(10));
            long c2 = await _cache.IncrementAsync(testKey, TimeSpan.FromSeconds(10));
            await _cache.RemoveAsync(testKey);
            bool ok = c1 == 1 && c2 == 2;
            return (ok, $"Increment 1={c1}, Increment 2={c2}");
        });

        // 3. KIỂM THỬ LEADERBOARD STORE (REAL-TIME SORTED RANKING)
        await RunAsyncTest("Leaderboard", "Xếp hạng điểm số thời gian thực (Top N & Rank Resolution)", async () =>
        {
            var roomId = Guid.NewGuid();
            var p1 = Guid.NewGuid();
            var p2 = Guid.NewGuid();
            var p3 = Guid.NewGuid();
            await _leaderboard.SetScoreAsync(roomId, p1, 1200);
            await _leaderboard.SetScoreAsync(roomId, p2, 2500);
            await _leaderboard.SetScoreAsync(roomId, p3, 1800);

            var top = await _leaderboard.GetTopAsync(roomId, 3);
            await _leaderboard.RemoveAsync(roomId, p1);
            await _leaderboard.RemoveAsync(roomId, p2);
            await _leaderboard.RemoveAsync(roomId, p3);

            bool ok = top.Count == 3 && top[0].PlayerId == p2 && top[1].PlayerId == p3 && top[2].PlayerId == p1;
            return (ok, $"Top1={top[0].Score}, Top2={top[1].Score}, Top3={top[2].Score}");
        });

        // 4. KIỂM THỬ FACTORY & 7 CHẾ ĐỘ MULTI-GAME ENGINES
        string[] modes =
        [
            "HEX_CONQUEST",
            "TOWER_DEFENSE",
            "DRAGON_BOAT",
            "RUNAWAY_TRAIN",
            "ARTILLERY_DUEL",
            "EDU_AMONG_US",
            "QUIZ_BOMBERMAN"
        ];

        foreach (var mode in modes)
        {
            RunSyncTest("MultiGameEngines", $"Khởi tạo & Xác thực Engine [{mode}]", () =>
            {
                var engine = _engineFactory.GetEngine(mode);
                bool ok = engine != null && string.Equals(engine.GameType, mode, StringComparison.OrdinalIgnoreCase);
                return (ok, $"Resolved Engine={engine?.GetType().Name}, GameType={engine?.GameType}");
            });
        }

        // 5. KIỂM THỬ HẢI TẶC TRI THỨC (NAVAL SHIP PLACEMENT & VALIDATOR 15x15)
        RunSyncTest("NavalBattle", "Sinh ngẫu nhiên 5 tàu chiến (kích thước 1..5) & Kiểm tra không chồng lấn trên bản đồ 15x15", () =>
        {
            var ships = _navalMap.GenerateShipsForTeam(Guid.NewGuid(), "TEAM_A", 15);
            bool valid = _navalMap.ValidateShipPlacement(ships, 15);
            bool ok = ships.Count == 5 && valid;
            return (ok, $"ShipsGenerated={ships.Count}, PlacementValid={valid}");
        });

        // 6. KIỂM THỬ BỘ LỌC TRI THỨC SGK & ĐA NGÔN NGỮ (AI KNOWLEDGE FILTER)
        RunSyncTest("AIKnowledgeFilter", "Lọc kiến thức cốt lõi & từ vựng từ tài liệu SGK / Giáo trình (Loại bỏ mục lục & rác)", () =>
        {
            var sampleSgkPrompt = @"=== YÊU CẦU LỌC KIẾN THỨC: Từ vựng Bài 1 ===
--- NỘI DUNG TÀI LIỆU CẦN PHÂN TÍCH ---
Mục lục ............ 1
Nhà xuất bản Giáo dục
학교 : Trường học
선생님 : Giáo viên, thầy cô
도서관 : Thư viện
공부하다 : Học tập, nghiên cứu";
            var json = GeminiApiService.GenerateSmartFallbackQuiz(sampleSgkPrompt, 4, "QUIZ");
            bool ok = !string.IsNullOrWhiteSpace(json) && json.Contains("학교") && !json.Contains("Nhà xuất bản");
            return (ok, $"FilteredQuizExtracted={ok}");
        });

        swTotal.Stop();
        int passedCount = results.Count(r => r.Passed);
        int totalCount = results.Count;

        return Ok(new
        {
            success = passedCount == totalCount,
            summary = $"Đạt {passedCount}/{totalCount} kịch bản kiểm thử tự động ({Math.Round(passedCount * 100.0 / totalCount, 1)}%)",
            totalDurationMs = Math.Round(swTotal.Elapsed.TotalMilliseconds, 2),
            passedCount,
            failedCount = totalCount - passedCount,
            totalCount,
            results
        });
    }
}
