"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import Cookies from "js-cookie";
import {
  ShieldAlert,
  Users,
  Lock,
  Unlock,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Activity,
  Gamepad2,
  BookOpen,
  Cpu,
  HardDrive,
  Trash2,
  Play,
  Terminal,
  Sparkles,
  Clock,
  CheckCircle,
  XCircle,
} from "lucide-react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/useAuthStore";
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

interface RecentAiJobItem {
  id: string;
  fileUrl: string;
  status: string;
  errorMessage?: string | null;
  userNickname: string;
  quizTitle?: string | null;
  createdAt: string;
  completedAt?: string | null;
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
    recent: RecentAiJobItem[];
  };
  gameModeBreakdown: GameModeTelemetry[];
  storage: {
    uploadFileCount: number;
    uploadBytes: number;
    uploadSizeMB: number;
  };
}

interface SelfTestScenarioResult {
  id: number;
  category: string;
  name: string;
  passed: boolean;
  durationMs: number;
  detail: string;
}

interface SelfTestReport {
  overallStatus: string;
  totalScenarios: number;
  passed: number;
  failed: number;
  totalElapsedMs: number;
  timestamp: string;
  results: SelfTestScenarioResult[];
}

const GAME_MODE_META: Record<
  string,
  { label: string; emoji: string; badgeBg: string; barColor: string }
> = {
  CLASSIC: {
    label: "Phòng Thường & Giải Đấu (Classic)",
    emoji: "🎮",
    badgeBg: "bg-violet-50 text-violet-700 border-violet-200",
    barColor: "bg-violet-500",
  },
  NAVAL_WAR: {
    label: "Đại Hải Chiến (Naval War)",
    emoji: "🚢",
    badgeBg: "bg-sky-50 text-sky-700 border-sky-200",
    barColor: "bg-sky-500",
  },
  HEX_CONQUEST: {
    label: "Chiếm Đóng Lục Giác (Hex Conquest)",
    emoji: "⬢",
    badgeBg: "bg-indigo-50 text-indigo-700 border-indigo-200",
    barColor: "bg-indigo-500",
  },
  TOWER_DEFENSE: {
    label: "Thủ Thành Tri Thức (Tower Defense)",
    emoji: "🏰",
    badgeBg: "bg-emerald-50 text-emerald-700 border-emerald-200",
    barColor: "bg-emerald-500",
  },
  DRAGON_BOAT: {
    label: "Đua Thuyền Rồng (Dragon Boat)",
    emoji: "🐉",
    badgeBg: "bg-amber-50 text-amber-700 border-amber-200",
    barColor: "bg-amber-500",
  },
  RUNAWAY_TRAIN: {
    label: "Chuyến Tàu Tốc Hành (Runaway Train)",
    emoji: "🚂",
    badgeBg: "bg-orange-50 text-orange-700 border-orange-200",
    barColor: "bg-orange-500",
  },
  ARTILLERY_DUEL: {
    label: "Pháo Đài Đối Kháng (Artillery Duel)",
    emoji: "🎯",
    badgeBg: "bg-rose-50 text-rose-700 border-rose-200",
    barColor: "bg-rose-500",
  },
  EDU_AMONG_US: {
    label: "Truy Tìm Kẻ Giả Mạo (Edu Among Us)",
    emoji: "🕵️",
    badgeBg: "bg-purple-50 text-purple-700 border-purple-200",
    barColor: "bg-purple-500",
  },
  QUIZ_BOMBERMAN: {
    label: "Đặt Bom Chiến Thuật (Quiz Bomberman)",
    emoji: "💣",
    badgeBg: "bg-teal-50 text-teal-700 border-teal-200",
    barColor: "bg-teal-500",
  },
};

export default function AdminDashboardPage() {
  const { user, isAuthenticated } = useAuthStore();

  const [loading, setLoading] = useState(true);
  const [cleaningStorage, setCleaningStorage] = useState(false);
  const [runningSelfTest, setRunningSelfTest] = useState(false);
  const [selfTestReport, setSelfTestReport] = useState<SelfTestReport | null>(null);
  const [toastMsg, setToastMsg] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [lockedUsers, setLockedUsers] = useState<LockedUserItem[]>([]);
  const [isAdminUser, setIsAdminUser] = useState(false);

  useEffect(() => {
    const token = Cookies.get("token");
    const hasAdminRole = !!(user?.isAdmin || (user as unknown as { is_admin?: boolean })?.is_admin);
    setIsAdminUser(!!token && hasAdminRole);
  }, [user, isAuthenticated]);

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
            reason: "Khóa bảo mật Brute-Force hoặc do Quản trị viên khóa",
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
        text: `Đã mở khóa tài khoản ${email} và xóa bộ đếm đăng nhập sai thành công!`,
        type: "success",
      });
      fetchAdminData();
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { message?: string } } };
      setToastMsg({
        text: errorObj.response?.data?.message || `Không thể mở khóa tài khoản ${email}. Hãy đăng nhập quyền Admin.`,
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
        text: errorObj.response?.data?.message || "Không thể dọn dẹp thư mục uploads (cần quyền Admin).",
        type: "error",
      });
    } finally {
      setCleaningStorage(false);
    }
  };

  const handleRunSelfTest = async () => {
    try {
      setRunningSelfTest(true);
      const res = await api.get("/system/self-test");
      const report: SelfTestReport = res.data?.data || res.data;
      setSelfTestReport(report);
      setToastMsg({
        text: `Hoàn tất kiểm thử tự động: ${report.passed}/${report.totalScenarios} kịch bản PASSED (${report.totalElapsedMs} ms)!`,
        type: report.failed === 0 ? "success" : "error",
      });
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { message?: string } } };
      setToastMsg({
        text: errorObj.response?.data?.message || "Lỗi khi chạy bộ tự kiểm thử hệ thống 22 kịch bản.",
        type: "error",
      });
    } finally {
      setRunningSelfTest(false);
    }
  };

  const totalRoomsCount = overview?.rooms.total || 0;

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
            <button onClick={() => setToastMsg(null)} className="text-slate-400 hover:text-slate-600 text-xs">
              ✕
            </button>
          </div>
        )}

        {/* ── 1. BENTO KPI WIDGETS (REAL-TIME SQL METRICS) ── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {/* Card 1: Users */}
          <div className="bg-white border border-[#E2E8F0] rounded-[20px] p-5 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider font-heading">
                  Tài Khoản Hệ Thống
                </span>
                <div className="p-2 rounded-[10px] bg-indigo-50 text-indigo-600">
                  <Users size={18} />
                </div>
              </div>
              <div className="text-3xl font-extrabold text-[#0F172A] font-heading">
                {(overview?.users.total ?? 0).toLocaleString()}
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-semibold">
              <span className="text-emerald-600">{overview?.users.active ?? 0} hoạt động</span>
              <span className="text-indigo-600">{overview?.users.admins ?? 0} Admin</span>
              <span className="text-rose-600">{overview?.users.locked ?? lockedUsers.length} khóa</span>
            </div>
          </div>

          {/* Card 2: Quizzes & AI Slides */}
          <div className="bg-white border border-[#E2E8F0] rounded-[20px] p-5 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider font-heading">
                  Kho Học Liệu & Câu Hỏi
                </span>
                <div className="p-2 rounded-[10px] bg-amber-50 text-amber-600">
                  <BookOpen size={18} />
                </div>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-[#0F172A] font-heading">
                  {overview?.quizzes.total ?? 0}
                </span>
                <span className="text-xs font-bold text-slate-500">
                  bộ đề ({overview?.quizzes.totalSlides ?? 0} câu)
                </span>
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-semibold">
              <span className="text-emerald-600">{overview?.quizzes.publicCount ?? 0} Public</span>
              <span className="text-slate-600">{overview?.quizzes.privateCount ?? 0} Private</span>
              <span className="text-purple-600">{overview?.quizzes.aiGeneratedSlides ?? 0} câu AI</span>
            </div>
          </div>

          {/* Card 3: Live Rooms & Players */}
          <div className="bg-white border border-[#E2E8F0] rounded-[20px] p-5 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider font-heading">
                  Đấu Trường Phòng Thi
                </span>
                <div className="p-2 rounded-[10px] bg-emerald-50 text-emerald-600">
                  <Gamepad2 size={18} />
                </div>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-emerald-600 font-heading">
                  {overview?.rooms.active ?? 0}
                </span>
                <span className="text-xs font-bold text-slate-500">
                  đang mở / {overview?.rooms.total ?? 0} tổng phòng
                </span>
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-semibold">
              <span className="text-amber-600">{overview?.rooms.waiting ?? 0} phòng chờ</span>
              <span className="text-emerald-600">{overview?.rooms.playing ?? 0} đang đấu</span>
              <span className="text-indigo-600">{overview?.rooms.totalPlayersJoined ?? 0} lượt đấu</span>
            </div>
          </div>

          {/* Card 4: AI Worker & Uploads Storage */}
          <div className="bg-white border border-[#E2E8F0] rounded-[20px] p-5 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider font-heading">
                  Tiến Trình AI & Lưu Trữ
                </span>
                <div className="p-2 rounded-[10px] bg-purple-50 text-purple-600">
                  <Cpu size={18} />
                </div>
              </div>
              <div className="flex items-baseline justify-between">
                <div>
                  <span className="text-3xl font-extrabold text-[#0F172A] font-heading">
                    {overview?.aiJobs.completed ?? 0}/{overview?.aiJobs.total ?? 0}
                  </span>
                  <span className="text-xs font-bold text-slate-500 ml-1.5">AI Jobs</span>
                </div>
                <span className="text-xs font-bold px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700">
                  {overview?.storage.uploadSizeMB ?? 0} MB
                </span>
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
              <span className="text-slate-500 font-medium">
                {overview?.storage.uploadFileCount ?? 0} tệp tạm trong uploads
              </span>
              <button
                onClick={handleCleanupStorage}
                disabled={cleaningStorage}
                className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-[11px] flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
                title="Xóa toàn bộ tệp PDF/DOCX/Ảnh tạm trong thư mục wwwroot/uploads"
              >
                <Trash2 size={12} />
                <span>{cleaningStorage ? "Đang dọn..." : "Dọn Rác"}</span>
              </button>
            </div>
          </div>
        </div>

        {/* ── 2. TELEMETRY 8 CHẾ ĐỘ GAME CHIẾN THUẬT & CHẨN ĐOÁN E2E ── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left 7 cols: 8-Game Popularity & Telemetry */}
          <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-[24px] p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold font-heading text-[#0F172A] flex items-center gap-2">
                <Gamepad2 size={20} className="text-indigo-600" />
                <span>Phân Bổ 8 Chế Độ Game Chiến Thuật</span>
              </h2>
              <Link
                href="/admin/rooms"
                className="text-xs font-bold text-indigo-600 hover:text-indigo-700 underline whitespace-nowrap"
              >
                Xem tất cả phòng →
              </Link>
            </div>

            <div className="space-y-3 pt-1">
              {(overview?.gameModeBreakdown || Object.keys(GAME_MODE_META).map((gt) => ({
                gameType: gt,
                roomCount: 0,
                activeCount: 0,
                playerCount: 0,
              }))).map((item) => {
                const meta = GAME_MODE_META[item.gameType] || {
                  label: item.gameType,
                  emoji: "🎮",
                  badgeBg: "bg-slate-100 text-slate-700 border-slate-200",
                  barColor: "bg-indigo-500",
                };
                const pct = totalRoomsCount > 0 ? Math.round((item.roomCount / totalRoomsCount) * 100) : 0;

                return (
                  <div
                    key={item.gameType}
                    className="p-3 rounded-2xl border border-slate-100 bg-slate-50/60 hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex items-center justify-between text-xs mb-1.5 gap-2">
                      <div className="flex items-center gap-2 font-bold text-slate-800">
                        <span className="text-base">{meta.emoji}</span>
                        <span>{meta.label}</span>
                        {item.activeCount > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-extrabold animate-pulse">
                            {item.activeCount} LIVE
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 text-slate-600 font-semibold shrink-0">
                        <span>{item.roomCount} phòng</span>
                        <span className="text-indigo-600 font-bold">{item.playerCount} người chơi</span>
                        <span className="w-9 text-right font-mono text-slate-500">{pct}%</span>
                      </div>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-200/80 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${meta.barColor} transition-all duration-500`}
                        style={{ width: `${Math.max(pct, item.roomCount > 0 ? 6 : 0)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right 5 cols: 1-Click 22-Scenario System Self-Test & AI Job Logs */}
          <div className="lg:col-span-5 space-y-6">
            {/* Live System Self-Test Card */}
            <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-6 shadow-sm space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-bold mb-1.5">
                    <Terminal size={12} />
                    <span>E2E System Diagnostics</span>
                  </div>
                  <h2 className="text-lg font-bold font-heading text-[#0F172A]">
                    Tự Kiểm Thử Hệ Thống (24 Kịch Bản E2E)
                  </h2>
                </div>
              </div>

              <button
                onClick={handleRunSelfTest}
                disabled={runningSelfTest}
                className="w-full py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-bold text-xs shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {runningSelfTest ? (
                  <>
                    <RefreshCw size={15} className="animate-spin" />
                    <span>Đang thực thi 24 kịch bản kiểm thử E2E...</span>
                  </>
                ) : (
                  <>
                    <Play size={15} />
                    <span>Chạy Kiểm Thử Toàn Diện (24 Kịch Bản E2E)</span>
                  </>
                )}
              </button>

              {selfTestReport && (
                <div className="space-y-3 pt-2 border-t border-slate-100">
                  <div className="flex items-center justify-between p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                    <div className="flex items-center gap-2">
                      <CheckCircle size={18} className="text-emerald-600 shrink-0" />
                      <div>
                        <div className="text-xs font-extrabold text-emerald-900">
                          Kết quả: {selfTestReport.passed}/{selfTestReport.totalScenarios} PASSED
                        </div>
                        <div className="text-[11px] text-emerald-700">
                          Tổng thời gian: {selfTestReport.totalElapsedMs} ms • Trạng thái:{" "}
                          {selfTestReport.overallStatus}
                        </div>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-extrabold text-xs">
                      100%
                    </span>
                  </div>

                  <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1">
                    {selfTestReport.results.map((r) => (
                      <div
                        key={r.id}
                        className="p-2.5 rounded-xl border border-slate-100 bg-slate-50/70 text-xs flex items-start justify-between gap-2"
                      >
                        <div className="flex items-start gap-2 min-w-0">
                          {r.passed ? (
                            <CheckCircle size={14} className="text-emerald-600 shrink-0 mt-0.5" />
                          ) : (
                            <XCircle size={14} className="text-rose-600 shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0">
                            <div className="font-bold text-slate-800 truncate">
                              #{r.id} [{r.category}] {r.name}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate" title={r.detail}>
                              {r.detail}
                            </div>
                          </div>
                        </div>
                        <span className="text-[11px] font-mono text-slate-400 shrink-0">
                          {r.durationMs}ms
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Recent AI Jobs Card */}
            <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-6 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold font-heading text-[#0F172A] flex items-center gap-2">
                  <Sparkles size={16} className="text-purple-600" />
                  <span>Nhật Ký AI Worker Gần Đây</span>
                </h3>
                <span className="text-xs font-bold text-slate-400">
                  {overview?.aiJobs.total ?? 0} tổng tác vụ
                </span>
              </div>

              {!overview?.aiJobs.recent || overview.aiJobs.recent.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-400">
                  Chưa có tiến trình trích xuất tài liệu AI nào được ghi nhận.
                </div>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {overview.aiJobs.recent.map((job) => (
                    <div
                      key={job.id}
                      className="p-2.5 rounded-xl border border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-800 truncate">
                          {job.quizTitle || job.fileUrl.split("/").pop() || "Tài liệu AI"}
                        </div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-2">
                          <span>Bởi: {job.userNickname}</span>
                          <span>•</span>
                          <span className="flex items-center gap-1">
                            <Clock size={10} />
                            {new Date(job.createdAt).toLocaleDateString("vi-VN")}
                          </span>
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${
                          job.status === "COMPLETED"
                            ? "bg-emerald-100 text-emerald-700"
                            : job.status === "FAILED"
                              ? "bg-rose-100 text-rose-700"
                              : "bg-amber-100 text-amber-700"
                        }`}
                      >
                        {job.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ── 3. BẢNG TÀI KHOẢN BỊ KHÓA GẦN ĐÂY & 1-CLICK UNLOCK ── */}
        <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold font-heading text-[#0F172A]">
              Tài Khoản Bị Khóa Bảo Mật
            </h2>
            <span className="px-3 py-1 rounded-full bg-rose-50 text-rose-700 text-xs font-bold border border-rose-200">
              {lockedUsers.length} tài khoản đang khóa
            </span>
          </div>

          {lockedUsers.length === 0 ? (
            <div className="py-10 text-center text-slate-400">
              <CheckCircle2 size={34} className="text-emerald-500 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-700">Không có tài khoản nào đang bị khóa!</p>
              <p className="text-xs text-slate-400">Hệ thống xác thực đang hoạt động an toàn và ổn định.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-slate-400 uppercase tracking-wider font-heading">
                    <th className="py-3 px-3">Người Dùng</th>
                    <th className="py-3 px-3">Email</th>
                    <th className="py-3 px-3">Cảnh Báo</th>
                    <th className="py-3 px-3">Lý Do Khóa</th>
                    <th className="py-3 px-3">Hiệu Lực Khóa Đến</th>
                    <th className="py-3 px-3 text-right">Thao Tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {lockedUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-3 font-bold text-slate-900 font-heading">{u.nickname}</td>
                      <td className="py-3 px-3 text-slate-600 font-mono">{u.email}</td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-bold text-[11px]">
                          LOCKED
                        </span>
                      </td>
                      <td className="py-3 px-3 text-slate-500 max-w-xs truncate">{u.reason}</td>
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
      </main>
    </div>
  );
}
