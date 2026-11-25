import os
import docx
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from PIL import Image
import numpy as np

base_dir = r'c:\Users\LONG\gaming-edu\khao sat game'
teacher_sig_path = os.path.join(base_dir, 'chu ky thay.jpg')
student_sig_raw_path = os.path.join(base_dir, 'chu ky Long.png')
student_sig_clean_path = os.path.join(base_dir, 'chu_ky_Long_clean.png')


def prepare_clean_student_signature(raw_path, out_path):
    """Crop around the ink signature and remove the gray paper background."""
    im = Image.open(raw_path).convert('RGBA')
    arr = np.array(im)
    # Crop to center region where signature resides (exclude outer margins & watermark)
    h, w, _ = arr.shape
    y1, y2 = int(h * 0.25), int(h * 0.65)
    x1, x2 = int(w * 0.20), int(w * 0.85)
    sub = arr[y1:y2, x1:x2].copy()

    r = sub[:, :, 0].astype(np.int16)
    g = sub[:, :, 1].astype(np.int16)
    b = sub[:, :, 2].astype(np.int16)

    # Ink is darker and slightly bluer than the paper (~235-245 gray)
    brightness = (r + g + b) / 3.0
    ink_mask = (brightness < 200) | ((b - r) > 15)

    ys, xs = np.where(ink_mask)
    pad = 25
    min_y = max(0, ys.min() - pad)
    max_y = min(sub.shape[0], ys.max() + pad)
    min_x = max(0, xs.min() - pad)
    max_x = min(sub.shape[1], xs.max() + pad)

    cropped = sub[min_y:max_y, min_x:max_x].copy()
    cr = cropped[:, :, 0].astype(np.int16)
    cg = cropped[:, :, 1].astype(np.int16)
    cb = cropped[:, :, 2].astype(np.int16)
    cbright = (cr + cg + cb) / 3.0
    c_ink = (cbright < 205) | ((cb - cr) > 12)

    # Make non-ink pure white & transparent
    cropped[~c_ink] = [255, 255, 255, 0]
    Image.fromarray(cropped, 'RGBA').save(out_path)
    print(f"Saved clean signature to {out_path} ({cropped.shape[1]}x{cropped.shape[0]})")


def remove_table_borders(table):
    tblPr = table._tbl.tblPr
    tblBorders = OxmlElement('w:tblBorders')
    for border_name in ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']:
        border = OxmlElement(f'w:{border_name}')
        border.set(qn('w:val'), 'none')
        tblBorders.append(border)
    tblPr.append(tblBorders)


def set_run_font(run, name='Times New Roman', size_pt=13, bold=False, italic=False, underline=False):
    run.font.name = name
    run._element.rPr.rFonts.set(qn('w:eastAsia'), name)
    run.font.size = Pt(size_pt)
    run.bold = bold
    run.italic = italic
    run.underline = underline
    run.font.color.rgb = RGBColor(0, 0, 0)


def add_formatted_para(doc, text='', align=WD_ALIGN_PARAGRAPH.LEFT, size_pt=13,
                       bold=False, italic=False, underline=False,
                       space_before=0, space_after=4, left_indent_inches=0):
    p = doc.add_paragraph()
    p.alignment = align
    p.paragraph_format.space_before = Pt(space_before)
    p.paragraph_format.space_after = Pt(space_after)
    p.paragraph_format.line_spacing = 1.15
    if left_indent_inches:
        p.paragraph_format.left_indent = Inches(left_indent_inches)
    if text:
        run = p.add_run(text)
        set_run_font(run, size_pt=size_pt, bold=bold, italic=italic, underline=underline)
    return p


def add_label_value_para(doc, label, value, size_pt=13, space_after=4):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(space_after)
    p.paragraph_format.line_spacing = 1.15
    r_label = p.add_run(label)
    set_run_font(r_label, size_pt=size_pt, bold=True)
    r_val = p.add_run(value)
    set_run_font(r_val, size_pt=size_pt, bold=False)
    return p


weeks_data = [
    {
        'week': 9,
        'time_range': '05/10/2026 - 11/10/2026',
        'sign_date': 'Đồng Nai, Ngày 06 tháng 10 năm 2026',
        'done': [
            'Thu thập dữ liệu đánh giá, hiển thị kết quả và biểu đồ.',
            'Kiểm thử toàn bộ hệ thống và tối ưu hiệu năng.',
            'Tích hợp mô hình AI tự động sinh bộ câu hỏi trắc nghiệm, điền khuyết và ghép cặp từ tài liệu.'
        ],
        'next': [
            'Phát triển phân hệ quản lý nhóm học tập, phòng chờ (Lobby) và tham gia nhanh bằng mã PIN/QR Code.',
            'Xây dựng bảng xếp hạng thời gian thực (Leaderboard) và tính năng hỏi đáp tương tác (Q&A).'
        ],
        'image': r'C:\Users\LONG\.gemini\antigravity\brain\5f868237-87f3-42cc-81f8-50b082b94c28\.user_uploaded\media_1795429532269_f2fec782.jpg'
    },
    {
        'week': 10,
        'time_range': '12/10/2026 - 18/10/2026',
        'sign_date': 'Đồng Nai, Ngày 13 tháng 10 năm 2026',
        'done': [
            'Phát triển phân hệ quản lý nhóm học tập, phòng chờ (Lobby) và tham gia nhanh bằng mã PIN/QR Code.',
            'Xây dựng bảng xếp hạng thời gian thực (Leaderboard) và tính năng hỏi đáp tương tác (Q&A).',
            'Hoàn thiện chức năng thống kê phiên chơi và xuất báo cáo kết quả chi tiết ra file Excel.'
        ],
        'next': [
            'Phát triển chế độ phòng giải đấu (Async Mode) và tích hợp trò chơi tương tác Hải Tặc Tri Thức.',
            'Đồng bộ giao diện người dùng (Sáng/Tối) và cơ chế tự động khôi phục kết nối (Rejoin).'
        ],
        'image': r'C:\Users\LONG\.gemini\antigravity\brain\5f868237-87f3-42cc-81f8-50b082b94c28\.user_uploaded\media_1795429532271_e1bfb244.jpg'
    },
    {
        'week': 11,
        'time_range': '19/10/2026 - 25/10/2026',
        'sign_date': 'Đồng Nai, Ngày 20 tháng 10 năm 2026',
        'done': [
            'Phát triển chế độ phòng giải đấu (Async Mode) và tích hợp trò chơi tương tác Hải Tặc Tri Thức.',
            'Đồng bộ giao diện người dùng (Sáng/Tối) và cơ chế tự động khôi phục kết nối (Rejoin).',
            'Kiểm thử tích hợp các luồng tương tác thời gian thực qua WebSocket/SignalR.'
        ],
        'next': [
            'Mở rộng các chế độ trò chơi học tập đa dạng và cơ chế tính điểm công thủ theo lượt.',
            'Tối ưu hóa truy vấn cơ sở dữ liệu, bộ nhớ đệm (Cache) và khả năng chịu tải khi nhiều người chơi cùng lúc.'
        ],
        'image': r'C:\Users\LONG\.gemini\antigravity\brain\5f868237-87f3-42cc-81f8-50b082b94c28\.user_uploaded\media_1795429532267_685da84c.jpg'
    },
    {
        'week': 12,
        'time_range': '26/10/2026 - 01/11/2026',
        'sign_date': 'Đồng Nai, Ngày 27 tháng 10 năm 2026',
        'done': [
            'Mở rộng các chế độ trò chơi học tập đa dạng và cơ chế tính điểm công thủ theo lượt.',
            'Tối ưu hóa truy vấn cơ sở dữ liệu, bộ nhớ đệm (Cache) và khả năng chịu tải khi nhiều người chơi cùng lúc.',
            'Hoàn thiện hiệu ứng đồ họa, âm thanh tương tác và trải nghiệm người dùng trên đa thiết bị.'
        ],
        'next': [
            'Kiểm thử tổng thể toàn bộ các phân hệ chức năng và rà soát, khắc phục lỗi phát sinh.',
            'Tổng hợp kết quả thực nghiệm, hoàn thiện cuốn báo cáo tổng kết và chuẩn bị slide thuyết trình.'
        ],
        'image': r'C:\Users\LONG\.gemini\antigravity\brain\5f868237-87f3-42cc-81f8-50b082b94c28\.user_uploaded\media_1795429532267_49b81d14.jpg'
    },
    {
        'week': 13,
        'time_range': '02/11/2026 - 08/11/2026',
        'sign_date': 'Đồng Nai, Ngày 03 tháng 11 năm 2026',
        'done': [
            'Kiểm thử tổng thể toàn bộ các phân hệ chức năng và rà soát, khắc phục lỗi phát sinh.',
            'Tổng hợp kết quả thực nghiệm, hoàn thiện cuốn báo cáo tổng kết và chuẩn bị slide thuyết trình.',
            'Đóng gói mã nguồn, cơ sở dữ liệu và tài liệu hướng dẫn cài đặt hệ thống.'
        ],
        'next': [
            'Báo cáo kết quả hoàn thiện với giảng viên hướng dẫn và ghi nhận ý kiến đánh giá cuối kỳ.',
            'Chuẩn bị demo hệ thống trực tiếp và bảo vệ kết quả đề tài trước hội đồng.'
        ],
        'image': r'C:\Users\LONG\.gemini\antigravity\brain\5f868237-87f3-42cc-81f8-50b082b94c28\.user_uploaded\media_1795429532267_ce546a0d.jpg'
    }
]


def create_report(item):
    doc = Document()

    # Set page margins
    for section in doc.sections:
        section.top_margin = Inches(0.75)
        section.bottom_margin = Inches(0.75)
        section.left_margin = Inches(1.0)
        section.right_margin = Inches(0.8)

    # Header
    add_formatted_para(doc, 'TRƯỜNG ĐẠI HỌC LẠC HỒNG', align=WD_ALIGN_PARAGRAPH.CENTER,
                       size_pt=13, bold=True, space_after=2)
    add_formatted_para(doc, 'KHOA CÔNG NGHỆ THÔNG TIN', align=WD_ALIGN_PARAGRAPH.CENTER,
                       size_pt=13, bold=True, underline=True, space_after=12)

    # Title & Time
    add_formatted_para(doc, f'BÁO CÁO TIẾN ĐỘ TUẦN {item["week"]}', align=WD_ALIGN_PARAGRAPH.CENTER,
                       size_pt=16, bold=True, space_before=4, space_after=4)
    add_formatted_para(doc, f'Thời gian: {item["time_range"]}', align=WD_ALIGN_PARAGRAPH.CENTER,
                       size_pt=13, italic=True, space_after=14)

    # General info
    add_formatted_para(doc, 'THÔNG TIN CHUNG:', size_pt=13, bold=True, underline=True, space_after=6)
    add_label_value_para(doc, 'MSSV:\t\t', '123000684')
    add_label_value_para(doc, 'Họ và tên:\t', 'Nguyễn Nhật Long')
    add_label_value_para(doc, 'Lớp:\t\t', '23CT111')
    add_label_value_para(doc, 'GVHD:\t\t', 'Phan Thiện Phước')
    add_label_value_para(
        doc,
        'Tên đề tài:\t',
        'Xây dựng nền tảng trình bày tương tác, khảo sát và đánh giá kiến thức theo thời gian thực',
        space_after=12
    )

    # Work info
    add_formatted_para(doc, 'THÔNG TIN LÀM VIỆC:', size_pt=13, bold=True, underline=True, space_after=6)

    add_formatted_para(doc, 'Nội dung đã thực hiện trong tuần:', size_pt=13, bold=True, italic=True, space_after=4)
    for bullet in item['done']:
        add_formatted_para(doc, f'•  {bullet}', size_pt=13, left_indent_inches=0.3, space_after=4)

    add_formatted_para(doc, 'Nội dung sẽ thực hiện tiếp trong tuần tiếp theo:',
                       size_pt=13, bold=True, italic=True, space_before=6, space_after=4)
    for bullet in item['next']:
        add_formatted_para(doc, f'•  {bullet}', size_pt=13, left_indent_inches=0.3, space_after=4)

    # Signature Table (Table 0)
    table = doc.add_table(rows=1, cols=2)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    remove_table_borders(table)

    # Left Cell: GVHD
    cell_gvhd = table.cell(0, 0)
    cell_gvhd.width = Inches(3.2)
    p0_l = cell_gvhd.paragraphs[0]
    p0_l.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p0_l.paragraph_format.space_before = Pt(10)
    p0_l.paragraph_format.space_after = Pt(4)
    r0_l = p0_l.add_run('Xác nhận của GVHD')
    set_run_font(r0_l, size_pt=13, bold=True)

    p1_l = cell_gvhd.add_paragraph()
    p1_l.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p1_l.paragraph_format.space_before = Pt(6)
    p1_l.paragraph_format.space_after = Pt(6)
    r1_l = p1_l.add_run()
    r1_l.add_picture(teacher_sig_path, width=Inches(1.5))

    p2_l = cell_gvhd.add_paragraph()
    p2_l.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p2_l.paragraph_format.space_before = Pt(0)
    p2_l.paragraph_format.space_after = Pt(0)

    p3_l = cell_gvhd.add_paragraph()
    p3_l.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r3_l = p3_l.add_run('Phan Thiện Phước')
    set_run_font(r3_l, size_pt=13, bold=True)

    # Right Cell: Student
    cell_sv = table.cell(0, 1)
    cell_sv.width = Inches(3.3)
    p0_r = cell_sv.paragraphs[0]
    p0_r.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p0_r.paragraph_format.space_before = Pt(10)
    p0_r.paragraph_format.space_after = Pt(4)
    r0_r = p0_r.add_run(item['sign_date'])
    set_run_font(r0_r, size_pt=13, italic=True)

    p1_r = cell_sv.add_paragraph()
    p1_r.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p1_r.paragraph_format.space_before = Pt(6)
    p1_r.paragraph_format.space_after = Pt(6)
    r1_r = p1_r.add_run()
    r1_r.add_picture(student_sig_clean_path, height=Inches(0.65))

    p2_r = cell_sv.add_paragraph()
    p2_r.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p2_r.paragraph_format.space_before = Pt(0)
    p2_r.paragraph_format.space_after = Pt(0)

    p3_r = cell_sv.add_paragraph()
    p3_r.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r3_r = p3_r.add_run('Nguyễn Nhật Long')
    set_run_font(r3_r, size_pt=13, bold=True)

    # Evidence Image Section
    p_ev_title = doc.add_paragraph()
    p_ev_title.paragraph_format.space_before = Pt(18)
    p_ev_title.paragraph_format.space_after = Pt(6)
    r_ev = p_ev_title.add_run('HÌNH ẢNH MINH CHỨNG:')
    set_run_font(r_ev, size_pt=13, bold=True)

    p_ev_img = doc.add_paragraph()
    p_ev_img.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r_ev_img = p_ev_img.add_run()
    r_ev_img.add_picture(item['image'], width=Inches(5.0))

    out_path = os.path.join(base_dir, f'Bao_cao_tien_do_Tuan_{item["week"]}_Nguyen_Nhat_Long.docx')
    doc.save(out_path)
    print(f"Created {out_path}")


if __name__ == '__main__':
    prepare_clean_student_signature(student_sig_raw_path, student_sig_clean_path)
    for item in weeks_data:
        create_report(item)
