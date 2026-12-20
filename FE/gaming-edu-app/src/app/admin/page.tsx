"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Users,
  Unlock,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Gamepad2,
  BookOpen,
  HardDrive,
  Trash2,
  ArrowUpRight,
  BarChart3,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { api } from "@/lib/api";
import SiteHeader from "@/components/layout/SiteHeader";
import AdminNavHeader from "@/components/admin/AdminNavHeader";

interface LockedUserItem {
  id: string;
  email: string;
  nickname: string;
  lockedUntil?: string | null;
  failedAttempts?: number;
  reason?: string;
}

interface GameModeTelemetry {
  gameType: string;
  roomCount: number;
  activeCount: number;
  playerCount: number;
}

interface AdminOverviewData {
  users: {
    total: number;
    active: number;
    locked: number;
    deleted: number;
    admins: number;
  };
  quizzes: {
    total: number;
    publicCount: number;
    privateCount: number;
    deletedCount: number;
    totalSlides: number;
    aiGeneratedSlides: number;
  };
  rooms: {
    total: number;
    waiting: number;
    playing: number;
    active: number;
    finished: number;
    totalPlayersJoined: number;
  };
  aiJobs: {
    total: number;
    completed: number;
    processing: number;
    pending: number;
    failed: number;
  };
  gameModeBreakdown: GameModeTelemetry[];
  storage: {
    uploadFileCount: number;
    uploadBytes: number;
    uploadSizeMB: number;
  };
}

const GAME_MODE_META: Record<
  string,
  { label: string; subtitle: string; emoji: string; iconBg: string; barColor: string }
> = {
  CLASSIC: {
    label: "Phòng Thường & Giải Đấu",
    subtitle: "Đua tốc độ trực tiếp & Giải đấu",
    emoji: "🎮",
    iconBg: "bg-violet-50 text-violet-700 border-violet-200",
    barColor: "bg-violet-500",
  },
  NAVAL_WAR: {
    label: "Hải Tặc Tri Thức",
    subtitle: "Đối kháng hải chiến 2 phe",
    emoji: "🚢",
    iconBg: "bg-sky-50 text-sky-700 border-sky-200",
    barColor: "bg-sky-500",
  },
  HEX_CONQUEST: {
    label: "Đế Chế Lãnh Thổ",
    subtitle: "Chiếm đóng ô lục giác chiến thuật",
    emoji: "👑",
    iconBg: "bg-indigo-50 text-indigo-700 border-indigo-200",
    barColor: "bg-indigo-500",
  },
  TOWER_DEFENSE: {
    label: "Thủ Thành Tri Thức",
    subtitle: "Xây tháp phòng thủ 2 làn đường",
    emoji: "🏰",
    iconBg: "bg-emerald-50 text-emerald-700 border-emerald-200",
    barColor: "bg-emerald-500",
  },
  DRAGON_BOAT: {
    label: "Đua Thuyền Vượt Bão",
    subtitle: "Hiệp lực chèo thuyền rồng 1000m",
    emoji: "🐉",
    iconBg: "bg-amber-50 text-amber-700 border-amber-200",
    barColor: "bg-amber-500",
  },
  RUNAWAY_TRAIN: {
    label: "Chuyến Tàu Sinh Tử",
    subtitle: "Ghép đường ray dẫn tàu về đích",
    emoji: "🚂",
    iconBg: "bg-orange-50 text-orange-700 border-orange-200",
    barColor: "bg-orange-500",
  },
  ARTILLERY_DUEL: {
    label: "Pháo Đài Tri Thức",
    subtitle: "Đấu pháo tọa độ Parabol",
    emoji: "🎯",
    iconBg: "bg-rose-50 text-rose-700 border-rose-200",
    barColor: "bg-rose-500",
  },
  EDU_AMONG_US: {
    label: "Truy Tìm Nội Gián",
    subtitle: "Suy luận & bảo vệ trạm không gian",
    emoji: "🚀",
    iconBg: "bg-purple-50 text-purple-700 border-purple-200",
    barColor: "bg-purple-500",
  },
  QUIZ_BOMBERMAN: {
    label: "Đặt Bom Mê Cung",
    subtitle: "Chiến thuật mê cung 15×15",
    emoji: "💣",
    iconBg: "bg-teal-50 text-teal-700 border-teal-200",
    barColor: "bg-teal-500",
  },
};

export default function AdminDashboardPage() {
  const [loading, setLoading] = useState(true);
  const [cleaningStorage, setCleaningStorage] = useState(false);
  const [toastMsg, setToastMsg] = useState<{ text: string; type: "success" | "error" } | null>(
    null
  );

  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [lockedUsers, setLockedUsers] = useState<LockedUserItem[]>([]);

  const fetchAdminData = useCallback(async () => {
    try {
      setLoading(true);
      const [overviewRes, usersRes] = await Promise.all([
        api.get("/admin/overview"),
        api.get("/admin/users?pageSize=100"),
      ]);

      if (overviewRes.data?.data) {
        setOverview(overviewRes.data.data);
      }

      const list = usersRes.data?.data?.items || usersRes.data?.data || [];
      if (Array.isArray(list)) {
        const locked = list
          .filter((u: { status?: string }) => u.status === "LOCKED")
          .map((u: { id: string; email: string; nickname?: string; lockedUntil?: string }) => ({
            id: u.id,
            email: u.email,
            nickname: u.nickname || u.email.split("@")[0],
            lockedUntil: u.lockedUntil
              ? new Date(u.lockedUntil).toLocaleString("vi-VN")
              : "Đang khóa tạm thời",
            failedAttempts: 5,
            reason: "Khóa bảo mật đăng nhập sai nhiều lần hoặc do Quản trị viên khóa",
          }));
        setLockedUsers(locked);
      }
    } catch (err: unknown) {
      console.warn("Lỗi tải dữ liệu tổng quan quản trị:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAdminData();
  }, [fetchAdminData]);

  const handleUnlockUser = async (userId: string, email: string) => {
    try {
      await api.put(`/admin/users/${userId}/lock?lockMinutes=0`);
      setLockedUsers((prev) => prev.filter((u) => u.id !== userId));
      setToastMsg({
        text: `Đã mở khóa tài khoản ${email} thành công!`,
        type: "success",
      });
      fetchAdminData();
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { message?: string } } };
      setToastMsg({
        text:
          errorObj.response?.data?.message ||
          `Không thể mở khóa tài khoản ${email}. Hãy kiểm tra quyền Admin.`,
        type: "error",
      });
    }
  };

  const handleCleanupStorage = async () => {
    try {
      setCleaningStorage(true);
      const res = await api.post("/admin/storage/cleanup");
      setToastMsg({
        text: res.data?.message || "Đã dọn dẹp thư mục tệp tạm thành công!",
        type: "success",
      });
      await fetchAdminData();
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { message?: string } } };
      setToastMsg({
        text: errorObj.response?.data?.message || "Không thể dọn dẹp thư mục lưu trữ tạm.",
        type: "error",
      });
    } finally {
      setCleaningStorage(false);
    }
  };

  const totalRoomsCount = overview?.rooms.total || 0;
  const totalQuizzes = overview?.quizzes.total || 0;
  const totalSlides = overview?.quizzes.totalSlides || 0;
  const publicQuizPct =
    totalQuizzes > 0 ? Math.round(((overview?.quizzes.publicCount || 0) / totalQuizzes) * 100) : 0;
  const aiSlidesPct =
    totalSlides > 0
      ? Math.round(((overview?.quizzes.aiGeneratedSlides || 0) / totalSlides) * 100)
      : 0;
  const avgPlayersPerRoom =
    totalRoomsCount > 0
      ? ((overview?.rooms.totalPlayersJoined || 0) / totalRoomsCount).toFixed(1)
      : "0.0";

  // Đảm bảo luôn hiển thị đủ lưới 9 chế độ trò chơi cân đối (3x3)
  const orderedGameModes: GameModeTelemetry[] = Object.keys(GAME_MODE_META).map((key) => {
    const found = overview?.gameModeBreakdown?.find((g) => g.gameType === key);
    return (
      found || {
        gameType: key,
        roomCount: 0,
        activeCount: 0,
        playerCount: 0,
      }
    );
  });

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col font-sans">
      <SiteHeader />

      <main className="flex-1 pt-24 pb-16 px-4 md:px-8 max-w-7xl mx-auto w-full space-y-6">
        {/* Navigation & Header */}
        <AdminNavHeader
          title="Trung Tâm Điều Hành Hệ Thống"
          badge="Bảng Điều Khiển Quản Trị Toàn Diện"
          actionButton={
            <button
              onClick={fetchAdminData}
              disabled={loading}
              className="px-4 py-2.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs transition-all flex items-center gap-2 font-heading cursor-pointer"
            >
              <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
              <span>Làm Mới Số Liệu</span>
            </button>
          }
        />

        {/* Toast */}
        {toastMsg && (
          <div
            className={`p-4 rounded-[14px] border text-sm font-semibold flex items-center justify-between shadow-sm ${
              toastMsg.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-rose-50 border-rose-200 text-rose-800"
            }`}
          >
            <div className="flex items-center gap-2.5">
              {toastMsg.type === "success" ? (
                <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle size={18} className="text-rose-600 shrink-0" />
              )}
              <span>{toastMsg.text}</span>
            </div>
            <button
              onClick={() => setToastMsg(null)}
              className="text-slate-400 hover:text-slate-600 text-xs cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* ── 1. BENTO KPI WIDGETS (4 THẺ TỔNG QUAN CÂN ĐỐI) ── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {/* Card 1: Users */}
          <div className="bg-white border border-[#E2E8F0] hover:border-indigo-200 rounded-[22px] p-5 shadow-sm transition-all flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider font-heading">
                  Tài Khoản Hệ Thống
                </span>
                <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600">
                  <Users size={18} />
                </div>
              </div>
              <div className="flex items-baseline justify-between">
                <div className="text-3xl font-extrabold text-[#0F172A] font-heading">
                  {(overview?.users.total ?? 0).toLocaleString()}
                </div>
                <Link
                  href="/admin/users"
                  className="text-[11px] font-bold text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-0.5"
                >
                  Chi tiết <ArrowUpRight size={13} />
                </Link>
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-semibold">
              <span className="text-emerald-600">{overview?.users.active ?? 0} hoạt động</span>
              <span className="text-indigo-600">{overview?.users.admins ?? 0} Admin</span>
              <span className="text-rose-600">
                {overview?.users.locked ?? lockedUsers.length} khóa
              </span>
            </div>
          </div>

          {/* Card 2: Quizzes & AI Slides */}
          <div className="bg-white border border-[#E2E8F0] hover:border-amber-200 rounded-[22px] p-5 shadow-sm transition-all flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider font-heading">
                  Kho Học Liệu & Câu Hỏi
                </span>
                <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600">
                  <BookOpen size={18} />
                </div>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-extrabold text-[#0F172A] font-heading">
                    {overview?.quizzes.total ?? 0}
                  </span>
                  <span className="text-xs font-bold text-slate-500">
                    bộ đề ({overview?.quizzes.totalSlides ?? 0} câu)
                  </span>
                </div>
                <Link
                  href="/admin/quizzes"
                  className="text-[11px] font-bold text-amber-600 hover:text-amber-700 inline-flex items-center gap-0.5 shrink-0"
                >
                  Quản lý <ArrowUpRight size={13} />
                </Link>
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-semibold">
              <span className="text-emerald-600">{overview?.quizzes.publicCount ?? 0} Công khai</span>
              <span className="text-slate-600">{overview?.quizzes.privateCount ?? 0} Cá nhân</span>
              <span className="text-purple-600">{overview?.quizzes.aiGeneratedSlides ?? 0} câu AI</span>
            </div>
          </div>

          {/* Card 3: Live Rooms & Players */}
          <div className="bg-white border border-[#E2E8F0] hover:border-emerald-200 rounded-[22px] p-5 shadow-sm transition-all flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider font-heading">
                  Đấu Trường Phòng Thi
                </span>
                <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600">
                  <Gamepad2 size={18} />
                </div>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-extrabold text-emerald-600 font-heading">
                    {overview?.rooms.active ?? 0}
                  </span>
                  <span className="text-xs font-bold text-slate-500">
                    đang mở / {overview?.rooms.total ?? 0} tổng
                  </span>
                </div>
                <Link
                  href="/admin/rooms"
                  className="text-[11px] font-bold text-emerald-600 hover:text-emerald-700 inline-flex items-center gap-0.5 shrink-0"
                >
                  Giám sát <ArrowUpRight size={13} />
                </Link>
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-semibold">
              <span className="text-amber-600">{overview?.rooms.waiting ?? 0} phòng chờ</span>
              <span className="text-emerald-600">{overview?.rooms.playing ?? 0} đang đấu</span>
              <span className="text-indigo-600">{overview?.rooms.totalPlayersJoined ?? 0} lượt chơi</span>
            </div>
          </div>

          {/* Card 4: AI Content & Storage */}
          <div className="bg-white border border-[#E2E8F0] hover:border-purple-200 rounded-[22px] p-5 shadow-sm transition-all flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider font-heading">
                  Tài Nguyên & Lưu Trữ
                </span>
                <div className="p-2.5 rounded-xl bg-purple-50 text-purple-600">
                  <HardDrive size={18} />
                </div>
              </div>
              <div className="flex items-baseline justify-between">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-3xl font-extrabold text-[#0F172A] font-heading">
                    {overview?.storage.uploadSizeMB ?? 0}
                  </span>
                  <span className="text-xs font-bold text-slate-500">MB dung lượng tệp</span>
                </div>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-purple-50 text-purple-700 border border-purple-100">
                  {overview?.aiJobs.completed ?? 0} đề AI
                </span>
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
              <span className="text-slate-500 font-semibold">
                {overview?.storage.uploadFileCount ?? 0} tệp tài liệu tải lên
              </span>
              <button
                onClick={handleCleanupStorage}
                disabled={cleaningStorage}
                className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-[11px] flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
                title="Dọn dẹp các tệp tài liệu tạm trong thư mục lưu trữ"
              >
                <Trash2 size={12} />
                <span>{cleaningStorage ? "Đang dọn..." : "Dọn Tệp Tạm"}</span>
              </button>
            </div>
          </div>
        </div>

        {/* ── 2. THỐNG KÊ PHÂN BỔ 9 CHẾ ĐỘ TRÒ CHƠI (LƯỚI 3×3 CÂN ĐỐI, KHÔNG DƯ KHOẢNG TRỐNG) ── */}
        <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-6 md:p-7 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold font-heading text-[#0F172A] flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
                  <Gamepad2 size={20} />
                </div>
                <span>Thống Kê Phân Bổ Các Chế Độ Trò Chơi</span>
              </h2>
              <p className="text-xs text-slate-500 font-medium mt-1">
                Tỷ trọng phòng thi và số lượt người tham gia thực tế trên toàn bộ 9 chế độ học tập tương tác
              </p>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">
                Tổng: {totalRoomsCount} phòng
              </span>
              <span className="px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-bold">
                {overview?.rooms.totalPlayersJoined ?? 0} người tham gia
              </span>
              <Link
                href="/admin/rooms"
                className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors inline-flex items-center gap-1 shadow-xs"
              >
                <span>Giám sát phòng</span>
                <ArrowUpRight size={14} />
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {orderedGameModes.map((item) => {
              const meta = GAME_MODE_META[item.gameType] || {
                label: item.gameType,
                subtitle: "Chế độ thi đấu tương tác",
                emoji: "🎮",
                iconBg: "bg-slate-100 text-slate-700 border-slate-200",
                barColor: "bg-indigo-500",
              };
              const pct =
                totalRoomsCount > 0 ? Math.round((item.roomCount / totalRoomsCount) * 100) : 0;

              return (
                <div
                  key={item.gameType}
                  className="p-4 rounded-2xl border border-slate-200/80 bg-slate-50/50 hover:bg-white hover:border-indigo-200 hover:shadow-sm transition-all flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-11 h-11 rounded-2xl border flex items-center justify-center text-xl shrink-0 shadow-2xs ${meta.iconBg}`}
                      >
                        {meta.emoji}
                      </div>
                      <div className="min-w-0">
                        <div className="font-extrabold text-sm text-slate-900 truncate">
                          {meta.label}
                        </div>
                        <div className="text-[11px] text-slate-500 font-medium truncate">
                          {meta.subtitle}
                        </div>
                      </div>
                    </div>

                    {item.activeCount > 0 ? (
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200 text-[10px] font-extrabold animate-pulse shrink-0">
                        {item.activeCount} ĐANG MỞ
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-lg bg-white border border-slate-200 text-slate-600 font-mono font-bold text-xs shrink-0">
                        {pct}%
                      </span>
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="w-full h-2 rounded-full bg-slate-200/80 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${meta.barColor} transition-all duration-500`}
                        style={{ width: `${Math.max(pct, item.roomCount > 0 ? 6 : 0)}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                      <span>{item.roomCount} phòng đã tạo</span>
                      <span className="text-indigo-600 font-bold">
                        {item.playerCount} lượt người chơi
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ── 3. HIỆU SUẤT HỌC LIỆU & GIÁM SÁT BẢO MẬT TÀI KHOẢN (2 CỘT ĐỒNG ĐỀU CHIỀU CAO) ── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Cột trái (5 phần): Hiệu Suất Nền Tảng & Tỷ Lệ AI */}
          <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-[24px] p-6 shadow-sm flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-extrabold font-heading text-[#0F172A] flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-purple-50 text-purple-600">
                    <BarChart3 size={18} />
                  </div>
                  <span>Chỉ Số Vận Hành Nền Tảng</span>
                </h2>
                <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-bold">
                  Thời gian thực
                </span>
              </div>

              <div className="space-y-3.5 pt-1">
                {/* Metric 1 */}
                <div className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-100 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-slate-700 flex items-center gap-1.5">
                      <Sparkles size={14} className="text-purple-600" />
                      Tỷ lệ câu hỏi ứng dụng AI tạo sinh
                    </span>
                    <span className="text-purple-700 font-extrabold">{aiSlidesPct}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-purple-500 transition-all duration-500"
                      style={{ width: `${aiSlidesPct}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-slate-500 font-medium">
                    {overview?.quizzes.aiGeneratedSlides ?? 0} câu hỏi AI trên tổng số{" "}
                    {overview?.quizzes.totalSlides ?? 0} câu hỏi toàn hệ thống
                  </div>
                </div>

                {/* Metric 2 */}
                <div className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-100 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-slate-700 flex items-center gap-1.5">
                      <BookOpen size={14} className="text-emerald-600" />
                      Tỷ lệ chia sẻ học liệu công khai
                    </span>
                    <span className="text-emerald-700 font-extrabold">{publicQuizPct}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                      style={{ width: `${publicQuizPct}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-slate-500 font-medium">
                    {overview?.quizzes.publicCount ?? 0} bộ đề công khai •{" "}
                    {overview?.quizzes.privateCount ?? 0} bộ đề lưu trữ cá nhân
                  </div>
                </div>

                {/* Metric 3 */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-2xl bg-indigo-50/60 border border-indigo-100">
                    <div className="text-[11px] font-bold text-indigo-600 uppercase">
                      Phòng Hoàn Tất
                    </div>
                    <div className="text-2xl font-extrabold text-slate-900 font-heading mt-0.5">
                      {overview?.rooms.finished ?? 0}
                    </div>
                    <div className="text-[11px] text-slate-500 font-medium">
                      trên {totalRoomsCount} tổng phiên
                    </div>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-amber-50/60 border border-amber-100">
                    <div className="text-[11px] font-bold text-amber-700 uppercase">
                      Trung Bình / Phòng
                    </div>
                    <div className="text-2xl font-extrabold text-slate-900 font-heading mt-0.5">
                      {avgPlayersPerRoom}
                    </div>
                    <div className="text-[11px] text-slate-500 font-medium">
                      người tham gia / phòng
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Cột phải (7 phần): Tài Khoản Bị Khóa Bảo Mật */}
          <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-[24px] p-6 shadow-sm flex flex-col justify-between space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-rose-50 text-rose-600">
                  <ShieldCheck size={18} />
                </div>
                <div>
                  <h2 className="text-lg font-extrabold font-heading text-[#0F172A]">
                    Giám Sát Bảo Mật & Tài Khoản Bị Khóa
                  </h2>
                  <p className="text-xs text-slate-500 font-medium">
                    Theo dõi và mở khóa nhanh các tài khoản bị tạm khóa bảo mật
                  </p>
                </div>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold border shrink-0 ${
                  lockedUsers.length > 0
                    ? "bg-rose-50 text-rose-700 border-rose-200"
                    : "bg-emerald-50 text-emerald-700 border-emerald-200"
                }`}
              >
                {lockedUsers.length} đang khóa
              </span>
            </div>

            {lockedUsers.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center py-10 px-4 text-center bg-emerald-50/30 border border-dashed border-emerald-200/80 rounded-2xl">
                <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center mb-3">
                  <CheckCircle2 size={30} />
                </div>
                <p className="text-base font-extrabold text-slate-800">
                  Không có tài khoản nào đang bị khóa!
                </p>
                <p className="text-xs text-slate-500 font-medium mt-1 max-w-md">
                  Toàn bộ {overview?.users.active ?? 0} tài khoản người dùng đang hoạt động bình
                  thường. Hệ thống xác thực và chống đăng nhập sai hoạt động ổn định.
                </p>
                <Link
                  href="/admin/users"
                  className="mt-4 px-4 py-2 rounded-xl bg-white hover:bg-slate-50 text-indigo-600 border border-slate-200 text-xs font-bold transition-colors inline-flex items-center gap-1 shadow-2xs"
                >
                  <span>Xem danh sách người dùng</span>
                  <ArrowUpRight size={14} />
                </Link>
              </div>
            ) : (
              <div className="overflow-x-auto flex-1">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-slate-400 uppercase tracking-wider font-heading">
                      <th className="py-3 px-3">Người Dùng</th>
                      <th className="py-3 px-3">Email</th>
                      <th className="py-3 px-3">Hiệu Lực Khóa</th>
                      <th className="py-3 px-3 text-right">Thao Tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {lockedUsers.map((u) => (
                      <tr key={u.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-3 font-bold text-slate-900 font-heading">
                          {u.nickname}
                        </td>
                        <td className="py-3 px-3 text-slate-600 font-mono">{u.email}</td>
                        <td className="py-3 px-3 text-amber-600 font-bold">{u.lockedUntil}</td>
                        <td className="py-3 px-3 text-right">
                          <button
                            onClick={() => handleUnlockUser(u.id, u.email)}
                            className="px-3 py-1.5 rounded-[10px] bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm transition-all flex items-center gap-1 ml-auto active:scale-95 cursor-pointer"
                            title="Mở khóa tài khoản và xóa bộ đếm đăng nhập sai"
                          >
                            <Unlock size={13} />
                            <span>Mở Khóa Ngay</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
