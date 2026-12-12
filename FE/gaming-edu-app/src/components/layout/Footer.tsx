"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Gamepad2, X, ShieldCheck, HelpCircle, FileText } from "lucide-react";
import { useAuthModalStore, isUserLoggedIn } from "@/store/useAuthModalStore";

const FOOTER_INFO_DOCS: Record<string, { title: string; content: string[] }> = {
  support: {
    title: "Trung Tâm Hỗ Trợ Gaming Edu",
    content: [
      "• Tạo phòng thi đấu: Đăng nhập tài khoản → Chọn bộ đề có sẵn hoặc Tạo đề bằng AI → Nhấn Mở Phòng Chơi để nhận mã PIN 6 số & QR Code.",
      "• Tham gia phòng chơi: Nhập mã PIN 6 chữ số tại khung 'Sẵn sàng chơi?' trên Trang Chủ hoặc quét mã QR của giảng viên.",
      "• Liên hệ hỗ trợ kỹ thuật: support@gamingedu.vn.",
    ],
  },
  terms: {
    title: "Điều Khoản Dịch Vụ",
    content: [
      "• Người dùng cam kết sử dụng nền tảng Gaming Edu cho mục đích học tập, giảng dạy và tổ chức thi đấu lành mạnh.",
      "• Các bộ đề chia sẻ ở chế độ Công khai (Public) không được chứa nội dung vi phạm bản quyền hoặc quy định cộng đồng.",
      "• Hệ thống áp dụng cơ chế Single Session và chống Brute-force nhằm bảo vệ an toàn tài khoản cá nhân.",
    ],
  },
  privacy: {
    title: "Chính Sách Quyền Riêng Tư",
    content: [
      "• Mật khẩu người dùng được băm một chiều chuẩn BCrypt trước khi lưu trữ trên hệ thống.",
      "• Dữ liệu học liệu ở chế độ Riêng tư (Private) và kết quả phòng thi chỉ hiển thị với chủ sở hữu và thành viên được cấp quyền.",
      "• Bạn có thể cập nhật hồ sơ hoặc yêu cầu hủy kích hoạt tài khoản bất cứ lúc nào tại trang Hồ sơ cá nhân.",
    ],
  },
};

export default function Footer() {
  const router = useRouter();
  const pathname = usePathname();
  const { openAuthPrompt } = useAuthModalStore();
  const [infoModalKey, setInfoModalKey] = useState<string | null>(null);

  const handleCreateRoomFooter = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!isUserLoggedIn()) {
      openAuthPrompt("tạo phòng chơi", "/?openCreateRoom=true");
      return;
    }
    if (pathname === "/" || pathname === "/home") {
      window.dispatchEvent(new Event("gamingedu:open-create-room"));
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      router.push("/?openCreateRoom=true");
    }
  };

  const handleGameModesFooter = (e: React.MouseEvent) => {
    e.preventDefault();
    if (pathname === "/" || pathname === "/home") {
      const el = document.getElementById("kham-pha-tro-choi");
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
    }
    router.push("/#kham-pha-tro-choi");
  };

  const handleProtectedNav = (
    e: React.MouseEvent,
    href: string,
    featureDesc: string
  ) => {
    if (!isUserLoggedIn()) {
      e.preventDefault();
      openAuthPrompt(featureDesc, href);
    }
  };

  const activeInfo = infoModalKey ? FOOTER_INFO_DOCS[infoModalKey] : null;

  return (
    <>
      <footer className="bg-[#13182E] text-slate-300 border-t border-slate-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 lg:gap-12 mb-12">
            {/* Brand Info (Left) */}
            <div className="md:col-span-6 lg:col-span-7">
              <Link href="/" className="inline-flex items-center gap-2.5 mb-4 group">
                <div className="w-10 h-10 rounded-xl bg-[#F59E0B] flex items-center justify-center text-slate-950 shadow-md group-hover:scale-105 transition-transform">
                  <Gamepad2 size={22} className="stroke-[2.5]" />
                </div>
                <span className="font-heading font-black text-2xl text-white tracking-tight">
                  Gaming <span className="text-amber-400">Edu</span>
                </span>
              </Link>
              <p className="text-sm text-slate-400 max-w-md leading-relaxed">
                Gaming Edu biến lớp học thành không gian chơi thú vị, trực quan và dễ theo dõi cho cả giáo viên lẫn học sinh.
              </p>
            </div>

            {/* SẢN PHẨM */}
            <div className="md:col-span-3 lg:col-span-2 lg:col-start-9">
              <h4 className="font-heading font-bold text-xs uppercase tracking-wider text-white mb-4">
                SẢN PHẨM
              </h4>
              <ul className="space-y-2.5 text-sm">
                <li>
                  <button
                    type="button"
                    onClick={handleCreateRoomFooter}
                    className="text-slate-400 hover:text-amber-400 transition-colors cursor-pointer"
                  >
                    Tạo Phòng
                  </button>
                </li>
                <li>
                  <Link
                    href="/#kham-pha-tro-choi"
                    onClick={handleGameModesFooter}
                    className="text-slate-400 hover:text-amber-400 transition-colors cursor-pointer"
                  >
                    Chế Độ Chơi
                  </Link>
                </li>
                <li>
                  <Link href="/library" className="text-slate-400 hover:text-amber-400 transition-colors">
                    Thư Viện Đề
                  </Link>
                </li>
                <li>
                  <Link
                    href="/groups"
                    onClick={(e) => handleProtectedNav(e, "/groups", "quản lý Không Gian Nhóm")}
                    className="text-slate-400 hover:text-amber-400 transition-colors"
                  >
                    Không Gian Nhóm
                  </Link>
                </li>
              </ul>
            </div>

            {/* TÀI NGUYÊN */}
            <div className="md:col-span-3 lg:col-span-2">
              <h4 className="font-heading font-bold text-xs uppercase tracking-wider text-white mb-4">
                TÀI NGUYÊN
              </h4>
              <ul className="space-y-2.5 text-sm">
                <li>
                  <Link
                    href="/reports"
                    onClick={(e) => handleProtectedNav(e, "/reports", "xem Báo cáo & Thống kê")}
                    className="text-slate-400 hover:text-amber-400 transition-colors"
                  >
                    Báo Cáo & Thống Kê
                  </Link>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setInfoModalKey("support")}
                    className="text-slate-400 hover:text-amber-400 transition-colors cursor-pointer"
                  >
                    Hỗ Trợ
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setInfoModalKey("privacy")}
                    className="text-slate-400 hover:text-amber-400 transition-colors cursor-pointer"
                  >
                    Quyền Riêng Tư
                  </button>
                </li>
              </ul>
            </div>
          </div>

          {/* Bottom copyright & terms */}
          <div className="pt-8 border-t border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
            <p>© 2026 Gaming Edu. Tất cả quyền được bảo lưu.</p>
            <div className="flex items-center gap-6">
              <button
                type="button"
                onClick={() => setInfoModalKey("terms")}
                className="hover:text-slate-300 transition-colors cursor-pointer"
              >
                Điều Khoản Dịch Vụ
              </button>
              <button
                type="button"
                onClick={() => setInfoModalKey("privacy")}
                className="hover:text-slate-300 transition-colors cursor-pointer"
              >
                Chính Sách Quyền Riêng Tư
              </button>
            </div>
          </div>
        </div>
      </footer>

      {activeInfo && (
        <div
          className="fixed inset-0 z-[90] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in"
          onClick={() => setInfoModalKey(null)}
        >
          <div
            className="bg-white text-slate-900 rounded-[24px] border border-slate-200 max-w-lg w-full p-6 sm:p-7 shadow-2xl relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setInfoModalKey(null)}
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center cursor-pointer"
            >
              <X size={16} />
            </button>
            <div className="flex items-center gap-2.5 mb-4">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                {infoModalKey === "support" ? (
                  <HelpCircle size={20} />
                ) : infoModalKey === "terms" ? (
                  <FileText size={20} />
                ) : (
                  <ShieldCheck size={20} />
                )}
              </div>
              <h3 className="font-heading font-black text-lg text-slate-900">
                {activeInfo.title}
              </h3>
            </div>
            <div className="space-y-2.5 text-xs sm:text-sm text-slate-600 leading-relaxed mb-6">
              {activeInfo.content.map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setInfoModalKey(null)}
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs transition-colors cursor-pointer"
            >
              Đã Hiểu
            </button>
          </div>
        </div>
      )}
    </>
  );
}
