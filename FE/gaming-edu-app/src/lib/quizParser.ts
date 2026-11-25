/**
 * Bộ công cụ Parser thông minh nhận diện và bóc tách tài liệu câu hỏi:
 * - Hỗ trợ giải nén và đọc trực tiếp file Word (.docx), Text (.txt), CSV/TSV ngay trên trình duyệt
 * - Trắc nghiệm (QUIZ - 4 phương án, hỗ trợ cả phương án trên cùng 1 dòng hoặc nhiều dòng)
 * - Ghép cặp (MATCHING - vế trái nối vế phải)
 * - Điền khuyết (FILL_IN_BLANK - câu chứa [...] hoặc từ khóa điền)
 * - Bảng tính Excel / CSV / TSV (Copy paste từ Excel hoặc tải file)
 */

export interface ParsedOption {
  content: string;
  isCorrect: boolean;
  matchingPair?: string;
  blankKeywords?: string;
}

export interface ParsedSlide {
  type: "QUIZ" | "FILL_IN_BLANK" | "MATCHING";
  questionText: string;
  timeLimit: number;
  points: number;
  options: ParsedOption[];
}

/**
 * Giải nén và trích xuất văn bản chuẩn UTF-8 từ file .docx, .txt, .csv ngay trên trình duyệt.
 * Xử lý triệt để lỗi hỏng chữ (PK ! _rels/.rels) khi đọc file Word (.docx là gói nén ZIP chứa word/document.xml).
 */
export async function extractTextFromFileClient(file: File): Promise<string> {
  const fileName = file.name.toLowerCase();
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  // Kiểm tra chữ ký file .doc cũ (Word 97-2003 OLE2 Compound Document: D0 CF 11 E0)
  if (
    bytes.length >= 4 &&
    bytes[0] === 0xd0 &&
    bytes[1] === 0xcf &&
    bytes[2] === 0x11 &&
    bytes[3] === 0xe0
  ) {
    throw new Error(
      "File của bạn đang ở định dạng Word 97-2003 (.doc cũ). Vui lòng mở bằng Word và lưu lại dưới dạng .docx (Word Document) hoặc copy-paste nội dung vào ô văn bản!"
    );
  }

  // Kiểm tra chữ ký ZIP (PK\x03\x04) -> File .docx hoặc .xlsx
  const isZip =
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04;

  if (fileName.endsWith(".docx") || isZip) {
    if (fileName.endsWith(".xlsx")) {
      return await extractTextFromXlsxBytes(bytes);
    }
    return await extractTextFromDocxBytes(bytes);
  }

  // Mặc định file văn bản thuần (.txt, .csv, .tsv)
  const decoder = new TextDecoder("utf-8", { fatal: false });
  return decoder.decode(bytes);
}

/**
 * Tìm và giải nén một file entry bên trong gói ZIP (dùng Central Directory để luôn lấy đúng compressedSize)
 */
async function extractZipEntryText(bytes: Uint8Array, targetEntryPath: string): Promise<string | null> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // 1. Tìm End of Central Directory (EOCD - signature 0x06054b50) từ cuối file ngược lên
  let eocdOffset = -1;
  const minEocdOffset = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minEocdOffset; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }

  let compressionMethod = -1;
  let compressedSize = 0;
  let localHeaderOffset = -1;

  if (eocdOffset !== -1) {
    const cdSize = view.getUint32(eocdOffset + 12, true);
    const cdOffset = view.getUint32(eocdOffset + 16, true);
    let ptr = cdOffset;
    const cdEnd = Math.min(bytes.length, cdOffset + cdSize);

    while (ptr + 46 <= cdEnd) {
      if (view.getUint32(ptr, true) !== 0x02014b50) break;
      const method = view.getUint16(ptr + 10, true);
      const compSize = view.getUint32(ptr + 20, true);
      const nameLen = view.getUint16(ptr + 28, true);
      const extraLen = view.getUint16(ptr + 30, true);
      const commentLen = view.getUint16(ptr + 32, true);
      const lOffset = view.getUint32(ptr + 42, true);

      const entryName = new TextDecoder("utf-8").decode(
        bytes.subarray(ptr + 46, ptr + 46 + nameLen)
      );

      if (entryName.toLowerCase() === targetEntryPath.toLowerCase()) {
        compressionMethod = method;
        compressedSize = compSize;
        localHeaderOffset = lOffset;
        break;
      }

      ptr += 46 + nameLen + extraLen + commentLen;
    }
  }

  // Fallback: Quét trực tiếp Local File Header nếu không tìm thấy qua EOCD
  if (localHeaderOffset === -1) {
    let ptr = 0;
    while (ptr + 30 <= bytes.length) {
      if (view.getUint32(ptr, true) !== 0x04034b50) break;
      const method = view.getUint16(ptr + 8, true);
      const compSize = view.getUint32(ptr + 18, true);
      const nameLen = view.getUint16(ptr + 26, true);
      const extraLen = view.getUint16(ptr + 28, true);
      const entryName = new TextDecoder("utf-8").decode(
        bytes.subarray(ptr + 30, ptr + 30 + nameLen)
      );
      if (entryName.toLowerCase() === targetEntryPath.toLowerCase()) {
        compressionMethod = method;
        compressedSize = compSize;
        localHeaderOffset = ptr;
        break;
      }
      if (compSize === 0) break;
      ptr += 30 + nameLen + extraLen + compSize;
    }
  }

  if (localHeaderOffset === -1 || localHeaderOffset + 30 > bytes.length) {
    return null;
  }

  const localNameLen = view.getUint16(localHeaderOffset + 26, true);
  const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
  const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
  const compressedSlice = bytes.subarray(dataStart, dataStart + compressedSize);

  if (compressionMethod === 0) {
    return new TextDecoder("utf-8").decode(compressedSlice);
  }

  if (compressionMethod === 8) {
    const ds = new DecompressionStream("deflate-raw");
    const writer = ds.writable.getWriter();
    writer.write(compressedSlice.slice());
    writer.close();
    return await new Response(ds.readable).text();
  }

  return null;
}

/**
 * Kiểm tra xem một Run (<w:r>) trong Word có được đánh dấu đáp án đúng (Tô sáng highlight, chữ màu đỏ/xanh lá, hoặc gạch chân chữ cái A/B/C/D) hay không
 */
function isRunMarkedAsAnswer(runEl: Element, textContent: string): boolean {
  const rPr = Array.from(runEl.children).find((c) => c.localName === "rPr");
  if (!rPr) return false;

  for (const prop of Array.from(rPr.children)) {
    const name = prop.localName;
    const val = (prop.getAttribute("w:val") || prop.getAttribute("val") || "").toLowerCase();

    // 1. Highlight (tô nền vàng/xanh...)
    if (name === "highlight" && val && val !== "none") {
      return true;
    }

    // 2. Chữ tô màu đỏ hoặc xanh lá (thường dùng đánh dấu đáp án trong đề thi Word)
    if (name === "color" && val && val !== "auto" && val !== "000000") {
      // Kiểm tra kênh Red cao (FF0000, C00000, EE0000, E3242B...) hoặc Green cao (00B050, 008000)
      if (/^[c-f][0-9a-f][0-3][0-9a-f][0-3][0-9a-f]$/i.test(val) || /^00[8-f][0-9a-f][0-5][0-9a-f]$/i.test(val)) {
        return true;
      }
    }

    // 3. Gạch chân ngay tại ký tự đầu phương án (A., B., C., D.)
    if (name === "u" && val !== "none") {
      if (/^\s*[A-D][\.\)]?\s*$/i.test(textContent) || /^\s*[A-D][\.\)]\s+\S+/i.test(textContent)) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Giải nén word/document.xml từ file .docx và tái tạo văn bản chuẩn có giữ nguyên xuống dòng, tab và đánh dấu đáp án
 */
async function extractTextFromDocxBytes(bytes: Uint8Array): Promise<string> {
  const xmlText = await extractZipEntryText(bytes, "word/document.xml");
  if (!xmlText) {
    throw new Error("Không tìm thấy nội dung văn bản (word/document.xml) trong file Word này.");
  }

  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlText, "application/xml");

  const extractParagraphText = (pEl: Element, autoNumberIndex?: number): string => {
    let line = "";
    const runs = pEl.getElementsByTagName("*");

    // Duyệt các node con trực tiếp hoặc bên trong hyperlink/ins của đoạn văn
    const processNode = (node: Element) => {
      const local = node.localName;
      if (local === "r") {
        let runText = "";
        for (const child of Array.from(node.children)) {
          if (child.localName === "t") {
            runText += child.textContent || "";
          } else if (child.localName === "tab") {
            runText += "\t";
          } else if (child.localName === "br" || child.localName === "cr") {
            runText += "\n";
          }
        }
        if (runText && isRunMarkedAsAnswer(node, runText)) {
          // Nếu run bắt đầu bằng A. B. C. D. thì thêm dấu * phía trước để đánh dấu đáp án đúng
          if (/^\s*([A-D])\s*([\.\)])/i.test(runText)) {
            runText = runText.replace(/^\s*([A-D])\s*([\.\)])/i, "*$1$2");
          } else if (/^\s*([A-D])\s*$/i.test(runText)) {
            runText = "*" + runText.trim();
          }
        }
        line += runText;
      } else if (local === "hyperlink" || local === "ins" || local === "smartTag" || local === "sdtContent") {
        for (const child of Array.from(node.children)) {
          processNode(child);
        }
      }
    };

    for (const child of Array.from(pEl.children)) {
      processNode(child);
    }

    // Khắc phục trường hợp "*A" và ". Nội dung" nằm ở 2 run liên tiếp
    line = line.replace(/\*([A-D])\s+([\.\)])/g, "*$1$2");

    // Kiểm tra nếu đoạn văn có dùng danh sách tự động (<w:numPr>) của Word
    const hasNumPr = Array.from(runs).some((el) => el.localName === "numPr");
    const trimmed = line.trim();
    if (
      hasNumPr &&
      trimmed &&
      autoNumberIndex !== undefined &&
      !/^(?:Câu|Bài|Question|Part|\*?[A-D][\.\)]|\d+[\.\)\/])/i.test(trimmed)
    ) {
      return `Câu ${autoNumberIndex}: ${trimmed}`;
    }

    return line;
  };

  const lines: string[] = [];
  let autoQuestionCounter = 1;

  const body = Array.from(xmlDoc.getElementsByTagName("*")).find((el) => el.localName === "body");
  const rootNodes = body ? Array.from(body.children) : Array.from(xmlDoc.getElementsByTagName("*")).filter((el) => el.localName === "p");

  for (const node of rootNodes) {
    if (node.localName === "p") {
      const hasNumPr = Array.from(node.getElementsByTagName("*")).some((el) => el.localName === "numPr");
      const text = extractParagraphText(node, hasNumPr ? autoQuestionCounter : undefined).trim();
      if (text) {
        if (hasNumPr && /^Câu\s+\d+:/i.test(text)) {
          autoQuestionCounter++;
        }
        lines.push(text);
      }
    } else if (node.localName === "tbl") {
      // Đọc bảng trong Word (Bảng phương án A B C D, bảng ghép cặp hoặc bảng đáp án cuối đề)
      const rows = Array.from(node.getElementsByTagName("*")).filter((el) => el.localName === "tr");
      for (const row of rows) {
        const cells = Array.from(row.children).filter((el) => el.localName === "tc");
        const cellTexts = cells
          .map((tc) => {
            const pList = Array.from(tc.getElementsByTagName("*")).filter((el) => el.localName === "p");
            return pList
              .map((p) => extractParagraphText(p).trim())
              .filter(Boolean)
              .join(" ");
          })
          .filter(Boolean);

        if (cellTexts.length === 0) continue;

        // Nếu các ô trong bảng là các phương án A. B. C. D. thì tách mỗi ô thành 1 dòng
        if (cellTexts.some((ct) => /^\*?[A-D][\.\)]\s*/i.test(ct))) {
          lines.push(...cellTexts);
        } else if (cellTexts.length === 2) {
          lines.push(`${cellTexts[0]} - ${cellTexts[1]}`);
        } else {
          lines.push(cellTexts.join("\t"));
        }
      }
    }
  }

  return lines.join("\n");
}

/**
 * Giải nén cơ bản file Excel (.xlsx) thành dạng TSV nếu người dùng chọn file .xlsx
 */
async function extractTextFromXlsxBytes(bytes: Uint8Array): Promise<string> {
  const sharedStringsXml = await extractZipEntryText(bytes, "xl/sharedStrings.xml");
  const sheetXml = await extractZipEntryText(bytes, "xl/worksheets/sheet1.xml");
  if (!sheetXml) {
    throw new Error("Không thể đọc sheet1 từ file Excel .xlsx này. Vui lòng lưu dạng .csv hoặc copy-paste trực tiếp từ Excel!");
  }

  const parser = new DOMParser();
  const sharedStrings: string[] = [];
  if (sharedStringsXml) {
    const ssDoc = parser.parseFromString(sharedStringsXml, "application/xml");
    const siNodes = Array.from(ssDoc.getElementsByTagName("*")).filter((el) => el.localName === "si");
    for (const si of siNodes) {
      const tNodes = Array.from(si.getElementsByTagName("*")).filter((el) => el.localName === "t");
      sharedStrings.push(tNodes.map((t) => t.textContent || "").join(""));
    }
  }

  const sheetDoc = parser.parseFromString(sheetXml, "application/xml");
  const rowNodes = Array.from(sheetDoc.getElementsByTagName("*")).filter((el) => el.localName === "row");
  const outRows: string[] = [];

  for (const row of rowNodes) {
    const cells = Array.from(row.children).filter((el) => el.localName === "c");
    const vals: string[] = [];
    for (const cell of cells) {
      const type = cell.getAttribute("t");
      const vNode = Array.from(cell.children).find((el) => el.localName === "v");
      const isNode = Array.from(cell.children).find((el) => el.localName === "is");
      let val = vNode?.textContent || "";
      if (type === "s" && val !== "") {
        const idx = parseInt(val, 10);
        val = sharedStrings[idx] ?? val;
      } else if (type === "inlineStr" && isNode) {
        val = isNode.textContent || "";
      }
      vals.push(val.replace(/\r?\n/g, " ").trim());
    }
    if (vals.some(Boolean)) {
      outRows.push(vals.join("\t"));
    }
  }

  return outRows.join("\n");
}

/**
 * Tiền xử lý văn bản đề thi Word:
 * 1. Tách các phương án A. B. C. D. nằm trên cùng 1 hàng ngang (cách nhau bởi Tab hoặc khoảng trắng) thành từng dòng riêng
 * 2. Bóc tách bảng/danh sách Đáp án ở cuối đề (ví dụ: 1.A 2.B 3.C hoặc 1-A, 2-B...) nếu có
 */
function preprocessExamText(rawText: string): { normalizedText: string; answerKeyMap: Record<number, string> } {
  const answerKeyMap: Record<number, string> = {};

  // 1. Thu thập các cặp đáp án dạng "1. A", "1-A", "1: A", "Câu 1: A" ở phần ĐÁP ÁN cuối đề
  const answerSectionMatch = rawText.match(/(?:^|\n)\s*(?:ĐÁP\s*ÁN|BẢNG\s*ĐÁP\s*ÁN|ANSWER\s*KEY|KEYS?)\b[\s\S]*$/i);
  if (answerSectionMatch) {
    const ansSection = answerSectionMatch[0];
    const pairRegex = /(?:Câu\s*|Question\s*|\b)(\d{1,3})\s*[\.\-\:\)]\s*([A-D])\b/gi;
    let m: RegExpExecArray | null;
    while ((m = pairRegex.exec(ansSection)) !== null) {
      const qNum = parseInt(m[1], 10);
      const key = m[2].toUpperCase();
      if (qNum > 0) answerKeyMap[qNum] = key;
    }
  }

  // Xóa phần BẢNG ĐÁP ÁN rời ở cuối đề để không bị nhận nhầm vào câu hỏi cuối
  let cleanedText = rawText;
  if (answerSectionMatch && Object.keys(answerKeyMap).length >= 2) {
    cleanedText = rawText.slice(0, answerSectionMatch.index).trim();
  }

  // 2. Tách các phương án A. B. C. D. nằm trên cùng 1 dòng thành các dòng riêng biệt
  const rawLines = cleanedText.split(/\r?\n/);
  const expandedLines: string[] = [];

  for (const rawLine of rawLines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Bỏ qua các dòng tiêu đề đề thi / hướng dẫn làm bài phổ biến trong đề Word Tiếng Anh & Tiếng Việt
    if (
      /^(?:Mark the letter A,\s*B,\s*C|Read the following|Choose the word|Choose the best|ĐỀ\s+KIỂM\s+TRA|TRƯỜNG\s+TH|HỌ\s+VÀ\s+TÊN|THỜI\s+GIAN\s+LÀM\s+BÀI|(?:PHẦN|PART|SECTION)\s+[I|V|X|\d]+[\.\:\s])/i.test(
        line
      ) &&
      !/^(?:Câu|Bài|Question)\s*\d+/i.test(line)
    ) {
      continue;
    }

    // Nếu trên 1 dòng có từ 2 phương án trở lên (VD: "A. go   B. goes   C. going   D. went")
    const inlineOptionCleaned = line.replace(
      /(?:\t+|\s{2,}|\s+)(?=\*?[A-D][\.\)]\s*\S)/g,
      "\n"
    );

    for (const subLine of inlineOptionCleaned.split("\n")) {
      const s = subLine.trim();
      if (s) expandedLines.push(s);
    }
  }

  // 3. Nếu tài liệu có các khối câu hỏi không đánh số "Câu X:" nhưng có đủ bộ A, B, C, D -> Tự động chèn mốc tách khối
  const finalLines: string[] = [];
  let seenOptionD = false;

  for (let i = 0; i < expandedLines.length; i++) {
    const line = expandedLines[i];
    const isOptionLine = /^\*?\s*[A-D][\.\)]\s*.+$/i.test(line);
    const isOptionD = /^\*?\s*D[\.\)]\s*.+$/i.test(line);
    const isAnswerLine = /^(?:Đáp\s*án|ĐA|Key|Answer)\s*[:\.\-]/i.test(line);
    const hasExplicitQuestionPrefix = /^(?:Câu\s*\d+|Bài\s*\d+|Question\s*\d+|Q\d+|\d+[\.\/\)])\s*[:\.\-]?\s*\S/i.test(line);

    if (seenOptionD && !isOptionLine && !isAnswerLine) {
      if (!hasExplicitQuestionPrefix) {
        finalLines.push(`Câu ${finalLines.length + 1}: ${line}`);
      } else {
        finalLines.push(line);
      }
      seenOptionD = false;
      continue;
    }

    if (isOptionD) {
      seenOptionD = true;
    }
    finalLines.push(line);
  }

  return {
    normalizedText: finalLines.join("\n"),
    answerKeyMap,
  };
}

/**
 * 1. Parser nhận diện văn bản tự do (Word .docx / PDF / Text copy)
 */
export function parseRawTextToQuestions(text: string): ParsedSlide[] {
  if (!text || !text.trim()) return [];

  const { normalizedText, answerKeyMap } = preprocessExamText(text);
  const results: ParsedSlide[] = [];

  // Tách văn bản thành từng khối câu hỏi dựa trên "Câu X:", "Bài X:", "Question X:", "1."...
  let rawBlocks = normalizedText.split(
    /(?=(?:^|\n)\s*(?:Câu\s*\d+|Bài\s*\d+|Question\s*\d+|Q\d+|\d+[\.\/\)])\s*[:\.\-]?\s+)/i
  );

  // Nếu đề không đánh số Câu 1, Câu 2 ở câu đầu tiên thì vẫn giữ nguyên khối
  rawBlocks = rawBlocks.map((b) => b.trim()).filter((b) => b.length >= 5);

  let questionOrder = 0;

  for (const block of rawBlocks) {
    const lines = block
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;

    const firstLine = lines[0];

    // Lấy số thứ tự câu hỏi nếu có (để tra bảng đáp án cuối đề)
    const qNumMatch = firstLine.match(/^(?:Câu|Bài|Question|Q)?\s*(\d{1,3})\s*[:\.\-\)\/]/i);
    questionOrder++;
    const currentQNum = qNumMatch ? parseInt(qNumMatch[1], 10) : questionOrder;

    // Kiểm tra định dạng câu hỏi
    const hasStandardQuizOptions =
      lines.filter((l) => /^\*?\s*[A-D][\.\)]\s*.+$/i.test(l)).length >= 2;

    const isMatchingBlock =
      !hasStandardQuizOptions &&
      (/ghép\s*(nối|cặp)|matching|nối\s*cột/i.test(block) ||
        lines.filter((l) => /^[^A-D\.\)][^:]+(?:\s*[-–—]\s*|\s*->\s*).+$/u.test(l)).length >= 2);

    const isFillBlankBlock =
      !hasStandardQuizOptions &&
      (/điền\s*(vào|từ|chỗ|khuyết)|fill/i.test(block) || /\[\.\.\.\]/.test(block));

    if (isMatchingBlock && !isFillBlankBlock) {
      // ── BÓC TÁCH CÂU HỎI GHÉP CẶP (MATCHING) ──
      const questionTitle =
        firstLine.replace(/^(?:Câu\s*\d+|Bài\s*\d+|Question\s*\d+|Q\d+|\d+[\.\/\)])\s*[:\.\-]?\s*/i, "").trim() ||
        "Hãy ghép nối các cặp tương ứng sau:";
      const options: ParsedOption[] = [];

      for (let i = 1; i < lines.length; i++) {
        const line = lines[i];
        const match = line.match(/^(.+?)\s*(?:[-–—]|->|:)\s*(.+)$/);
        if (match) {
          const left = match[1].replace(/^[A-Za-z\d][\.\)]\s*/, "").trim();
          const right = match[2].trim();
          if (left && right) {
            options.push({
              content: left,
              matchingPair: right,
              isCorrect: true,
            });
          }
        }
      }

      if (options.length >= 2) {
        results.push({
          type: "MATCHING",
          questionText: questionTitle,
          timeLimit: 45,
          points: 1000,
          options,
        });
        continue;
      }
    }

    if (isFillBlankBlock) {
      // ── BÓC TÁCH CÂU HỎI ĐIỀN KHUYẾT (FILL_IN_BLANK) ──
      let questionTitle = lines[0]
        .replace(/^(?:Câu\s*\d+|Bài\s*\d+|Question\s*\d+|Q\d+|\d+[\.\/\)])\s*[:\.\-]?\s*/i, "")
        .trim();
      let answerKeyword = "";

      for (let i = 1; i < lines.length; i++) {
        const line = lines[i];
        const ansMatch = line.match(/^(?:Đáp\s*án|Từ\s*khóa|Key|Answer)\s*[:\.\-]\s*(.+)$/i);
        if (ansMatch) {
          answerKeyword = ansMatch[1].trim();
        } else if (!questionTitle.includes("[...]") && !questionTitle.includes("...")) {
          questionTitle += " " + line;
        }
      }

      if (questionTitle.includes("...")) {
        questionTitle = questionTitle.replace(/\.{3,}/g, "[...]");
      } else if (questionTitle.includes("___")) {
        questionTitle = questionTitle.replace(/_{3,}/g, "[...]");
      } else if (!questionTitle.includes("[...]")) {
        questionTitle += " [...]";
      }

      if (!answerKeyword) {
        answerKeyword = "Đáp án chuẩn";
      }

      results.push({
        type: "FILL_IN_BLANK",
        questionText: questionTitle,
        timeLimit: 30,
        points: 1000,
        options: [
          {
            content: answerKeyword,
            isCorrect: true,
            blankKeywords: answerKeyword.toLowerCase(),
          },
        ],
      });
      continue;
    }

    // ── MẶC ĐỊNH: BÓC TÁCH CÂU HỎI TRẮC NGHIỆM (QUIZ) ──
    let questionTitle = firstLine
      .replace(/^(?:Câu\s*\d+|Bài\s*\d+|Question\s*\d+|Q\d+|\d+[\.\/\)])\s*[:\.\-]?\s*/i, "")
      .trim();
    const options: ParsedOption[] = [];
    let correctKey = answerKeyMap[currentQNum] || "";

    // Tìm dòng "Đáp án: A" ở cuối khối câu hỏi nếu có
    for (const line of lines) {
      const ansMatch = line.match(/^(?:Đáp\s*án|ĐA|Key|Answer)\s*[:\.\-]?\s*([A-D])\b/i);
      if (ansMatch) {
        correctKey = ansMatch[1].toUpperCase();
      }
    }

    // Thu thập các phương án A, B, C, D
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      if (/^(?:Đáp\s*án|ĐA|Key|Answer)\s*[:\.\-]/i.test(line)) continue;

      // Phương án dạng: A. Nội dung, A) Nội dung, A.Nội dung hoặc *A. Nội dung
      const optMatch = line.match(/^(\*)?\s*([A-D])[\.\)]\s*(.+)$/i);
      if (optMatch) {
        const isStar = !!optMatch[1];
        const key = optMatch[2].toUpperCase();
        const content = optMatch[3].trim();
        const isCorrect = isStar || (correctKey ? key === correctKey : false);

        options.push({
          content,
          isCorrect,
        });
      } else if (options.length === 0) {
        // Nếu chưa bắt đầu vào option thì đây là nội dung nối tiếp của tiêu đề câu hỏi
        questionTitle += " " + line;
      }
    }

    if (options.length >= 2) {
      const hasCorrect = options.some((o) => o.isCorrect);
      if (!hasCorrect && correctKey) {
        const charIdx = correctKey.charCodeAt(0) - 65; // A=0, B=1, ...
        if (options[charIdx]) options[charIdx].isCorrect = true;
      } else if (!hasCorrect) {
        options[0].isCorrect = true;
      }

      results.push({
        type: "QUIZ",
        questionText: questionTitle || `Câu hỏi ${results.length + 1}`,
        timeLimit: 30,
        points: 1000,
        options,
      });
    }
  }

  return results;
}

/**
 * 2. Parser bảng tính Excel / CSV / TSV (hỗ trợ copy-paste từ Excel hoặc tải file .csv, .xlsx)
 */
export function parseSpreadsheetToQuestions(content: string): ParsedSlide[] {
  if (!content || !content.trim()) return [];

  // Tự động nhận diện phân cách bằng dấu Tab (\t) nếu copy từ Excel, hoặc dấu phẩy (,) nếu là CSV
  const delimiter = content.includes("\t") ? "\t" : ",";
  const lines = content.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  if (lines.length === 0) return [];

  const results: ParsedSlide[] = [];

  // Kiểm tra nếu dòng 1 là tiêu đề cột thì bỏ qua
  let startIndex = 0;
  if (/loại|type|câu hỏi|question|dạng/i.test(lines[0])) {
    startIndex = 1;
  }

  for (let i = startIndex; i < lines.length; i++) {
    const line = lines[i];
    // Phân tách các cột, xử lý dấu ngoặc kép nếu có
    const cols = parseCsvLine(line, delimiter);
    if (cols.length < 3) continue;

    const rawType = cols[0].toUpperCase().trim();
    const questionText = cols[1].trim();
    if (!questionText) continue;

    if (rawType.includes("MATCH") || rawType.includes("GHÉP")) {
      // Dạng Ghép cặp: Cột 2 là cặp 1 (A-B), Cột 3 là cặp 2 (C-D), Cột 4 là cặp 3, Cột 5 là cặp 4
      const options: ParsedOption[] = [];
      for (let c = 2; c < Math.min(cols.length, 6); c++) {
        const pairStr = cols[c]?.trim();
        if (!pairStr) continue;
        const parts = pairStr.split(/[-–—:]/);
        if (parts.length >= 2) {
          options.push({
            content: parts[0].trim(),
            matchingPair: parts[1].trim(),
            isCorrect: true,
          });
        }
      }
      if (options.length >= 2) {
        results.push({
          type: "MATCHING",
          questionText,
          timeLimit: 45,
          points: 1000,
          options,
        });
      }
    } else if (rawType.includes("BLANK") || rawType.includes("ĐIỀN") || rawType.includes("KHUYẾT")) {
      // Dạng Điền khuyết: Cột 2 là đáp án chuẩn, Cột 3 là các từ khóa biến thể (phân cách bởi phẩy)
      const keyword = cols[2]?.trim() || "Đáp án";
      const altKeywords = cols[3]?.trim() || keyword;

      results.push({
        type: "FILL_IN_BLANK",
        questionText: questionText.includes("[...]") ? questionText : `${questionText} [...]`,
        timeLimit: 30,
        points: 1000,
        options: [
          {
            content: keyword,
            isCorrect: true,
            blankKeywords: altKeywords,
          },
        ],
      });
    } else {
      // Mặc định Trắc nghiệm:
      // Cột 2: Đáp án Đúng (Phương án 1)
      // Cột 3: Phương án Sai 1
      // Cột 4: Phương án Sai 2
      // Cột 5: Phương án Sai 3
      const options: ParsedOption[] = [];
      if (cols[2]?.trim()) options.push({ content: cols[2].trim(), isCorrect: true });
      if (cols[3]?.trim()) options.push({ content: cols[3].trim(), isCorrect: false });
      if (cols[4]?.trim()) options.push({ content: cols[4].trim(), isCorrect: false });
      if (cols[5]?.trim()) options.push({ content: cols[5].trim(), isCorrect: false });

      if (options.length >= 2) {
        results.push({
          type: "QUIZ",
          questionText,
          timeLimit: 30,
          points: 1000,
          options,
        });
      }
    }
  }

  return results;
}

function parseCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && i + 1 < line.length && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === delimiter && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

/**
 * 3. Tạo và tải file mẫu Excel (.csv) hỗ trợ cả 3 dạng câu hỏi có UTF-8 BOM
 */
export function downloadSampleCsvTemplate() {
  const header = "Loại Câu Hỏi,Nội Dung Câu Hỏi,Đáp Án Đúng / Cặp 1,Phương Án Sai 1 / Cặp 2,Phương Án Sai 2 / Cặp 3,Phương Án Sai 3 / Cặp 4,Thời Gian (Giây)\n";
  const rows = [
    'QUIZ,"Thủ đô của nước Cộng hòa Xã hội Chủ nghĩa Việt Nam là gì?","Hà Nội","TP. Hồ Chí Minh","Đà Nẵng","Cần Thơ",30',
    'QUIZ,"Đơn vị cơ bản cấu tạo nên mọi sự sống là gì?","Tế bào","Phân tử","Nguyên tử","Mô tế bào",30',
    'FILL_IN_BLANK,"Giao thức truyền tải siêu văn bản an toàn trên Internet có tên viết tắt là [...]","HTTPS","https, http secure",,,30',
    'MATCHING,"Hãy ghép nối các thủ đô với quốc gia tương ứng:","Hà Nội - Việt Nam","Tokyo - Nhật Bản","Paris - Pháp","Seoul - Hàn Quốc",45',
  ].join("\n");

  const blob = new Blob(["\uFEFF" + header + rows], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "GameEdu_Mau_Nhap_De_Thi_Hang_Loat.csv";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
