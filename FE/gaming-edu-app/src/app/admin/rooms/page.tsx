"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import Cookies from "js-cookie";
import {
  Gamepad2,
  Search,
  Eye,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Users,
  Radio,
  ExternalLink,
  ShieldAlert,
  FileSpreadsheet,
  PowerOff,
  CheckCircle,
  Clock,
} from "lucide-react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/useAuthStore";
import SiteHeader from "@/components/layout/SiteHeader";
import AdminNavHeader from "@/components/admin/AdminNavHeader";

interface AdminRoomItem {
  id: string;
  pinCode: string;
  quizId: string;
  quizTitle: string;
  hostId: string;
  hostNickname: string;
  hostEmail: string;
  mode: string;
  gameType: string;
  status: "WAITING" | "PLAYING" | "FINISHED";
  isEarlyFinished: boolean;
  playersCount: number;
  createdAt: string;
  startTime?: string | null;
  endTime?: string | null;
}

const GAME_TYPE_LABELS: Record<string, { label: string; emoji: string; badge: string }> = {
  CLASSIC: {
    label: "Phòng Thường / Giải Đấu",
    emoji: "🎮",
    badge: "bg-violet-50 text-violet-700 border-violet-200",
  },
  NAVAL_WAR: {
    label: "Đại Hải Chiến",
    emoji: "🚢",
    badge: "bg-sky-50 text-sky-700 border-sky-200",
  },
  HEX_CONQUEST: {
    label: "Chiếm Đóng Lục Giác",
    emoji: "⬢",
    badge: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  TOWER_DEFENSE: {
    label: "Thủ Thành Tri Thức",
    emoji: "🏰",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  DRAGON_BOAT: {
    label: "Đua Thuyền Rồng",
    emoji: "🐉",
    badge: "bg-amber-50 text-amber-700 border-amber-200",
  },
  RUNAWAY_TRAIN: {
    label: "Chuyến Tàu Tốc Hành",
    emoji: "🚂",
    badge: "bg-orange-50 text-orange-700 border-orange-200",
  },
  ARTILLERY_DUEL: {
    label: "Pháo Đài Đối Kháng",
    emoji: "🎯",
    badge: "bg-rose-50 text-rose-700 border-rose-200",
  },
  EDU_AMONG_US: {
    label: "Truy Tìm Kẻ Giả Mạo",
    emoji: "🕵️",
    badge: "bg-purple-50 text-purple-700 border-purple-200",
  },
  QUIZ_BOMBERMAN: {
    label: "Đặt Bom Chiến Thuật",
    emoji: "💣",
    badge: "bg-teal-50 text-teal-700 border-teal-200",
  },
};

function getHostManageUrl(room: { id: string; pinCode: string; gameType?: string | null }) {
  const gt = (room.gameType || "CLASSIC").toUpperCase();
  if (gt === "NAVAL_WAR") return `/rooms/${room.pinCode}/naval`;
  if (
    [
      "HEX_CONQUEST",
      "TOWER_DEFENSE",
      "DRAGON_BOAT",
      "RUNAWAY_TRAIN",
      "ARTILLERY_DUEL",
      "EDU_AMONG_US",
      "QUIZ_BOMBERMAN",
    ].includes(gt)
  ) {
    return `/rooms/${room.pinCode}/multi-game?game=${encodeURIComponent(gt)}`;
  }
  return `/host/${room.id}`;
}

export default function AdminRoomsPage() {
  const { user, isAuthenticated } = useAuthStore();
  const [isAdminUser, setIsAdminUser] = useState(false);

  const [rooms, setRooms] = useState<AdminRoomItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "PLAYING" | "WAITING" | "FINISHED">("ALL");
  const [gameTypeFilter, setGameTypeFilter] = useState("ALL");
  const [modeFilter, setModeFilter] = useState("ALL");

  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<{ text: string; type: "success" | "error" } | null>(null);

  useEffect(() => {
    const token = Cookies.get("token");
    const hasAdminRole = !!(user?.isAdmin || (user as unknown as { is_admin?: boolean })?.is_admin);
    setIsAdminUser(!!token && hasAdminRole);
  }, [user, isAuthenticated]);

  const fetchRooms = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get("/admin/rooms?pageSize=150");
      const list = res.data?.data?.items || res.data?.data || [];
      if (Array.isArray(list)) {
        setRooms(list);
      } else {
        setRooms([]);
      }
    } catch (err: unknown) {
      console.warn("Lỗi khi tải danh sách phòng chơi toàn hệ thống:", err);
      setRooms([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRooms();
  }, [fetchRooms]);

  const counts = useMemo(() => {
    return {
      all: rooms.length,
      playing: rooms.filter((r) => r.status === "PLAYING").length,
      waiting: rooms.filter((r) => r.status === "WAITING").length,
      finished: rooms.filter((r) => r.status === "FINISHED").length,
    };
  }, [rooms]);

  const filteredRooms = useMemo(() => {
    return rooms.filter((r) => {
      const term = searchQuery.trim().toLowerCase();
      const matchSearch =
        !term ||
        r.pinCode.toLowerCase().includes(term) ||
        r.quizTitle.toLowerCase().includes(term) ||
        r.hostNickname.toLowerCase().includes(term) ||
        r.hostEmail.toLowerCase().includes(term);

      const matchStatus = statusFilter === "ALL" || r.status === statusFilter;
      const matchGameType =
        gameTypeFilter === "ALL" ||
        (r.gameType || "CLASSIC").toUpperCase() === gameTypeFilter.toUpperCase();
      const matchMode =
        modeFilter === "ALL" || r.mode.toUpperCase() === modeFilter.toUpperCase();

      return matchSearch && matchStatus && matchGameType && matchMode;
    });
  }, [rooms, searchQuery, statusFilter, gameTypeFilter, modeFilter]);

  // 1. Cưỡng chế đóng phòng thi bị treo (POST /api/admin/rooms/{id}/force-close)
  const handleForceCloseRoom = async (room: AdminRoomItem) => {
    try {
      setSubmittingId(room.id);
      const res = await api.post(`/admin/rooms/${room.id}/force-close`);
      setRooms((prev) =>
        prev.map((r) =>
          r.id === room.id
            ? { ...r, status: "FINISHED", isEarlyFinished: true, endTime: new Date().toISOString() }
            : r
        )
      );
      setToastMsg({
        text: res.data?.message || `Đã cưỡng chế đóng phòng PIN ${room.pinCode} thành công!`,
        type: "success",
      });
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { message?: string } } };
      setToastMsg({
        text:
          errorObj.response?.data?.message ||
          "Không thể đóng phòng thi (yêu cầu đăng nhập tài khoản Admin).",
        type: "error",
      });
    } finally {
      setSubmittingId(null);
    }
  };

  // 2. Xuất bảng điểm Excel (.xlsx) cho bất kỳ phòng nào (GET /api/admin/rooms/{id}/export)
  const handleExportExcel = async (room: AdminRoomItem) => {
    try {
      setExportingId(room.id);
      const res = await api.get(`/admin/rooms/${room.id}/export`, {
        responseType: "blob",
      });

      const blob = new Blob([res.data], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Room_${room.pinCode}_Report.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);

      setToastMsg({
        text: `Đã tải xuống bảng điểm Excel phòng PIN ${room.pinCode}!`,
        type: "success",
      });
    } catch {
      setToastMsg({
        text: `Không thể xuất tệp Excel cho phòng PIN ${room.pinCode}.`,
        type: "error",
      });
    } finally {
      setExportingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col font-sans">
      <SiteHeader />

      <main className="flex-1 pt-24 pb-16 px-4 md:px-8 max-w-7xl mx-auto w-full space-y-6">
        {/* Navigation & Header */}
        <AdminNavHeader
          title="Giám Sát & Điều Hành Đấu Trường Toàn Hệ Thống"
          badge="Điều Hành Phòng Thi Thời Gian Thực"
        />

        {/* Toast thông báo */}
        {toastMsg && (
          <div
            className={`p-4 rounded-2xl border text-sm font-semibold flex items-center justify-between shadow-xs ${
              toastMsg.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-rose-50 border-rose-200 text-rose-800"
            }`}
          >
            <div className="flex items-center gap-2">
              {toastMsg.type === "success" ? (
                <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle size={18} className="text-rose-600 shrink-0" />
              )}
              <span>{toastMsg.text}</span>
            </div>
            <button
              onClick={() => setToastMsg(null)}
              className="text-slate-400 hover:text-slate-600 text-xs font-bold"
            >
              ✕
            </button>
          </div>
        )}

        {/* ── TAB TRẠNG THÁI NHANH ── */}
        <div className="flex items-center gap-2 flex-wrap">
          {[
            { key: "ALL", label: `Tất Cả Phòng (${counts.all})` },
            { key: "PLAYING", label: `Đang Thi Đấu (${counts.playing})` },
            { key: "WAITING", label: `Phòng Chờ (${counts.waiting})` },
            { key: "FINISHED", label: `Đã Kết Thúc (${counts.finished})` },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setStatusFilter(tab.key as "ALL" | "PLAYING" | "WAITING" | "FINISHED")}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                statusFilter === tab.key
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "bg-white text-slate-600 hover:bg-slate-50 border border-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* ── BỘ LỌC & TÌM KIẾM ── */}
        <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-5 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Tìm theo mã PIN, tên bộ đề hoặc tên/email Giảng viên Host..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-11 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 text-xs sm:text-sm font-medium outline-none focus:border-indigo-500 focus:bg-white transition-all"
            />
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Lọc theo 8 chế độ game chiến thuật */}
            <select
              value={gameTypeFilter}
              onChange={(e) => setGameTypeFilter(e.target.value)}
              aria-label="Lọc theo chế độ game"
              className="px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none cursor-pointer"
            >
              <option value="ALL">Game Engine: Tất cả 8 Game</option>
              {Object.entries(GAME_TYPE_LABELS).map(([key, meta]) => (
                <option key={key} value={key}>
                  {meta.emoji} {meta.label}
                </option>
              ))}
            </select>

            {/* Lọc theo hình thức phòng */}
            <select
              value={modeFilter}
              onChange={(e) => setModeFilter(e.target.value)}
              aria-label="Lọc theo hình thức phòng"
              className="px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none cursor-pointer"
            >
              <option value="ALL">Hình thức: Tất cả</option>
              <option value="HOST_PACED">Phòng Trực Tiếp (Host-Paced)</option>
              <option value="ASYNC_TOURNAMENT">Phòng Giải Đấu (Tournament)</option>
            </select>

            <button
              onClick={fetchRooms}
              className="p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600 transition-colors shrink-0 cursor-pointer"
              title="Làm mới danh sách"
            >
              <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            </button>
          </div>
        </div>

        {/* ── BẢNG DANH SÁCH PHÒNG CHƠI TOÀN HỆ THỐNG ── */}
        <div className="bg-white border border-[#E2E8F0] rounded-[24px] overflow-hidden shadow-xs">
          {loading ? (
            <div className="p-14 text-center text-slate-500 flex flex-col items-center justify-center">
              <RefreshCw size={32} className="animate-spin mb-3 text-indigo-600" />
              <p className="font-bold text-sm">Đang tải danh sách phòng thi toàn hệ thống...</p>
            </div>
          ) : filteredRooms.length === 0 ? (
            <div className="p-14 text-center text-slate-400">
              <Gamepad2 size={44} className="mx-auto mb-3 text-slate-300" />
              <p className="font-bold text-base text-slate-700">
                Không tìm thấy phòng thi nào khớp bộ lọc!
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Hãy thử đổi bộ lọc trạng thái hoặc chế độ game chiến thuật.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-[#E2E8F0] text-[11px] uppercase tracking-wider text-slate-400 font-heading font-bold">
                    <th className="py-4 px-5">Mã PIN</th>
                    <th className="py-4 px-4">Bộ Đề & Giảng Viên Host</th>
                    <th className="py-4 px-4">Chế Độ Game (8 Engines)</th>
                    <th className="py-4 px-4">Thí Sinh</th>
                    <th className="py-4 px-4">Trạng Thái</th>
                    <th className="py-4 px-4">Thời Gian</th>
                    <th className="py-4 px-5 text-right">Thao Tác Quản Trị</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {filteredRooms.map((room) => {
                    const gameMeta = GAME_TYPE_LABELS[room.gameType] || {
                      label: room.gameType || "Phòng Thường",
                      emoji: "🎮",
                      badge: "bg-slate-100 text-slate-700 border-slate-200",
                    };
                    const isActive = room.status === "PLAYING" || room.status === "WAITING";

                    return (
                      <tr key={room.id} className="hover:bg-slate-50/70 transition-colors">
                        {/* Mã PIN */}
                        <td className="py-4 px-5">
                          <span className="font-mono font-black text-indigo-600 bg-indigo-50 border border-indigo-200/80 px-2.5 py-1 rounded-lg text-sm">
                            {room.pinCode}
                          </span>
                        </td>

                        {/* Bộ đề & Host */}
                        <td className="py-4 px-4">
                          <div className="font-heading font-extrabold text-slate-900 text-sm truncate max-w-xs">
                            {room.quizTitle}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            Host: <b className="text-slate-700">{room.hostNickname}</b>{" "}
                            {room.hostEmail && (
                              <span className="font-mono text-[11px] text-slate-400">
                                ({room.hostEmail})
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Chế độ Game */}
                        <td className="py-4 px-4">
                          <div className="flex flex-col items-start gap-1">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg border text-xs font-bold ${gameMeta.badge}`}
                            >
                              <span>{gameMeta.emoji}</span>
                              <span>{gameMeta.label}</span>
                            </span>
                            <span className="text-[11px] text-slate-400 font-semibold">
                              {room.mode === "ASYNC_TOURNAMENT"
                                ? "Giải Đấu Tự Do (Tournament)"
                                : "Trực Tiếp (Host-Paced)"}
                            </span>
                          </div>
                        </td>

                        {/* Số lượng thí sinh */}
                        <td className="py-4 px-4">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
                            <Users size={14} className="text-indigo-500" />
                            <span>{room.playersCount} người</span>
                          </span>
                        </td>

                        {/* Trạng thái */}
                        <td className="py-4 px-4">
                          {room.status === "PLAYING" && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-extrabold">
                              <Radio size={11} className="animate-pulse text-emerald-500" />
                              Đang Thi Đấu
                            </span>
                          )}
                          {room.status === "WAITING" && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-xs font-bold">
                              <Clock size={11} className="text-amber-600" />
                              Phòng Chờ
                            </span>
                          )}
                          {room.status === "FINISHED" && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-600 text-xs font-bold">
                              <CheckCircle size={11} className="text-slate-500" />
                              Đã Kết Thúc
                            </span>
                          )}
                        </td>

                        {/* Thời gian tạo */}
                        <td className="py-4 px-4 text-xs text-slate-500">
                          <div>{new Date(room.createdAt).toLocaleDateString("vi-VN")}</div>
                          <div className="text-[11px] text-slate-400">
                            {new Date(room.createdAt).toLocaleTimeString("vi-VN")}
                          </div>
                        </td>

                        {/* Thao tác */}
                        <td className="py-4 px-5 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {/* Xuất Excel (.xlsx) */}
                            <button
                              onClick={() => handleExportExcel(room)}
                              disabled={exportingId === room.id}
                              className="px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold text-xs transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              title="Tải xuống bảng điểm Excel (.xlsx)"
                            >
                              <FileSpreadsheet size={13} />
                              <span>{exportingId === room.id ? "..." : "Excel"}</span>
                            </button>

                            {/* Xem báo cáo chi tiết */}
                            <Link
                              href={`/reports/${room.id}`}
                              className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors flex items-center gap-1"
                              title="Xem báo cáo phân tích phòng thi"
                            >
                              <Eye size={13} />
                              <span>Báo Cáo</span>
                            </Link>

                            {/* Vào lại giao diện quản lý phòng của Chủ phòng (nếu đang mở) */}
                            {isActive && (
                              <Link
                                href={getHostManageUrl(room)}
                                className="px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs transition-colors flex items-center gap-1 shadow-xs"
                                title="Mở giao diện quản lý phòng của Chủ phòng"
                              >
                                <Gamepad2 size={13} />
                                <span>Quản Lý</span>
                              </Link>
                            )}

                            {/* Cưỡng chế đóng phòng (nếu đang mở) */}
                            {isActive && (
                              <button
                                onClick={() => handleForceCloseRoom(room)}
                                disabled={submittingId === room.id}
                                className="px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                title="Đóng phòng ngay lập tức và giải tán toàn bộ người chơi qua SignalR"
                              >
                                <PowerOff size={13} />
                                <span>{submittingId === room.id ? "Đang đóng..." : "Đóng Phòng"}</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
