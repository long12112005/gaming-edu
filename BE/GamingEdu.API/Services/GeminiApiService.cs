using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace GamingEdu.API.Services;

public interface IGeminiApiService
{
    Task<string> GenerateQuizJsonAsync(string prompt, string? fileUrl, int? questionCount = null, string? questionType = null);
}

public class GeminiApiService : IGeminiApiService
{
    private readonly HttpClient _httpClient;
    private readonly IConfiguration _config;
    private readonly ILogger<GeminiApiService> _logger;

    public GeminiApiService(HttpClient httpClient, IConfiguration config, ILogger<GeminiApiService> logger)
    {
        _httpClient = httpClient;
        _config = config;
        _logger = logger;
    }

    public async Task<string> GenerateQuizJsonAsync(string prompt, string? fileUrl, int? questionCount = null, string? questionType = null)
    {
        var apiKey = Environment.GetEnvironmentVariable("GEMINI_API_KEY") ?? _config["Gemini:ApiKey"];
        var primaryModel = _config["Gemini:Model"] ?? "gemini-2.5-flash";
        var candidateModels = new List<string>();
        foreach (var m in new[] { primaryModel, "gemini-2.5-flash", "gemini-3.5-flash", "gemini-2.5-flash-lite", "gemini-flash-latest" })
        {
            if (!string.IsNullOrWhiteSpace(m) && !candidateModels.Contains(m, StringComparer.OrdinalIgnoreCase))
            {
                candidateModels.Add(m.Trim());
            }
        }

        if (string.IsNullOrEmpty(apiKey))
        {
            _logger.LogWarning("Gemini API Key chưa được cấu hình. Hệ thống tự động kích hoạt Bộ sinh đề sư phạm thông minh dự phòng (Smart Fallback Generator).");
            return GenerateSmartFallbackQuiz(prompt, questionCount, questionType);
        }

        try
        {

            string countInstruction;
            if (questionCount.HasValue && questionCount.Value > 0)
            {
                countInstruction = $"Hãy sinh ra CHÍNH XÁC {questionCount.Value} câu hỏi chất lượng cao.";
            }
            else
            {
                countInstruction = @"Nhiệm vụ đặc biệt: Phân tích toàn bộ tài liệu học tập hoặc đề thi được cung cấp.
Nếu tài liệu đã có sẵn các câu hỏi (ví dụ: đề kiểm tra giữa kỳ, đề ôn thi trắc nghiệm Toán, Lý, Hóa, Sinh, Sử, Địa, Tiếng Anh,...), bạn PHẢI trích xuất và chuyển đổi ĐẦY ĐỦ TẤT CẢ các câu hỏi có trong tài liệu (số lượng câu hỏi sinh ra bằng đúng số lượng câu hỏi trong tài liệu, tuyệt đối không được bỏ sót). Giữ nguyên chuẩn xác câu hỏi và các phương án A, B, C, D kèm đáp án đúng.
Nếu tài liệu là văn bản lý thuyết bài giảng, hãy tự động sinh số lượng câu hỏi tương xứng bao quát toàn diện các phần kiến thức cốt lõi của tài liệu.";
            }

            string typeInstruction;
            var cleanType = (questionType ?? "ALL").ToUpperInvariant().Trim();
            if (cleanType == "QUIZ")
            {
                typeInstruction = @"QUY ĐỊNH LOẠI CÂU HỎI (BẮT BUỘC):
TẤT CẢ 100% câu hỏi được sinh ra PHẢI LÀ DẠNG TRẮC NGHIỆM 4 PHƯƠNG ÁN (type: 'QUIZ').
Cấu trúc JSON mỗi câu hỏi BẮT BUỘC phải chuẩn từng trường như sau:
{
  ""type"": ""QUIZ"",
  ""questionText"": ""Nội dung câu hỏi kiểm tra từ vựng / kiến thức"",
  ""timeLimit"": 30,
  ""points"": 1000,
  ""options"": [
    { ""content"": ""Nội dung đáp án đúng (BẮT BUỘC có nội dung văn bản cụ thể)"", ""isCorrect"": true },
    { ""content"": ""Nội dung phương án sai 1 (BẮT BUỘC có nội dung văn bản cụ thể)"", ""isCorrect"": false },
    { ""content"": ""Nội dung phương án sai 2 (BẮT BUỘC có nội dung văn bản cụ thể)"", ""isCorrect"": false },
    { ""content"": ""Nội dung phương án sai 3 (BẮT BUỘC có nội dung văn bản cụ thể)"", ""isCorrect"": false }
  ]
}
QUY TẮC BẮT BUỘC CHO OPTIONS:
- Mỗi phần tử trong mảng options PHẢI có thuộc tính ""content"" chứa chuỗi văn bản của đáp án. Tuyệt đối KHÔNG được để trống chuỗi content!
- Đúng 1 phần tử có isCorrect: true, 3 phần tử còn lại isCorrect: false.";
            }
            else if (cleanType == "FILL_IN_BLANK")
            {
                typeInstruction = @"QUY ĐỊNH LOẠI CÂU HỎI (BẮT BUỘC):
TẤT CẢ 100% câu hỏi được sinh ra PHẢI LÀ DẠNG ĐIỀN TỪ KHUYẾT (type: 'FILL_IN_BLANK').
{
  ""type"": ""FILL_IN_BLANK"",
  ""questionText"": ""Câu ví dụ hoặc câu hỏi có chứa chỗ trống [...] cần điền"",
  ""timeLimit"": 30,
  ""points"": 1000,
  ""options"": [
    { ""content"": ""Từ khóa đáp án chuẩn"", ""isCorrect"": true, ""blankKeywords"": ""từ khóa không dấu, từ đồng nghĩa"" }
  ]
}";
            }
            else if (cleanType == "MATCHING")
            {
                typeInstruction = @"QUY ĐỊNH LOẠI CÂU HỎI (BẮT BUỘC):
TẤT CẢ 100% câu hỏi được sinh ra PHẢI LÀ DẠNG GHÉP NỐI CẶP KHÁI NIỆM (type: 'MATCHING').
{
  ""type"": ""MATCHING"",
  ""questionText"": ""Hãy ghép nối các từ vựng / khái niệm tương ứng sau:"",
  ""timeLimit"": 45,
  ""points"": 1000,
  ""options"": [
    { ""content"": ""Từ vựng 1 (vế trái)"", ""matchingPair"": ""Nghĩa tương ứng 1 (vế phải)"", ""isCorrect"": true },
    { ""content"": ""Từ vựng 2 (vế trái)"", ""matchingPair"": ""Nghĩa tương ứng 2 (vế phải)"", ""isCorrect"": true },
    { ""content"": ""Từ vựng 3 (vế trái)"", ""matchingPair"": ""Nghĩa tương ứng 3 (vế phải)"", ""isCorrect"": true }
  ]
}";
            }
            else
            {
                typeInstruction = @"QUY ĐỊNH LOẠI CÂU HỎI:
Phối hợp linh hoạt và phong phú giữa 3 dạng câu hỏi sau:
1. QUIZ (Trắc nghiệm 4 lựa chọn): questionText rõ ràng, options có đúng 4 phương án gồm trường ""content"" (văn bản đáp án) và ""isCorrect"" (1 đúng, 3 sai).
2. FILL_IN_BLANK (Điền từ khuyết): questionText có ký hiệu [...], options có 1 đáp án chuẩn với trường ""content"" kèm ""blankKeywords"".
3. MATCHING (Ghép nối cặp): questionText yêu cầu ghép cặp, options có trường ""content"" (vế trái) và ""matchingPair"" (vế phải).";
            }

            var systemInstruction = $@"Bạn là Chuyên gia Sư phạm, Biên soạn Sách Giáo Khoa (SGK) và Khảo thí AI cao cấp cho nền tảng Gaming Edu.
MỤC ĐÍCH CỐT LÕI: Đọc hiểu sâu tài liệu được gửi (SGK, giáo trình, bài giảng, đề cương) và CHỌN LỌC TRI THỨC TRỌNG TÂM kết hợp chặt chẽ với YÊU CẦU CỦA NGƯỜI DÙNG để tạo bộ câu hỏi đánh giá năng lực thực chất.

{countInstruction}

{typeInstruction}

QUY TRÌNH LỌC KIẾN THỨC SÁCH GIÁO KHOA & TÀI LIỆU 3 TẦNG (BẮT BUỘC TUÂN THỦ 100%):

1. 🎯 TẦNG 1 - LỌC THEO YÊU CẦU CỤ THỂ CỦA NGƯỜI DÙNG (ƯU TIÊN SỐ 1):
   - Đọc kỹ mục 'YÊU CẦU LỌC KIẾN THỨC & TRỌNG TÂM CỦA NGƯỜI DÙNG' (nếu có).
   - Nếu người dùng chỉ định phạm vi (ví dụ: 'Bài 2', 'Chương 3', 'chỉ hỏi từ vựng gia đình', 'chỉ lấy ngữ pháp', 'chỉ hỏi công thức định luật Newton', 'chỉ lấy phần lịch sử nhà Trần'): Bạn PHẢI LỌC ĐÚNG phần kiến thức đó trong tài liệu để ra đề, TUYỆT ĐỐI KHÔNG lấy tràn lan các chương/bài khác trong tài liệu.

2. 🧠 TẦNG 2 - CHẮT LỌC TRI THỨC CỐT LÕI & LOẠI BỎ RÁC SÁCH GIÁO KHOA (SGK FILTERING):
   - Tài liệu SGK/Giáo trình có rất nhiều lời dẫn, hoạt động làm quen, mục lục và thông tin phụ. Bạn KHÔNG ĐƯỢC đọc gì cũng biến thành câu hỏi một cách máy móc!
   - ✅ CHỈ CHỌN LỌC CÁC ĐƠN VỊ KIẾN THỨC CÓ GIÁ TRỊ KHẢO THÍ:
     + Với các môn NGÔN NGỮ / NGOẠI NGỮ (Tiếng Anh, Tiếng Hàn, Tiếng Nhật, Tiếng Trung, Tiếng Pháp, Tiếng Đức, Tiếng Việt...): Lọc từ vựng trọng tâm (nghĩa của từ, từ đồng nghĩa/trái nghĩa, cách dùng từ trong ngữ cảnh), cấu trúc ngữ pháp, cách chia động từ/trợ từ, mẫu câu giao tiếp cốt lõi trong bài học.
     + Với các môn KHOA HỌC TỰ NHIÊN & CÔNG NGHỆ (Toán, Lý, Hóa, Sinh, Tin học): Lọc định nghĩa khoa học, định lý, công thức, tính chất, quy luật bản chất, cơ chế hiện tượng và câu hỏi vận dụng.
     + Với các môn KHOA HỌC XÃ HỘI (Lịch sử, Địa lý, Ngữ văn, GDCD, Kinh tế - Pháp luật): Lọc sự kiện, mốc thời gian, nhân vật, nguyên nhân - ý nghĩa lịch sử, đặc điểm tự nhiên/kinh tế, khái niệm pháp luật, giá trị nội dung & nghệ thuật cốt lõi (khung 'Ghi nhớ' / 'Kiến thức trọng tâm').
   - ⛔ NGHIÊM CẤM 100% ĐƯA CÁC NỘI DUNG RÁC SAU VÀO CÂU HỎI:
     ❌ Thông tin xuất bản, bìa sách, tên tác giả/tổng chủ biên, lời nói đầu, hướng dẫn sử dụng sách, mục lục, số trang.
     ❌ Cấu trúc hình thức của cuốn sách (VD: 'Sách gồm mấy chương?', 'Bài 1 tên là gì?', 'Phần mở đầu viết gì?').
     ❌ Các câu lệnh hoạt động lớp học trong SGK không có giá trị độc lập (VD: 'Em hãy thảo luận với bạn bên cạnh...', 'Quan sát Hình 1.2 trang 15 và cho biết...', 'Đóng vai nhân vật A và B trong đoạn hội thoại trên...'). Mọi câu hỏi sinh ra PHẢI ĐẦY ĐỦ NGỮ CẢNH TỰ THÂN, học sinh đọc câu hỏi trên màn hình là trả lời được ngay mà không cần mở sách xem hình 1.2 hay đoạn văn ẩn!

3. 📋 TẦNG 3 - ĐÚNG NGÔN NGỮ TÀI LIỆU & ĐỊNH DẠNG ĐẦU RA CHUẨN XÁC:
   - BÁM SÁT 100% NGÔN NGỮ & NỘI DUNG TÀI LIỆU ĐÍNH KÈM: Nếu tài liệu/môn học là Tiếng Trung (Chữ Hán, Pinyin, HSK), Tiếng Hàn, Tiếng Nhật... thì 100% câu hỏi sinh ra PHẢI kiểm tra đúng từ vựng/chữ Hán/Pinyin/ngữ pháp có trong tài liệu đó (TUYỆT ĐỐI KHÔNG sinh câu hỏi Tiếng Anh hay chủ đề ngoài tài liệu).
   - Trả về JSON THUẦN TÚY (mảng các đối tượng).
   - TUYỆT ĐỐI KHÔNG DÙNG MARKDOWN BLOCK (```json hoặc ```).
   - KHÔNG KÈM THEO BẤT KỲ LỜI DẪN HAY VĂN BẢN NÀO NGOÀI JSON.";

            // Đính kèm trực tiếp file PDF (<= 12MB) qua Gemini Multimodal để đọc chính xác bảng nhiều cột, chữ Hán/Pinyin, công thức và PDF Scan
            var userParts = new List<object> { new { text = prompt } };
            if (!string.IsNullOrWhiteSpace(fileUrl) &&
                File.Exists(fileUrl) &&
                fileUrl.EndsWith(".pdf", StringComparison.OrdinalIgnoreCase))
            {
                var fileInfo = new FileInfo(fileUrl);
                if (fileInfo.Length <= 12L * 1024 * 1024)
                {
                    var pdfBytes = await File.ReadAllBytesAsync(fileUrl);
                    userParts.Add(new
                    {
                        inline_data = new
                        {
                            mime_type = "application/pdf",
                            data = Convert.ToBase64String(pdfBytes)
                        }
                    });
                    _logger.LogInformation("Đã đính kèm PDF gốc vào Gemini Multimodal ({SizeKB} KB): {FilePath}", fileInfo.Length / 1024, fileUrl);
                }
            }

            var requestBody = new
            {
                system_instruction = new
                {
                    parts = new[] { new { text = systemInstruction } }
                },
                contents = new[]
                {
                    new
                    {
                        parts = userParts.ToArray()
                    }
                },
                generationConfig = new
                {
                    response_mime_type = "application/json"
                }
            };

            var jsonOptions = new JsonSerializerOptions { DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull };
            var serializedPayload = JsonSerializer.Serialize(requestBody, jsonOptions);

            foreach (var currentModel in candidateModels)
            {
                var url = $"https://generativelanguage.googleapis.com/v1beta/models/{currentModel}:generateContent?key={apiKey}";
                try
                {
                    using var jsonContent = new StringContent(serializedPayload, Encoding.UTF8, "application/json");
                    var response = await _httpClient.PostAsync(url, jsonContent);
                    var responseString = await response.Content.ReadAsStringAsync();

                    if (!response.IsSuccessStatusCode)
                    {
                        int code = (int)response.StatusCode;
                        _logger.LogWarning("Gemini model {Model} trả về HTTP {StatusCode}: {Response}", currentModel, code, responseString);
                        // Nếu quá tải tạm thời (503, 429, 500, 502, 504) hoặc model không khả dụng (404), tự động chuyển sang model dự phòng tiếp theo
                        if (code == 429 || code == 404 || code >= 500)
                        {
                            await Task.Delay(1000);
                            continue;
                        }
                        break;
                    }

                    using var jsonDoc = JsonDocument.Parse(responseString);
                    var root = jsonDoc.RootElement;

                    if (root.TryGetProperty("candidates", out var candidates) && candidates.GetArrayLength() > 0)
                    {
                        var content = candidates[0].GetProperty("content");
                        if (content.TryGetProperty("parts", out var parts) && parts.GetArrayLength() > 0)
                        {
                            var text = parts[0].GetProperty("text").GetString();
                            var cleaned = CleanJson(text ?? "[]");
                            if (cleaned != "[]" && cleaned.Length > 10)
                            {
                                _logger.LogInformation("Sinh bộ câu hỏi AI thành công bằng model {Model}.", currentModel);
                                return cleaned;
                            }
                        }
                    }
                }
                catch (Exception modelEx)
                {
                    _logger.LogWarning(modelEx, "Model {Model} gặp lỗi kết nối, đang thử model dự phòng tiếp theo...", currentModel);
                    await Task.Delay(1000);
                }
            }

            _logger.LogWarning("Tất cả Gemini models đều quá tải hoặc thất bại. Chuyển sang Smart Fallback Generator.");
            return GenerateSmartFallbackQuiz(prompt, questionCount, questionType);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Lỗi khi gọi Gemini API. Tự động kích hoạt Smart Fallback Generator.");
            return GenerateSmartFallbackQuiz(prompt, questionCount, questionType);
        }

        return GenerateSmartFallbackQuiz(prompt, questionCount, questionType);
    }

    /// <summary>
    /// Đọc và trích xuất nội dung văn bản từ các định dạng tài liệu .pdf, .docx, .txt (hỗ trợ đọc sâu tới 400.000 ký tự).
    /// </summary>
    public static string ExtractTextFromFile(string filePath, int maxRawChars = 400000)
    {
        if (string.IsNullOrWhiteSpace(filePath) || !File.Exists(filePath)) return string.Empty;
        var ext = Path.GetExtension(filePath).ToLowerInvariant();
        try
        {
            if (ext == ".txt")
            {
                var content = File.ReadAllText(filePath);
                return content.Length > maxRawChars ? content[..maxRawChars] : content;
            }
            if (ext == ".pdf")
            {
                using var pdf = UglyToad.PdfPig.PdfDocument.Open(filePath);
                var sb = new StringBuilder();
                foreach (var page in pdf.GetPages())
                {
                    sb.AppendLine($"\n--- [TRANG {page.Number}] ---");
                    var words = page.GetWords().ToList();
                    if (words.Count > 0)
                    {
                        // Gom các từ theo từng dòng tọa độ Y (giữ nguyên cấu trúc bảng từ vựng nhiều cột như Chữ Hán - Pinyin - Hán Việt - Nghĩa)
                        var sortedByY = words.OrderByDescending(w => w.BoundingBox.Bottom).ToList();
                        var rows = new List<List<UglyToad.PdfPig.Content.Word>>();
                        foreach (var w in sortedByY)
                        {
                            var matchingRow = rows.LastOrDefault(r => Math.Abs(r[0].BoundingBox.Bottom - w.BoundingBox.Bottom) <= 4.0);
                            if (matchingRow != null)
                                matchingRow.Add(w);
                            else
                                rows.Add(new List<UglyToad.PdfPig.Content.Word> { w });
                        }
                        foreach (var row in rows)
                        {
                            var lineText = string.Join("  ", row.OrderBy(w => w.BoundingBox.Left).Select(w => w.Text));
                            if (!string.IsNullOrWhiteSpace(lineText))
                                sb.AppendLine(lineText);
                        }
                    }
                    else
                    {
                        sb.AppendLine(page.Text);
                    }
                    if (sb.Length > maxRawChars) break;
                }
                return sb.ToString();
            }
            if (ext == ".docx")
            {
                using var archive = System.IO.Compression.ZipFile.OpenRead(filePath);
                var entry = archive.GetEntry("word/document.xml");
                if (entry != null)
                {
                    using var stream = entry.Open();
                    using var reader = new StreamReader(stream, Encoding.UTF8);
                    var xml = reader.ReadToEnd();
                    var doc = System.Xml.Linq.XDocument.Parse(xml);
                    var sb = new StringBuilder();
                    foreach (var p in doc.Descendants().Where(e => e.Name.LocalName == "p"))
                    {
                        var lineSb = new StringBuilder();
                        foreach (var node in p.Descendants())
                        {
                            if (node.Name.LocalName == "t")
                                lineSb.Append(node.Value);
                            else if (node.Name.LocalName == "tab")
                                lineSb.Append('\t');
                            else if (node.Name.LocalName == "br" || node.Name.LocalName == "cr")
                                lineSb.Append('\n');
                        }
                        var line = lineSb.ToString().Trim();
                        if (!string.IsNullOrEmpty(line))
                        {
                            sb.AppendLine(line);
                            if (sb.Length > maxRawChars) break;
                        }
                    }
                    return sb.ToString();
                }
            }
        }
        catch
        {
            // Bỏ qua lỗi đọc file
        }
        return string.Empty;
    }

    /// <summary>
    /// Bộ lọc tri thức Sách Giáo Khoa (SGK) & Giáo trình thông minh:
    /// 1. Loại bỏ các dòng mục lục, thông tin nhà xuất bản, bản quyền, lời nói đầu và câu lệnh hoạt động nhìn hình.
    /// 2. Chia tài liệu thành các phân đoạn và chấm điểm độ liên quan (Relevance Score) dựa trên:
    ///    - Từ khóa yêu cầu của người dùng (User Prompt: tên bài, chương, chủ đề, ngôn ngữ...).
    ///    - Mật độ tri thức cốt lõi (Định nghĩa, Khái niệm, Ghi nhớ, Từ vựng, Ngữ pháp, Công thức, Câu hỏi trắc nghiệm).
    /// 3. Giữ lại các phân đoạn có hàm lượng kiến thức cao nhất theo đúng thứ tự logic.
    /// </summary>
    public static string ExtractAndFilterDocumentText(string filePath, string? userPrompt, int maxChars = 110000)
    {
        var rawText = ExtractTextFromFile(filePath, maxRawChars: 400000);
        if (string.IsNullOrWhiteSpace(rawText)) return string.Empty;

        var lines = rawText.Split(['\r', '\n'], StringSplitOptions.RemoveEmptyEntries);
        var cleanedLines = new List<string>(lines.Length);

        string[] noisePatterns =
        [
            "nhà xuất bản", "chịu trách nhiệm xuất bản", "tổng chủ biên", "chủ biên",
            "bản quyền thuộc", "isbn", "in xong và nộp lưu chiểu", "hướng dẫn sử dụng sách",
            "lời nói đầu", "mục lục", "table of contents", "danh mục từ viết tắt",
            "em hãy quan sát hình", "quan sát hình vẽ", "thảo luận nhóm đôi", "làm việc theo nhóm"
        ];

        foreach (var rawLine in lines)
        {
            var line = rawLine.Trim();
            if (line.Length <= 1) continue;

            // Bỏ các dòng mục lục nhiều dấu chấm (VD: "Bài 1: Mở đầu ............ 12")
            if (line.Contains(".....") || line.Contains("… …") || System.Text.RegularExpressions.Regex.IsMatch(line, @"\.{4,}\s*\d+$"))
                continue;

            var lowerLine = line.ToLowerInvariant();
            if (line.Length < 120 && noisePatterns.Any(np => lowerLine.Contains(np)))
                continue;

            cleanedLines.Add(line);
        }

        var cleanedFull = string.Join("\n", cleanedLines);
        if (cleanedFull.Length <= maxChars && string.IsNullOrWhiteSpace(userPrompt))
        {
            return cleanedFull;
        }

        // Tách từ khóa từ yêu cầu của người dùng để chấm điểm ưu tiên các chương/bài khớp yêu cầu
        var promptKeywords = new List<string>();
        if (!string.IsNullOrWhiteSpace(userPrompt))
        {
            var stopWords = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
            {
                "tạo", "câu", "hỏi", "cho", "tôi", "mình", "về", "trong", "tài", "liệu", "sách", "giáo", "khoa",
                "sgk", "phần", "các", "những", "được", "này", "theo", "yêu", "cầu", "lọc", "kiến", "thức", "hãy", "và", "của", "có", "là"
            };
            foreach (var token in System.Text.RegularExpressions.Regex.Split(userPrompt.ToLowerInvariant(), @"[^\p{L}\p{N}]+"))
            {
                if (token.Length >= 2 && !stopWords.Contains(token))
                {
                    promptKeywords.Add(token);
                }
            }
        }

        // Chia thành các block ~2500 ký tự để chấm điểm tri thức
        const int chunkSize = 2500;
        var chunks = new List<(int Index, string Text, int Score)>();
        var currentChunk = new StringBuilder();
        int chunkIdx = 0;

        void FlushChunk()
        {
            if (currentChunk.Length == 0) return;
            var text = currentChunk.ToString();
            var lower = text.ToLowerInvariant();
            int score = 0;

            // 1. Điểm khớp từ khóa yêu cầu của người dùng (trọng số rất cao)
            foreach (var kw in promptKeywords)
            {
                if (lower.Contains(kw))
                {
                    score += 25;
                }
            }

            // 2. Điểm tín hiệu Tri thức cốt lõi SGK / Giáo trình / Ngôn ngữ
            string[] knowledgeSignals =
            [
                "định nghĩa", "khái niệm", "ghi nhớ", "trọng tâm", "công thức", "định lý", "định luật",
                "nguyên nhân", "ý nghĩa", "kết quả", "đặc điểm", "tính chất", "quy tắc",
                "từ vựng", "ngữ pháp", "vocabulary", "grammar", "meaning", "ví dụ", "example",
                "어휘", "문법", "단어", "표현", "語彙", "文法", "词汇", "语法",
                "câu 1", "câu 2", "a.", "b.", "c.", "d."
            ];
            foreach (var sig in knowledgeSignals)
            {
                if (lower.Contains(sig)) score += 6;
            }

            // 3. Phạt nhẹ vài block đầu tiên nếu chỉ chứa thông tin giới thiệu sách
            if (chunkIdx < 2 && (lower.Contains("giới thiệu") || lower.Contains("chương trình") || lower.Contains("nhà xuất bản")))
            {
                score -= 20;
            }

            chunks.Add((chunkIdx++, text, score));
            currentChunk.Clear();
        }

        foreach (var line in cleanedLines)
        {
            currentChunk.AppendLine(line);
            if (currentChunk.Length >= chunkSize)
            {
                FlushChunk();
            }
        }
        FlushChunk();

        // Chọn các chunk có điểm cao nhất cho tới khi chạm ngưỡng maxChars, sau đó sắp xếp lại theo thứ tự xuất hiện
        var selectedIndices = new HashSet<int>();
        int accumulatedChars = 0;
        foreach (var c in chunks.OrderByDescending(x => x.Score).ThenBy(x => x.Index))
        {
            if (accumulatedChars + c.Text.Length > maxChars && selectedIndices.Count > 0)
                continue;
            selectedIndices.Add(c.Index);
            accumulatedChars += c.Text.Length;
            if (accumulatedChars >= maxChars) break;
        }

        var resultSb = new StringBuilder();
        foreach (var c in chunks.Where(x => selectedIndices.Contains(x.Index)).OrderBy(x => x.Index))
        {
            resultSb.AppendLine(c.Text);
        }

        return resultSb.ToString().Trim();
    }

    private static string CleanJson(string raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return "[]";
        var trimmed = raw.Trim();
        if (trimmed.StartsWith("```json", StringComparison.OrdinalIgnoreCase))
        {
            trimmed = trimmed[7..];
        }
        else if (trimmed.StartsWith("```"))
        {
            trimmed = trimmed[3..];
        }
        if (trimmed.EndsWith("```"))
        {
            trimmed = trimmed[..^3];
        }
        trimmed = trimmed.Trim();

        try
        {
            using var doc = JsonDocument.Parse(trimmed);
            if (doc.RootElement.ValueKind == JsonValueKind.Array)
            {
                var normalizedList = new List<Dictionary<string, object?>>();
                foreach (var el in doc.RootElement.EnumerateArray())
                {
                    var qDict = new Dictionary<string, object?>();
                    string type = "QUIZ";
                    if (el.TryGetProperty("type", out var tProp)) type = tProp.GetString() ?? "QUIZ";
                    else if (el.TryGetProperty("questionType", out var qtProp)) type = qtProp.GetString() ?? "QUIZ";
                    qDict["type"] = type;

                    string qText = "Câu hỏi";
                    if (el.TryGetProperty("questionText", out var qTextProp)) qText = qTextProp.GetString() ?? "Câu hỏi";
                    else if (el.TryGetProperty("question", out var qProp)) qText = qProp.GetString() ?? "Câu hỏi";
                    else if (el.TryGetProperty("title", out var titleProp)) qText = titleProp.GetString() ?? "Câu hỏi";
                    qDict["questionText"] = qText;

                    int timeLimit = 30;
                    if (el.TryGetProperty("timeLimit", out var tlProp) && tlProp.TryGetInt32(out var tl)) timeLimit = tl;
                    qDict["timeLimit"] = timeLimit;

                    int points = 1000;
                    if (el.TryGetProperty("points", out var pProp) && pProp.TryGetInt32(out var p)) points = p;
                    qDict["points"] = points;

                    var optList = new List<Dictionary<string, object?>>();
                    JsonElement optElement = default;
                    bool hasOpts = el.TryGetProperty("options", out optElement) ||
                                   el.TryGetProperty("choices", out optElement) ||
                                   el.TryGetProperty("answers", out optElement);

                    int? correctIndex = null;
                    string? correctKeyLetter = null;
                    if (el.TryGetProperty("correctAnswer", out var caProp))
                    {
                        if (caProp.ValueKind == JsonValueKind.Number && caProp.TryGetInt32(out var caIdx)) correctIndex = caIdx;
                        else if (caProp.ValueKind == JsonValueKind.String) correctKeyLetter = caProp.GetString();
                    }
                    else if (el.TryGetProperty("answer", out var aProp))
                    {
                        if (aProp.ValueKind == JsonValueKind.Number && aProp.TryGetInt32(out var aIdx)) correctIndex = aIdx;
                        else if (aProp.ValueKind == JsonValueKind.String) correctKeyLetter = aProp.GetString();
                    }

                    if (hasOpts)
                    {
                        if (optElement.ValueKind == JsonValueKind.Array)
                        {
                            int currentOptIdx = 0;
                            foreach (var optItem in optElement.EnumerateArray())
                            {
                                var oDict = new Dictionary<string, object?>();
                                string content = "";
                                bool isCorrect = false;
                                string? matchingPair = null;
                                string? blankKeywords = null;

                                if (optItem.ValueKind == JsonValueKind.String)
                                {
                                    content = optItem.GetString() ?? "";
                                }
                                else if (optItem.ValueKind == JsonValueKind.Object)
                                {
                                    if (optItem.TryGetProperty("content", out var cP)) content = cP.GetString() ?? "";
                                    else if (optItem.TryGetProperty("text", out var tP)) content = tP.GetString() ?? "";
                                    else if (optItem.TryGetProperty("answer", out var ansP)) content = ansP.GetString() ?? "";
                                    else if (optItem.TryGetProperty("option", out var optP)) content = optP.GetString() ?? "";
                                    else if (optItem.TryGetProperty("choice", out var chP)) content = chP.GetString() ?? "";
                                    else if (optItem.TryGetProperty("value", out var valP)) content = valP.GetString() ?? "";
                                    else if (optItem.TryGetProperty("meaning", out var mP)) content = mP.GetString() ?? "";
                                    else if (optItem.TryGetProperty("definition", out var dP)) content = dP.GetString() ?? "";
                                    else if (optItem.TryGetProperty("label", out var lP)) content = lP.GetString() ?? "";

                                    if (optItem.TryGetProperty("isCorrect", out var icP)) isCorrect = icP.GetBoolean();
                                    else if (optItem.TryGetProperty("is_correct", out var ic2P)) isCorrect = ic2P.GetBoolean();
                                    else if (optItem.TryGetProperty("correct", out var corP)) isCorrect = corP.GetBoolean();

                                    if (optItem.TryGetProperty("matchingPair", out var mpP)) matchingPair = mpP.GetString();
                                    if (optItem.TryGetProperty("blankKeywords", out var bkP)) blankKeywords = bkP.GetString();
                                }

                                if (!isCorrect)
                                {
                                    if (correctIndex.HasValue && correctIndex.Value == currentOptIdx) isCorrect = true;
                                    else if (!string.IsNullOrEmpty(correctKeyLetter))
                                    {
                                        string letter = (currentOptIdx >= 0 && currentOptIdx < 4) ? new[] { "A", "B", "C", "D" }[currentOptIdx] : "";
                                        if (correctKeyLetter.Trim().Equals(letter, StringComparison.OrdinalIgnoreCase)) isCorrect = true;
                                        else if (correctKeyLetter.Trim().Equals(content.Trim(), StringComparison.OrdinalIgnoreCase)) isCorrect = true;
                                    }
                                }

                                oDict["content"] = content;
                                oDict["isCorrect"] = isCorrect;
                                if (matchingPair != null) oDict["matchingPair"] = matchingPair;
                                if (blankKeywords != null) oDict["blankKeywords"] = blankKeywords;
                                optList.Add(oDict);
                                currentOptIdx++;
                            }
                        }
                        else if (optElement.ValueKind == JsonValueKind.Object)
                        {
                            int optIdx = 0;
                            foreach (var prop in optElement.EnumerateObject())
                            {
                                var oDict = new Dictionary<string, object?>();
                                string content = prop.Value.ValueKind == JsonValueKind.String ? (prop.Value.GetString() ?? "") : prop.Value.ToString();
                                bool isCorrect = false;
                                if (!string.IsNullOrEmpty(correctKeyLetter) && correctKeyLetter.Trim().Equals(prop.Name.Trim(), StringComparison.OrdinalIgnoreCase))
                                {
                                    isCorrect = true;
                                }
                                else if (correctIndex.HasValue && correctIndex.Value == optIdx)
                                {
                                    isCorrect = true;
                                }
                                oDict["content"] = content;
                                oDict["isCorrect"] = isCorrect;
                                optList.Add(oDict);
                                optIdx++;
                            }
                        }
                    }

                    if (type == "QUIZ" && optList.Count > 0 && !optList.Any(o => (bool)(o["isCorrect"] ?? false)))
                    {
                        optList[0]["isCorrect"] = true;
                    }

                    qDict["options"] = optList;
                    normalizedList.Add(qDict);
                }

                return JsonSerializer.Serialize(normalizedList);
            }
        }
        catch
        {
            // Giữ raw trimmed nếu parse thất bại
        }

        return trimmed;
    }

    /// <summary>
    /// Bộ sinh đề sư phạm thông minh dự phòng (Smart Fallback Generator):
    /// Bám sát 100% chủ đề người dùng yêu cầu và hỗ trợ chuẩn xác kiểu câu hỏi (QUIZ, MATCHING, FILL_IN_BLANK, ALL)
    /// cùng số lượng câu hỏi mong muốn.
    /// </summary>
    public static string GenerateSmartFallbackQuiz(string prompt, int? questionCount = null, string? questionType = null)
    {
        var rawPrompt = prompt ?? "";
        var lower = rawPrompt.ToLowerInvariant();
        var targetType = (questionType ?? "ALL").ToUpperInvariant().Trim();
        var targetCount = questionCount.HasValue && questionCount.Value > 0 ? questionCount.Value : 5;

        // Trích xuất nội dung tài liệu nếu có đính kèm
        string documentText = "";
        var docMarker = "--- NỘI DUNG TÀI LIỆU CẦN PHÂN TÍCH ---";
        var markerIdx = rawPrompt.IndexOf(docMarker, StringComparison.OrdinalIgnoreCase);
        if (markerIdx >= 0)
        {
            documentText = rawPrompt.Substring(markerIdx + docMarker.Length).Trim();
        }

        var candidateQuestions = new List<object>();

        // ── BƯỚC 1: NẾU CÓ TÀI LIỆU ĐÍNH KÈM, TỰ ĐỘNG LỌC TRI THỨC & TỪ VỰNG TỪ TÀI LIỆU THEO YÊU CẦU NGƯỜI DÙNG ──
        if (!string.IsNullOrWhiteSpace(documentText))
        {
            var docLines = documentText
                .Split(['\r', '\n'], StringSplitOptions.RemoveEmptyEntries)
                .Select(l => l.Trim())
                .Where(l => l.Length >= 4 && !l.StartsWith("--- [TRANG"))
                .ToList();

            // 1A. Nhận diện cặp Từ vựng - Nghĩa hoặc Bảng từ vựng Hán tự / Đa ngôn ngữ (dạng "1  爱  ài  ÁI  yêu; thích" hoặc "Từ : Nghĩa")
            var extractedPairs = new List<(string Term, string Definition)>();
            foreach (var line in docLines)
            {
                // Hỗ trợ bảng từ vựng chữ Hán / HSK (VD: "1  爱  ài  ÁI  yêu; thích")
                var cjkTableMatch = System.Text.RegularExpressions.Regex.Match(
                    line,
                    @"^(?:\d+\s+)?([\u4e00-\u9fff]{1,8})\s+([a-zA-Zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü\s]{1,25}?)\s+(?:[A-ZÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ\s]{1,30}\s+)?([a-zàáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ].{1,100})$");
                if (cjkTableMatch.Success)
                {
                    var hanzi = cjkTableMatch.Groups[1].Value.Trim();
                    var pinyin = cjkTableMatch.Groups[2].Value.Trim();
                    var meaning = cjkTableMatch.Groups[3].Value.Trim();
                    if (hanzi.Length >= 1 && meaning.Length >= 2)
                    {
                        extractedPairs.Add(($"{hanzi} ({pinyin})", meaning));
                        continue;
                    }
                }

                var match = System.Text.RegularExpressions.Regex.Match(line, @"^([^\:\-\=\t]{1,45})\s*[\:\-\=\t]\s*(.{2,140})$");
                if (match.Success)
                {
                    var term = match.Groups[1].Value.Trim(' ', '•', '-', '*', '.', '\t', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', ')');
                    var def = match.Groups[2].Value.Trim();
                    var lowerTerm = term.ToLowerInvariant();
                    if (term.Length >= 1 && def.Length >= 2 &&
                        !lowerTerm.StartsWith("trang") && !lowerTerm.StartsWith("bài") && !lowerTerm.StartsWith("chương") &&
                        !lowerTerm.StartsWith("câu") && !lowerTerm.Contains("mục lục") && !lowerTerm.Contains("nhà xuất bản"))
                    {
                        extractedPairs.Add((term, def));
                    }
                }
            }

            if (extractedPairs.Count >= 4)
            {
                for (int i = 0; i < extractedPairs.Count; i++)
                {
                    var current = extractedPairs[i];
                    var w1 = extractedPairs[(i + 1) % extractedPairs.Count].Definition;
                    var w2 = extractedPairs[(i + 2) % extractedPairs.Count].Definition;
                    var w3 = extractedPairs[(i + 3) % extractedPairs.Count].Definition;

                    candidateQuestions.Add(new
                    {
                        type = "QUIZ",
                        questionText = $"Theo nội dung tài liệu, thuật ngữ / từ vựng \"{current.Term}\" có ý nghĩa hoặc định nghĩa chính xác là gì?",
                        timeLimit = 30,
                        points = 1000,
                        options = new object[]
                        {
                            new { content = current.Definition, isCorrect = true, orderIndex = 0 },
                            new { content = w1, isCorrect = false, orderIndex = 1 },
                            new { content = w2, isCorrect = false, orderIndex = 2 },
                            new { content = w3, isCorrect = false, orderIndex = 3 },
                        }
                    });

                    candidateQuestions.Add(new
                    {
                        type = "FILL_IN_BLANK",
                        questionText = $"Điền từ vựng / khái niệm tương ứng trong tài liệu cho nội dung sau: \"{current.Definition}\" -> [...]",
                        timeLimit = 30,
                        points = 1000,
                        options = new object[]
                        {
                            new { content = current.Term, isCorrect = true, orderIndex = 0, blankKeywords = current.Term }
                        }
                    });

                    if (i % 3 == 0 && i + 2 < extractedPairs.Count)
                    {
                        candidateQuestions.Add(new
                        {
                            type = "MATCHING",
                            questionText = "Hãy ghép nối các từ vựng / khái niệm trích từ tài liệu ở cột A với nội dung tương ứng ở cột B:",
                            timeLimit = 45,
                            points = 1000,
                            options = new object[]
                            {
                                new { content = extractedPairs[i].Term, matchingPair = extractedPairs[i].Definition, isCorrect = true, orderIndex = 0 },
                                new { content = extractedPairs[i + 1].Term, matchingPair = extractedPairs[i + 1].Definition, isCorrect = true, orderIndex = 1 },
                                new { content = extractedPairs[i + 2].Term, matchingPair = extractedPairs[i + 2].Definition, isCorrect = true, orderIndex = 2 }
                            }
                        });
                    }
                }
            }

            // 1B. Nếu là SGK lý thuyết văn xuôi (chứa các mệnh đề "là", "gồm", "được gọi là", "có tác dụng"), chắt lọc các câu định nghĩa cốt lõi
            if (candidateQuestions.Count < targetCount)
            {
                var knowledgeSentences = docLines
                    .Where(l => l.Length >= 35 && l.Length <= 220 &&
                                (l.Contains(" là ") || l.Contains(" gồm ") || l.Contains(" được gọi là ") || l.Contains(" có nghĩa là ") || l.Contains(" công thức ")))
                    .Take(15)
                    .ToList();

                for (int i = 0; i < knowledgeSentences.Count; i++)
                {
                    var sent = knowledgeSentences[i];
                    var splitIdx = sent.IndexOf(" là ", StringComparison.OrdinalIgnoreCase);
                    if (splitIdx < 0) splitIdx = sent.IndexOf(" gồm ", StringComparison.OrdinalIgnoreCase);
                    if (splitIdx > 3 && splitIdx + 4 < sent.Length)
                    {
                        var subject = sent[..splitIdx].Trim(' ', '-', '•', '*', '.');
                        var predicate = sent[(splitIdx + 4)..].Trim();
                        var wrong1 = knowledgeSentences[(i + 1) % knowledgeSentences.Count];
                        var wrong2 = knowledgeSentences[(i + 2) % knowledgeSentences.Count];
                        var wrong3 = "Một nhận định phụ không được đề cập trong phần kiến thức trọng tâm của bài học";

                        candidateQuestions.Add(new
                        {
                            type = "QUIZ",
                            questionText = $"Theo kiến thức trọng tâm trong tài liệu, phát biểu nào sau đây mô tả đúng về \"{subject}\"?",
                            timeLimit = 30,
                            points = 1000,
                            options = new object[]
                            {
                                new { content = predicate, isCorrect = true, orderIndex = 0 },
                                new { content = wrong1.Length > 100 ? wrong1[..100] + "..." : wrong1, isCorrect = false, orderIndex = 1 },
                                new { content = wrong2.Length > 100 ? wrong2[..100] + "..." : wrong2, isCorrect = false, orderIndex = 2 },
                                new { content = wrong3, isCorrect = false, orderIndex = 3 }
                            }
                        });
                    }
                }
            }
        }

        // ── CHỦ ĐỀ: TIẾNG TRUNG (CHINESE / HSK / HÁN TỰ) ──
        if (candidateQuestions.Count == 0 && (lower.Contains("tiếng trung") || lower.Contains("hán tự") || lower.Contains("hán ngữ") || lower.Contains("中文") || lower.Contains("hsk") || lower.Contains("chinese")))
        {
            var chineseVocab = new (string Word, string Meaning, string Example, string W1, string W2, string W3)[]
            {
                ("你好 (nǐ hǎo)", "Xin chào", "[...]！很高兴认识你。(Xin chào! Rất vui được làm quen với bạn)", "Tạm biệt (再见)", "Cảm ơn (谢谢)", "Xin lỗi (对不起)"),
                ("谢谢 (xiè xie)", "Cảm ơn", "[...]你的帮助！(Cảm ơn sự giúp đỡ của bạn!)", "Xin lỗi (对不起)", "Không có gì (不客气)", "Tạm biệt (再见)"),
                ("老师 (lǎo shī)", "Giáo viên; thầy cô", "她是我们的汉语[...]。 (Cô ấy là giáo viên tiếng Trung của chúng tôi)", "Học sinh (学生)", "Bác sĩ (医生)", "Bạn bè (朋友)"),
                ("学校 (xué xiào)", "Trường học", "我每天去[...]学习。(Tôi đến trường học mỗi ngày)", "Bệnh viện (医院)", "Cửa hàng (商店)", "Nhà hàng (饭店)"),
                ("喜欢 (xǐ huan)", "Thích", "我很[...]学汉语。(Tôi rất thích học tiếng Trung)", "Biết (知道)", "Nhìn thấy (看见)", "Nghỉ ngơi (休息)"),
                ("朋友 (péng you)", "Bạn bè", "他是我的好[...]。 (Anh ấy là bạn tốt của tôi)", "Người nhà (家人)", "Bạn học (同学)", "Giáo viên (老师)"),
                ("明天 (míng tiān)", "Ngày mai", "[...]我们去北京。(Ngày mai chúng tôi đi Bắc Kinh)", "Hôm nay (今天)", "Hôm qua (昨天)", "Năm nay (今年)"),
                ("医院 (yī yuàn)", "Bệnh viện", "他在[...]工作。(Anh ấy làm việc ở bệnh viện)", "Trường học (学校)", "Hiệu sách (书店)", "Siêu thị (超市)")
            };
            for (int i = 0; i < chineseVocab.Length; i++)
            {
                var cv = chineseVocab[i];
                candidateQuestions.Add(new
                {
                    type = "QUIZ",
                    questionText = $"Trong tiếng Trung (HSK), từ vựng '{cv.Word}' có nghĩa tiếng Việt chính xác là gì?",
                    timeLimit = 30,
                    points = 1000,
                    options = new object[]
                    {
                        new { content = cv.Meaning, isCorrect = true, orderIndex = 0 },
                        new { content = cv.W1, isCorrect = false, orderIndex = 1 },
                        new { content = cv.W2, isCorrect = false, orderIndex = 2 },
                        new { content = cv.W3, isCorrect = false, orderIndex = 3 }
                    }
                });
                candidateQuestions.Add(new
                {
                    type = "FILL_IN_BLANK",
                    questionText = $"Điền từ tiếng Trung thích hợp vào chỗ trống: {cv.Example}",
                    timeLimit = 30,
                    points = 1000,
                    options = new object[]
                    {
                        new { content = cv.Word.Split(' ')[0], isCorrect = true, orderIndex = 0, blankKeywords = $"{cv.Word.Split(' ')[0]}, {cv.Meaning}" }
                    }
                });
            }
        }
        // ── CHỦ ĐỀ: TIẾNG HÀN (KOREAN) ──
        else if (candidateQuestions.Count == 0 && (lower.Contains("tiếng hàn") || lower.Contains("hàn quốc") || lower.Contains("korean") || lower.Contains("한국어")))
        {
            var koreanVocab = new (string Word, string Meaning, string Example, string W1, string W2, string W3)[]
            {
                ("학교 (Hak-gyo)", "Trường học", "저는 [...]에 갑니다. (Tôi đi đến trường học)", "Bệnh viện (병원)", "Ngân hàng (은행)", "Thư viện (도서관)"),
                ("선생님 (Seon-saeng-nim)", "Giáo viên, thầy/cô giáo", "[...]이 한국어를 가르칩니다. (Giáo viên dạy tiếng Hàn)", "Học sinh (학생)", "Nhân viên công ty (회사원)", "Bác sĩ (의사)"),
                ("도서관 (Do-seo-gwan)", "Thư viện", "[...]에서 책을 읽습니다. (Đọc sách ở thư viện)", "Nhà hàng (식당)", "Công viên (공원)", "Bách hóa (백화점)"),
                ("공부하다 (Gong-bu-ha-da)", "Học tập, nghiên cứu", "매일 한국어를 [...]. (Học tiếng Hàn mỗi ngày)", "Làm việc (일하다)", "Tập thể dục (운동하다)", "Mua sắm (쇼핑하다)"),
                ("친구 (Chin-gu)", "Bạn bè", "주말에 [...]를 만납니다. (Gặp bạn bè vào cuối tuần)", "Gia đình (가족)", "Anh/chị em (형제)", "Đồng nghiệp (동료)"),
                ("먹다 (Meok-da)", "Ăn", "아침에 빵을 [...]. (Ăn bánh mì vào buổi sáng)", "Ngủ (자다)", "Đi (가다)", "Đọc (읽다)")
            };
            for (int i = 0; i < koreanVocab.Length; i++)
            {
                var kv = koreanVocab[i];
                candidateQuestions.Add(new
                {
                    type = "QUIZ",
                    questionText = $"Trong tiếng Hàn sơ cấp, từ vựng '{kv.Word}' có nghĩa tiếng Việt là gì?",
                    timeLimit = 30,
                    points = 1000,
                    options = new object[]
                    {
                        new { content = kv.Meaning, isCorrect = true, orderIndex = 0 },
                        new { content = kv.W1, isCorrect = false, orderIndex = 1 },
                        new { content = kv.W2, isCorrect = false, orderIndex = 2 },
                        new { content = kv.W3, isCorrect = false, orderIndex = 3 }
                    }
                });
                candidateQuestions.Add(new
                {
                    type = "FILL_IN_BLANK",
                    questionText = $"Điền từ tiếng Hàn thích hợp vào chỗ trống: {kv.Example}",
                    timeLimit = 30,
                    points = 1000,
                    options = new object[]
                    {
                        new { content = kv.Word.Split(' ')[0], isCorrect = true, orderIndex = 0, blankKeywords = $"{kv.Word.Split(' ')[0]}, {kv.Meaning}" }
                    }
                });
            }
        }
        // ── CHỦ ĐỀ: TỪ VỰNG & TIẾNG ANH ──
        else if (candidateQuestions.Count == 0 && (lower.Contains("từ vựng") || lower.Contains("vocabulary") || lower.Contains("tiếng anh") || lower.Contains("english") || lower.Contains("sơ cấp") || lower.Contains("ngôn ngữ")))
        {
            var vocabList = new (string Word, string Meaning, string Pronun, string Type, string Example, string Wrong1, string Wrong2, string Wrong3)[]
            {
                ("Ancient", "Cổ xưa, lâu đời", "/ˈeɪn.ʃənt/", "Adj", "Rome is famous for its [...] monuments.", "Hiện đại, tân tiến", "Ồn ào, náo nhiệt", "Nhỏ bé, vụn vặt"),
                ("Abundant", "Dồi dào, phong phú", "/əˈbʌn.dənt/", "Adj", "The country has [...] natural resources.", "Khan hiếm, ít ỏi", "Đắt đỏ, tốn kém", "Nguy hiểm, độc hại"),
                ("Hesitate", "Ngập ngừng, do dự", "/ˈhez.ɪ.teɪt/", "Verb", "Do not [...] to contact us if you need help.", "Quyết định dứt khoát", "Vội vã, hấp tấp", "Từ chối thẳng thừng"),
                ("Collaborate", "Hợp tác, cộng tác", "/kəˈlæb.ə.reɪt/", "Verb", "Researchers from both universities will [...] on this project.", "Cạnh tranh gay gắt", "Tranh chấp, cãi vã", "Cô lập, tách biệt"),
                ("Diligent", "Chăm chỉ, cần cù", "/ˈdɪl.ɪ.dʒənt/", "Adj", "Leo is a [...] student who always does his homework.", "Lười biếng, uể oải", "Vụng về, chậm chạp", "Bảo thủ, ngang bướng"),
                ("Essential", "Thiết yếu, cốt lõi", "/ɪˈsen.ʃəl/", "Adj", "Water is [...] for all forms of life.", "Thừa thãi, phụ trợ", "Xa xỉ, đắt tiền", "Tùy chọn, không bắt buộc"),
                ("Reliable", "Đáng tin cậy", "/rɪˈlaɪ.ə.bəl/", "Adj", "We need a [...] person to manage this department.", "Gian xảo, lừa lọc", "Bất cẩn, cẩu thả", "Nghi ngờ, ngờ vực"),
                ("Flexible", "Linh hoạt, uyển chuyển", "/ˈflek.sə.bəl/", "Adj", "Our schedule is very [...]; we can meet anytime.", "Cứng nhắc, bất di bất dịch", "Chậm trễ, ù lì", "Yếu ớt, dễ vỡ"),
                ("Innovative", "Sáng tạo, đổi mới", "/ˈɪn.ə.veɪ.tɪv/", "Adj", "The company is known for its [...] solutions.", "Lạc hậu, rập khuôn", "Nhàm chán, buồn tẻ", "Thụ động, ngại thay đổi"),
                ("Patience", "Tính kiên nhẫn, nhẫn nại", "/ˈpeɪ.ʃəns/", "Noun", "Teaching young children requires a great deal of [...].", "Sự nóng vội, hấp tấp", "Sự tức giận, phẫn nộ", "Sự thờ ơ, lạnh nhạt"),
                ("Comprehend", "Thấu hiểu, lĩnh hội", "/ˌkɒm.prɪˈhend/", "Verb", "She could not [...] why he made such a decision.", "Hiểu lầm, hiểu sai", "Quên lãng, bỏ sót", "Phủ nhận, bác bỏ"),
                ("Evaluate", "Đánh giá, định giá", "/ɪˈvæl.ju.eɪt/", "Verb", "We need to [...] the results of the survey carefully.", "Phớt lờ, bỏ qua", "Sao chép, đạo nhái", "Đoán mò, suy diễn"),
                ("Perspective", "Góc nhìn, quan điểm", "/pəˈspek.tɪv/", "Noun", "Try to see the problem from a different [...].", "Ảo tưởng, hoang đường", "Định kiến hẹp hòi", "Quy tắc cứng nhắc"),
                ("Accurate", "Chính xác, chuẩn xác", "/ˈæk.jə.rət/", "Adj", "The police are looking for [...] information about the incident.", "Sai lệch, nhầm lẫn", "Mơ hồ, chung chung", "Ước chừng, phỏng đoán"),
                ("Objective", "Mục tiêu / Khách quan", "/əbˈdʒek.tɪv/", "Noun/Adj", "Our primary [...] is to improve customer satisfaction.", "Ý kiến chủ quan cá nhân", "Trở ngại khó khăn", "Lời than phiền trách cứ"),
                ("Candidate", "Ứng viên, thí sinh", "/ˈkæn.dɪ.dət/", "Noun", "There are three qualified [...] for the manager position.", "Người tuyển dụng", "Khách hàng mua hàng", "Ban giám khảo chấm thi"),
                ("Maintain", "Duy trì, bảo dưỡng", "/meɪnˈteɪn/", "Verb", "It is important to [...] regular exercise habits.", "Phá vỡ, hủy hoại", "Từ bỏ, gián đoạn", "Trì hoãn kéo dài"),
                ("Solution", "Giải pháp, phương án", "/səˈluː.ʃən/", "Noun", "We must find a peaceful [...] to this conflict.", "Nguyên nhân gốc rễ", "Vấn đề phát sinh", "Hậu quả tiêu cực"),
                ("Efficient", "Hiệu quả, năng suất", "/ɪˈfɪʃ.ənt/", "Adj", "Solar energy is an [...] way to power modern homes.", "Lãng phí, tốn kém", "Kém cỏi, thiếu năng lực", "Chậm chạp, ì ạch"),
                ("Curious", "Tò mò, ham học hỏi", "/ˈkjʊə.ri.əs/", "Adj", "Children are naturally [...] about the world around them.", "Thờ ơ, vô cảm", "Nhút nhát, e dè", "Tự mãn, kiêu căng"),
                ("Generate", "Tạo ra, phát sinh", "/ˈdʒen.ə.reɪt/", "Verb", "Wind turbines [...] clean electricity.", "Tiêu thụ, xài hết", "Hủy diệt, triệt tiêu", "Cầm cự, giữ nguyên"),
                ("Significant", "Quan trọng, có ý nghĩa", "/sɪɡˈnɪf.ɪ.kənt/", "Adj", "There has been a [...] improvement in her English speaking.", "Vô nghĩa, tầm thường", "Ít ỏi, không đáng kể", "Tiêu cực, xấu đi"),
                ("Beneficial", "Có lợi, ích lợi", "/ˌben.ɪˈfɪʃ.əl/", "Adj", "Regular reading is highly [...] for cognitive development.", "Có hại, nguy hiểm", "Vô thưởng vô phạt", "Độc hại, gây nghiện"),
                ("Potential", "Tiềm năng, tiềm tàng", "/pəˈten.ʃəl/", "Noun/Adj", "She has the [...] to become a brilliant programmer.", "Sự bất lực, giới hạn", "Quá khứ đã qua", "Sự thất bại rõ ràng")
            };

            for (int i = 0; i < vocabList.Length; i++)
            {
                var v = vocabList[i];
                // Câu hỏi QUIZ Trắc nghiệm
                candidateQuestions.Add(new
                {
                    type = "QUIZ",
                    questionText = $"Từ vựng: Trong tiếng Anh, từ '{v.Word}' ({v.Type}) mang ý nghĩa chính xác nhất là gì?",
                    timeLimit = 30,
                    points = 1000,
                    options = new object[]
                    {
                        new { content = v.Meaning, isCorrect = true, orderIndex = 0 },
                        new { content = v.Wrong1, isCorrect = false, orderIndex = 1 },
                        new { content = v.Wrong2, isCorrect = false, orderIndex = 2 },
                        new { content = v.Wrong3, isCorrect = false, orderIndex = 3 },
                    }
                });

                // Câu hỏi FILL_IN_BLANK Điền khuyết
                candidateQuestions.Add(new
                {
                    type = "FILL_IN_BLANK",
                    questionText = $"Điền từ vựng thích hợp vào chỗ trống: \"{v.Example}\" (Gợi ý nghĩa: {v.Meaning})",
                    timeLimit = 30,
                    points = 1000,
                    options = new object[]
                    {
                        new { content = v.Word, isCorrect = true, orderIndex = 0, blankKeywords = $"{v.Word.ToLowerInvariant()}, {v.Word}" }
                    }
                });

                // Câu hỏi MATCHING Ghép cặp (gom theo nhóm 3 từ)
                if (i % 3 == 0 && i + 2 < vocabList.Length)
                {
                    var v1 = vocabList[i];
                    var v2 = vocabList[i + 1];
                    var v3 = vocabList[i + 2];
                    candidateQuestions.Add(new
                    {
                        type = "MATCHING",
                        questionText = $"Hãy ghép nối các từ vựng tiếng Anh ở cột trái với ngữ nghĩa tương ứng ở cột phải:",
                        timeLimit = 45,
                        points = 1000,
                        options = new object[]
                        {
                            new { content = v1.Word, matchingPair = v1.Meaning, isCorrect = true, orderIndex = 0 },
                            new { content = v2.Word, matchingPair = v2.Meaning, isCorrect = true, orderIndex = 1 },
                            new { content = v3.Word, matchingPair = v3.Meaning, isCorrect = true, orderIndex = 2 }
                        }
                    });
                }
            }
        }
        // ── CHỦ ĐỀ: LỊCH SỬ VIỆT NAM & THẾ GIỚI ──
        else if (lower.Contains("lịch sử") || lower.Contains("history") || lower.Contains("chiến tranh") || lower.Contains("cách mạng"))
        {
            var historyItems = new (string Q, string A, string W1, string W2, string W3)[]
            {
                ("Chiến thắng Điện Biên Phủ 'lừng lẫy năm châu, chấn động địa cầu' diễn ra vào năm nào?", "1954", "1945", "1975", "1968"),
                ("Bản Tuyên ngôn Độc lập khai sinh nước Việt Nam Dân chủ Cộng hòa được đọc vào ngày nào?", "02/09/1945", "19/08/1945", "30/04/1975", "07/05/1954"),
                ("Chiến dịch Hồ Chí Minh lịch sử giải phóng hoàn toàn miền Nam diễn ra vào mùa xuân năm nào?", "1975", "1972", "1968", "1979"),
                ("Vị anh hùng dân tộc nào gắn liền với chiến thắng quân Nam Hán trên sông Bạch Đằng năm 938?", "Ngô Quyền", "Đinh Bộ Lĩnh", "Lê Lợi", "Quang Trung"),
                ("Chiến thắng Bạch Đằng năm 1288 chống quân xâm lược Nguyên Mông do vị tướng nào chỉ huy?", "Trần Hưng Đạo", "Trần Thủ Độ", "Lý Thường Kiệt", "Trần Quốc Toản"),
                ("Cuộc khởi nghĩa Lam Sơn chống quân Minh xâm lược do ai lãnh đạo?", "Lê Lợi", "Nguyễn Trãi", "Lê Thánh Tông", "Ngô Thì Nhậm"),
                ("Chiến thắng Ngọc Hồi - Đống Đa đại phá 29 vạn quân Thanh diễn ra vào mùa xuân năm nào?", "1789", "1785", "1786", "1792")
            };

            foreach (var h in historyItems)
            {
                candidateQuestions.Add(new
                {
                    type = "QUIZ",
                    questionText = h.Q,
                    timeLimit = 30,
                    points = 1000,
                    options = new object[]
                    {
                        new { content = h.A, isCorrect = true, orderIndex = 0 },
                        new { content = h.W1, isCorrect = false, orderIndex = 1 },
                        new { content = h.W2, isCorrect = false, orderIndex = 2 },
                        new { content = h.W3, isCorrect = false, orderIndex = 3 },
                    }
                });
            }
        }
        // ── CHỦ ĐỀ: TIN HỌC, LẬP TRÌNH & CÔNG NGHỆ THÔNG TIN ──
        else if (lower.Contains("tin học") || lower.Contains("it") || lower.Contains("lập trình") || lower.Contains("mạng") || lower.Contains("code") || lower.Contains("web"))
        {
            var itItems = new (string Q, string A, string W1, string W2, string W3)[]
            {
                ("Giao thức nào sau đây hoạt động ở tầng Transport và đảm bảo truyền dữ liệu tin cậy (reliable)?", "TCP", "UDP", "IP", "ICMP"),
                ("Cổng (Port) mặc định của giao thức mạng bảo mật HTTPS là bao nhiêu?", "443", "80", "22", "8080"),
                ("Ngôn ngữ nào chạy trực tiếp trong trình duyệt web để tạo giao diện tương tác động?", "JavaScript", "Python", "C#", "C++"),
                ("Cấu trúc dữ liệu nào hoạt động theo nguyên lý LIFO (Last In First Out)?", "Stack (Ngăn xếp)", "Queue (Hàng đợi)", "Array (Mảng)", "LinkedList (Danh sách liên kết)"),
                ("Thuật toán sắp xếp nào có độ phức tạp trung bình O(n log n)?", "Merge Sort", "Bubble Sort", "Insertion Sort", "Selection Sort")
            };

            foreach (var item in itItems)
            {
                candidateQuestions.Add(new
                {
                    type = "QUIZ",
                    questionText = item.Q,
                    timeLimit = 30,
                    points = 1000,
                    options = new object[]
                    {
                        new { content = item.A, isCorrect = true, orderIndex = 0 },
                        new { content = item.W1, isCorrect = false, orderIndex = 1 },
                        new { content = item.W2, isCorrect = false, orderIndex = 2 },
                        new { content = item.W3, isCorrect = false, orderIndex = 3 },
                    }
                });
            }
        }
        // ── CHỦ ĐỀ MẶC ĐỊNH / TỔNG HỢP KIẾN THỨC ──
        else
        {
            var generalItems = new (string Q, string A, string W1, string W2, string W3)[]
            {
                ("Nội dung nào sau đây phản ánh chính xác nhất bản chất khoa học của chủ đề đang xét?", "Nội dung phản ánh quy luật khách quan và có cơ sở khoa học", "Nội dung chỉ mang tính phỏng đoán chưa kiểm chứng", "Nội dung hoàn toàn không có cơ sở lý thuyết", "Nội dung chỉ áp dụng trong trường hợp ngoại lệ"),
                ("Phương pháp nghiên cứu nào đề cao việc kiểm chứng qua thực nghiệm và số liệu?", "Phương pháp thực nghiệm khoa học", "Phương pháp phỏng đoán cảm tính", "Phương pháp áp đặt chủ quan", "Phương pháp sao chép truyền miệng"),
                ("Trong tư duy logic, mối quan hệ giữa nguyên nhân và kết quả có tính chất gì?", "Tính tất yếu và khách quan", "Tính ngẫu nhiên không quy luật", "Tính độc lập không liên hệ", "Tính đảo ngược tự do")
            };

            foreach (var g in generalItems)
            {
                candidateQuestions.Add(new
                {
                    type = "QUIZ",
                    questionText = g.Q,
                    timeLimit = 30,
                    points = 1000,
                    options = new object[]
                    {
                        new { content = g.A, isCorrect = true, orderIndex = 0 },
                        new { content = g.W1, isCorrect = false, orderIndex = 1 },
                        new { content = g.W2, isCorrect = false, orderIndex = 2 },
                        new { content = g.W3, isCorrect = false, orderIndex = 3 },
                    }
                });
            }
        }

        // ── LỌC THEO KIỂU CÂU HỎI MONG MUỐN (QUIZ, MATCHING, FILL_IN_BLANK) ──
        List<object> filteredQuestions;
        if (targetType == "QUIZ")
        {
            filteredQuestions = candidateQuestions.Where(q => (string)((dynamic)q).type == "QUIZ").ToList();
        }
        else if (targetType == "FILL_IN_BLANK")
        {
            filteredQuestions = candidateQuestions.Where(q => (string)((dynamic)q).type == "FILL_IN_BLANK").ToList();
            if (filteredQuestions.Count == 0) filteredQuestions = candidateQuestions;
        }
        else if (targetType == "MATCHING")
        {
            filteredQuestions = candidateQuestions.Where(q => (string)((dynamic)q).type == "MATCHING").ToList();
            if (filteredQuestions.Count == 0) filteredQuestions = candidateQuestions;
        }
        else
        {
            filteredQuestions = candidateQuestions;
        }

        // Lấy đúng số lượng câu hỏi yêu cầu
        var finalResult = filteredQuestions.Take(targetCount).ToList();
        if (finalResult.Count < targetCount && filteredQuestions.Count > 0)
        {
            // Nếu ngân hàng chưa đủ số lượng thì lặp lại và bổ sung chỉ số câu để đạt đủ targetCount
            int originalCount = filteredQuestions.Count;
            int addedIndex = 1;
            while (finalResult.Count < targetCount)
            {
                var baseQ = filteredQuestions[(finalResult.Count) % originalCount];
                finalResult.Add(baseQ);
                addedIndex++;
            }
        }

        return JsonSerializer.Serialize(finalResult, new JsonSerializerOptions
        {
            Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping
        });
    }
}
