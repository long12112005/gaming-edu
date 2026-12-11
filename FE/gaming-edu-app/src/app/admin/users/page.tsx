"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import Cookies from "js-cookie";
import {
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Users,
  Search,
  Lock,
  Unlock,
  Trash2,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  RefreshCw,
  X,
  UserX,
  Sliders,
  Sparkles,
  BookOpen,
  Gamepad2,
} from "lucide-react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/useAuthStore";
import SiteHeader from "@/components/layout/SiteHeader";
import AdminNavHeader from "@/components/admin/AdminNavHeader";

export interface AdminUserItem {
  id: string;
  email: string;
  nickname: string;
  avatarUrl?: string | null;
  isAdmin: boolean;
  status: "ACTIVE" | "LOCKED" | "DELETED";
  lockedUntil?: string | null;
  createdAt?: string;
  aiGenerationLimit?: number;
  aiUsedToday?: number;
  maxRoomCapacity?: number;
  quizzesCount?: number;
  roomsCount?: number;
}

export default function AdminUsersPage() {
  const { user, isAuthenticated } = useAuthStore();

  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterRole, setFilterRole] = useState<"all" | "admin" | "user">("all");
  const [filterStatus, setFilterStatus] = useState<"all" | "active" | "locked" | "deleted">("all");

  const [toastMsg, setToastMsg] = useState<{ text: string; type: "success" | "error" } | null>(null);

  // Modal Khóa Tài Khoản
  const [lockModal, setLockModal] = useState<{
    isOpen: boolean;
    user: AdminUserItem | null;
    lockMinutes: number;
  }>({
    isOpen: false,
    user: null,
    lockMinutes: 30,
  });

  // Modal Cấu Hình Quota (AI Limit & Max Room Capacity)
  const [quotaModal, setQuotaModal] = useState<{
    isOpen: boolean;
    user: AdminUserItem | null;
    aiGenerationLimit: number;
    maxRoomCapacity: number;
    resetUsedToday: boolean;
  }>({
    isOpen: false,
    user: null,
    aiGenerationLimit: 10,
    maxRoomCapacity: 50,
    resetUsedToday: false,
  });

  // Dialog Xác Nhận Xóa
  const [deleteConfirm, setDeleteConfirm] = useState<{
    isOpen: boolean;
    user: AdminUserItem | null;
  }>({
    isOpen: false,
    user: null,
  });

  const [submitting, setSubmitting] = useState(false);
  const [isAdminUser, setIsAdminUser] = useState(false);

  useEffect(() => {
    const token = Cookies.get("token");
    const hasAdminRole = !!(user?.isAdmin || (user as unknown as { is_admin?: boolean })?.is_admin);
    setIsAdminUser(!!token && hasAdminRole);
  }, [user, isAuthenticated]);

  const fetchUsers = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get("/admin/users?pageSize=100");
      const list = res.data?.data?.items || res.data?.data || res.data;
      if (Array.isArray(list)) {
        setUsers(list);
      } else {
        setUsers([]);
      }
    } catch (err: unknown) {
      console.warn("Lỗi khi tải danh sách người dùng:", err);
      setUsers([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  // 1. Khóa tài khoản (30 phút, 1 ngày, vĩnh viễn)
  const handleLockUser = async () => {
    if (!lockModal.user) return;
    try {
      setSubmitting(true);
      const res = await api.put(
        `/admin/users/${lockModal.user.id}/lock?lockMinutes=${lockModal.lockMinutes}`
      );

      setToastMsg({
        text: res.data?.message || `Đã khóa tài khoản ${lockModal.user.email} thành công!`,
        type: "success",
      });

      setUsers((prev) =>
        prev.map((u) =>
          u.id === lockModal.user?.id
            ? {
                ...u,
                status: "LOCKED",
                lockedUntil: new Date(Date.now() + lockModal.lockMinutes * 60000).toISOString(),
              }
            : u
        )
      );
      setLockModal({ isOpen: false, user: null, lockMinutes: 30 });
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { message?: string } } };
      setToastMsg({
        text: errorObj.response?.data?.message || "Khóa tài khoản thất bại (yêu cầu quyền Admin).",
        type: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  // 2. Mở khóa tài khoản (lockMinutes = 0)
  const handleUnlockUser = async (userItem: AdminUserItem) => {
    try {
      const res = await api.put(`/admin/users/${userItem.id}/lock?lockMinutes=0`);
      setToastMsg({
        text: res.data?.message || `Đã mở khóa tài khoản ${userItem.email}!`,
        type: "success",
      });
      setUsers((prev) =>
        prev.map((u) => (u.id === userItem.id ? { ...u, status: "ACTIVE", lockedUntil: null } : u))
      );
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { message?: string } } };
      setToastMsg({
        text: errorObj.response?.data?.message || "Mở khóa tài khoản thất bại.",
        type: "error",
      });
    }
  };

  // 3. Cấp / Thu hồi quyền Admin (Cách 3: PUT /api/admin/users/{userId}/role)
  const handleToggleAdminRole = async (userItem: AdminUserItem) => {
    const targetAdminState = !userItem.isAdmin;
    try {
      setSubmitting(true);
      const res = await api.put(`/admin/users/${userItem.id}/role`, {
        isAdmin: targetAdminState,
      });

      setToastMsg({
        text:
          res.data?.message ||
          `Đã ${targetAdminState ? "cấp quyền Admin" : "thu hồi quyền Admin"} cho ${userItem.email}!`,
        type: "success",
      });

      setUsers((prev) =>
        prev.map((u) => (u.id === userItem.id ? { ...u, isAdmin: targetAdminState } : u))
      );
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { message?: string } } };
      setToastMsg({
        text:
          errorObj.response?.data?.message ||
          "Không thể thay đổi quyền Quản trị viên. Hãy đăng nhập bằng tài khoản Super Admin.",
        type: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  // 4. Lưu cấu hình hạn mức Quota (PUT /api/admin/users/{userId}/quota)
  const handleSaveQuota = async () => {
    if (!quotaModal.user) return;
    try {
      setSubmitting(true);
      const res = await api.put(`/admin/users/${quotaModal.user.id}/quota`, {
        aiGenerationLimit: quotaModal.aiGenerationLimit,
        maxRoomCapacity: quotaModal.maxRoomCapacity,
        resetUsedToday: quotaModal.resetUsedToday,
      });

      setToastMsg({
        text: res.data?.message || `Đã cập nhật Quota cho ${quotaModal.user.email} thành công!`,
        type: "success",
      });

      setUsers((prev) =>
        prev.map((u) =>
          u.id === quotaModal.user?.id
            ? {
                ...u,
                aiGenerationLimit: quotaModal.aiGenerationLimit,
                maxRoomCapacity: quotaModal.maxRoomCapacity,
                aiUsedToday: quotaModal.resetUsedToday ? 0 : u.aiUsedToday,
              }
            : u
        )
      );
      setQuotaModal({
        isOpen: false,
        user: null,
        aiGenerationLimit: 10,
        maxRoomCapacity: 50,
        resetUsedToday: false,
      });
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { message?: string } } };
      setToastMsg({
        text: errorObj.response?.data?.message || "Cập nhật Quota thất bại.",
        type: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  // 5. Xóa tài khoản
  const handleDeleteUser = async () => {
    if (!deleteConfirm.user) return;
    try {
      setSubmitting(true);
      const res = await api.delete(`/admin/users/${deleteConfirm.user.id}`);
      setToastMsg({
        text: res.data?.message || `Đã vô hiệu hóa tài khoản ${deleteConfirm.user.email}!`,
        type: "success",
      });
      setUsers((prev) =>
        prev.map((u) => (u.id === deleteConfirm.user?.id ? { ...u, status: "DELETED" } : u))
      );
      setDeleteConfirm({ isOpen: false, user: null });
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { message?: string } } };
      setToastMsg({
        text: errorObj.response?.data?.message || "Xóa tài khoản thất bại.",
        type: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const filteredUsers = users.filter((u) => {
    const matchSearch =
      !searchQuery.trim() ||
      u.email.toLowerCase().includes(searchQuery.toLowerCase().trim()) ||
      u.nickname.toLowerCase().includes(searchQuery.toLowerCase().trim());

    const matchRole =
      filterRole === "all" ||
      (filterRole === "admin" && u.isAdmin) ||
      (filterRole === "user" && !u.isAdmin);

    const matchStatus =
      filterStatus === "all" ||
      (filterStatus === "active" && u.status === "ACTIVE") ||
      (filterStatus === "locked" && u.status === "LOCKED") ||
      (filterStatus === "deleted" && u.status === "DELETED");

    return matchSearch && matchRole && matchStatus;
  });

  const adminCount = users.filter((u) => u.isAdmin && u.status !== "DELETED").length;

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col font-sans">
      <SiteHeader />

      <main className="flex-1 pt-24 pb-16 px-4 md:px-8 max-w-7xl mx-auto w-full space-y-6">
        {/* Navigation & Header */}
        <AdminNavHeader
          title="Quản Trị Người Dùng, Phân Quyền & Hạn Mức Quota"
          badge="Phân Quyền & Quota Hệ Thống"
          actionButton={
            <div className="flex items-center gap-2">
              <div className="px-3.5 py-2 bg-amber-50 rounded-xl border border-amber-200 text-amber-800 font-bold text-xs flex items-center gap-1.5">
                <Shield size={15} className="text-amber-600" />
                <span>{adminCount} Admin</span>
              </div>
              <div className="px-3.5 py-2 bg-indigo-50 rounded-xl border border-indigo-200 text-indigo-700 font-bold text-xs flex items-center gap-1.5">
                <Users size={15} />
                <span>Tổng: {users.length} tài khoản</span>
              </div>
            </div>
          }
        />

        {/* Toast thông báo */}
        {toastMsg && (
          <div
            className={`p-4 rounded-2xl border text-sm font-semibold flex items-center justify-between ${
              toastMsg.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                : "bg-rose-50 border-rose-200 text-rose-900"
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
            <button onClick={() => setToastMsg(null)} className="text-slate-400 hover:text-slate-700">
              ✕
            </button>
          </div>
        )}

        {/* Thanh tìm kiếm & Bộ lọc */}
        <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-4 shadow-sm flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
          <div className="relative flex-1">
            <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Tìm theo email hoặc tên hiển thị..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-11 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 text-sm font-medium outline-none focus:border-indigo-500 transition-colors"
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0">
            <select
              value={filterRole}
              onChange={(e) => setFilterRole(e.target.value as "all" | "admin" | "user")}
              aria-label="Chọn vai trò"
              className="px-3 py-2.5 bg-slate-50 border border-[#E2E8F0] rounded-xl text-xs font-bold text-slate-700 outline-none cursor-pointer"
            >
              <option value="all">Vai trò: Tất cả</option>
              <option value="admin">Quản trị viên (Admin)</option>
              <option value="user">Người dùng (Member)</option>
            </select>

            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as "all" | "active" | "locked" | "deleted")}
              aria-label="Chọn trạng thái"
              className="px-3 py-2.5 bg-slate-50 border border-[#E2E8F0] rounded-xl text-xs font-bold text-slate-700 outline-none cursor-pointer"
            >
              <option value="all">Trạng thái: Tất cả</option>
              <option value="active">Hoạt động (ACTIVE)</option>
              <option value="locked">Bị khóa (LOCKED)</option>
              <option value="deleted">Đã xóa (DELETED)</option>
            </select>

            <button
              onClick={fetchUsers}
              className="p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-[#E2E8F0] text-slate-600 transition-colors shrink-0 cursor-pointer"
              title="Tải lại danh sách"
            >
              <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            </button>
          </div>
        </div>

        {/* Bảng Danh Sách Người Dùng */}
        <div className="bg-white border border-[#E2E8F0] rounded-[24px] overflow-hidden shadow-sm">
          {loading ? (
            <div className="p-12 text-center text-slate-500 flex flex-col items-center justify-center">
              <RefreshCw size={30} className="animate-spin mb-3 text-indigo-600" />
              <p className="font-bold text-sm">Đang tải danh sách người dùng...</p>
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="p-12 text-center text-slate-500">
              <UserX size={40} className="mx-auto mb-3 text-slate-300" />
              <p className="font-bold text-base">Không tìm thấy người dùng phù hợp.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-[#E2E8F0] text-[11px] uppercase tracking-wider text-slate-400 font-heading font-bold">
                    <th className="py-4 px-5">Người Dùng</th>
                    <th className="py-4 px-4">Vai Trò</th>
                    <th className="py-4 px-4">Hạn Mức Quota (AI / Phòng)</th>
                    <th className="py-4 px-4">Hoạt Động</th>
                    <th className="py-4 px-4">Trạng Thái</th>
                    <th className="py-4 px-5 text-right">Thao Tác Quản Trị</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {filteredUsers.map((u) => {
                    const aiLimit = u.aiGenerationLimit ?? 10;
                    const aiUsed = u.aiUsedToday ?? 0;
                    const roomCap = u.maxRoomCapacity ?? 50;

                    return (
                      <tr key={u.id} className="hover:bg-slate-50/70 transition-colors">
                        {/* Nickname & Email */}
                        <td className="py-4 px-5">
                          <div className="flex items-center gap-3">
                            <div
                              className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-sm shadow-2xs shrink-0 ${
                                u.isAdmin
                                  ? "bg-amber-100 border border-amber-300 text-amber-800"
                                  : "bg-indigo-50 border border-indigo-200 text-indigo-700"
                              }`}
                            >
                              {u.nickname.charAt(0).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <p className="font-bold text-[#0F172A] font-heading truncate">{u.nickname}</p>
                              <p className="text-xs text-slate-500 font-mono truncate">{u.email}</p>
                            </div>
                          </div>
                        </td>

                        {/* Vai Trò */}
                        <td className="py-4 px-4">
                          {u.isAdmin ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 border border-amber-300 text-amber-900 text-xs font-extrabold">
                              <Shield size={12} className="text-amber-600" /> Admin
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold">
                              Giảng Viên / SV
                            </span>
                          )}
                        </td>

                        {/* Hạn Mức Quota */}
                        <td className="py-4 px-4">
                          <div className="flex items-center gap-2">
                            <div className="text-xs space-y-0.5">
                              <div className="flex items-center gap-1 font-bold text-purple-700">
                                <Sparkles size={12} />
                                <span>
                                  AI: {aiUsed}/{aiLimit} lượt/ngày
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 font-semibold">
                                Phòng tối đa: {roomCap} người
                              </div>
                            </div>
                            <button
                              onClick={() =>
                                setQuotaModal({
                                  isOpen: true,
                                  user: u,
                                  aiGenerationLimit: aiLimit,
                                  maxRoomCapacity: roomCap,
                                  resetUsedToday: false,
                                })
                              }
                              className="p-1.5 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 transition-colors cursor-pointer"
                              title="Chỉnh sửa hạn mức Quota AI & sức chứa phòng"
                            >
                              <Sliders size={13} />
                            </button>
                          </div>
                        </td>

                        {/* Hoạt Động */}
                        <td className="py-4 px-4">
                          <div className="flex items-center gap-3 text-xs text-slate-600 font-semibold">
                            <span className="inline-flex items-center gap-1" title="Số bộ đề đã tạo">
                              <BookOpen size={13} className="text-indigo-500" />
                              {u.quizzesCount ?? 0} đề
                            </span>
                            <span className="inline-flex items-center gap-1" title="Số phòng thi đã tổ chức">
                              <Gamepad2 size={13} className="text-emerald-500" />
                              {u.roomsCount ?? 0} phòng
                            </span>
                          </div>
                        </td>

                        {/* Trạng Thái */}
                        <td className="py-4 px-4">
                          {u.status === "ACTIVE" && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
                              Hoạt Động
                            </span>
                          )}
                          {u.status === "LOCKED" && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                              <Lock size={11} /> Bị Khóa
                            </span>
                          )}
                          {u.status === "DELETED" && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-200 text-slate-600 text-xs font-bold">
                              Đã Xóa
                            </span>
                          )}
                        </td>

                        {/* Thao tác */}
                        <td className="py-4 px-5 text-right">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            {/* Nút Cấp / Thu hồi quyền Admin (Cách 3) */}
                            {u.isAdmin ? (
                              <button
                                onClick={() => handleToggleAdminRole(u)}
                                disabled={submitting || u.status === "DELETED"}
                                className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 font-bold text-xs transition-colors flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                                title="Thu hồi quyền Quản trị viên (về tài khoản thường)"
                              >
                                <ShieldOff size={13} /> Hạ Quyền
                              </button>
                            ) : (
                              <button
                                onClick={() => handleToggleAdminRole(u)}
                                disabled={submitting || u.status === "DELETED"}
                                className="px-2.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-bold text-xs transition-colors flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                                title="Cấp quyền Quản trị viên (Admin) cho tài khoản này"
                              >
                                <ShieldCheck size={13} /> Cấp Admin
                              </button>
                            )}

                            {/* Nút Mở khóa / Khóa */}
                            {u.status === "LOCKED" ? (
                              <button
                                onClick={() => handleUnlockUser(u)}
                                className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition-colors shadow-2xs flex items-center gap-1 cursor-pointer"
                                title="Mở khóa tài khoản"
                              >
                                <Unlock size={13} /> Mở Khóa
                              </button>
                            ) : (
                              <button
                                onClick={() => setLockModal({ isOpen: true, user: u, lockMinutes: 30 })}
                                disabled={u.status === "DELETED"}
                                className="px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold text-xs transition-colors flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                                title="Khóa tài khoản"
                              >
                                <Lock size={13} /> Khóa
                              </button>
                            )}

                            {/* Nút Xóa */}
                            <button
                              onClick={() => setDeleteConfirm({ isOpen: true, user: u })}
                              disabled={u.status === "DELETED"}
                              className="p-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition-colors disabled:opacity-40 cursor-pointer"
                              title="Vô hiệu hóa tài khoản"
                            >
                              <Trash2 size={14} />
                            </button>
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

      {/* ── MODAL 1: CẤU HÌNH HẠN MỨC QUOTA (AI & SỨC CHỨA PHÒNG) ── */}
      {quotaModal.isOpen && quotaModal.user && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-[28px] max-w-md w-full p-7 shadow-2xl font-sans relative">
            <button
              onClick={() =>
                setQuotaModal({
                  isOpen: false,
                  user: null,
                  aiGenerationLimit: 10,
                  maxRoomCapacity: 50,
                  resetUsedToday: false,
                })
              }
              className="absolute top-5 right-5 p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>

            <div className="w-12 h-12 rounded-2xl bg-purple-50 border border-purple-200 flex items-center justify-center text-purple-600 mb-4">
              <Sliders size={24} />
            </div>

            <h2 className="text-xl font-extrabold font-heading text-[#0F172A] mb-1">
              Cấu Hình Hạn Mức Quota
            </h2>
            <p className="text-slate-500 text-xs mb-5">
              Điều chỉnh tài nguyên cho tài khoản <b>{quotaModal.user.nickname}</b> ({quotaModal.user.email}).
            </p>

            <div className="space-y-4">
              {/* Hạn mức AI */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Số Lượt Tạo Đề AI Tối Đa / Ngày
                </label>
                <div className="grid grid-cols-3 gap-2 mb-2">
                  {[
                    { label: "10 (Mặc định)", val: 10 },
                    { label: "50 (Giảng viên)", val: 50 },
                    { label: "200 (Không giới hạn)", val: 200 },
                  ].map((preset) => (
                    <button
                      key={preset.val}
                      type="button"
                      onClick={() =>
                        setQuotaModal((prev) => ({ ...prev, aiGenerationLimit: preset.val }))
                      }
                      className={`py-2 px-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        quotaModal.aiGenerationLimit === preset.val
                          ? "bg-purple-600 text-white border-purple-700"
                          : "bg-slate-50 hover:bg-purple-50 text-slate-700 border-slate-200"
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min={0}
                  max={1000}
                  value={quotaModal.aiGenerationLimit}
                  onChange={(e) =>
                    setQuotaModal((prev) => ({
                      ...prev,
                      aiGenerationLimit: Number(e.target.value) || 0,
                    }))
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-bold text-slate-900 outline-none focus:border-purple-500"
                />
              </div>

              {/* Sức chứa phòng thi */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Sức Chứa Thí Sinh Tối Đa / Phòng Thi
                </label>
                <div className="grid grid-cols-3 gap-2 mb-2">
                  {[
                    { label: "50 (Lớp học)", val: 50 },
                    { label: "150 (Giảng đường)", val: 150 },
                    { label: "500 (Sự kiện)", val: 500 },
                  ].map((preset) => (
                    <button
                      key={preset.val}
                      type="button"
                      onClick={() =>
                        setQuotaModal((prev) => ({ ...prev, maxRoomCapacity: preset.val }))
                      }
                      className={`py-2 px-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        quotaModal.maxRoomCapacity === preset.val
                          ? "bg-indigo-600 text-white border-indigo-700"
                          : "bg-slate-50 hover:bg-indigo-50 text-slate-700 border-slate-200"
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min={5}
                  max={2000}
                  value={quotaModal.maxRoomCapacity}
                  onChange={(e) =>
                    setQuotaModal((prev) => ({
                      ...prev,
                      maxRoomCapacity: Number(e.target.value) || 50,
                    }))
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-bold text-slate-900 outline-none focus:border-indigo-500"
                />
              </div>

              {/* Checkbox Reset lượt dùng hôm nay */}
              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={quotaModal.resetUsedToday}
                  onChange={(e) =>
                    setQuotaModal((prev) => ({ ...prev, resetUsedToday: e.target.checked }))
                  }
                  className="w-4 h-4 rounded text-purple-600"
                />
                <span className="text-xs font-bold text-slate-700">
                  Reset số lượt AI đã dùng hôm nay ({quotaModal.user.aiUsedToday ?? 0} lượt) về 0
                </span>
              </label>

              <div className="pt-3 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    setQuotaModal({
                      isOpen: false,
                      user: null,
                      aiGenerationLimit: 10,
                      maxRoomCapacity: 50,
                      resetUsedToday: false,
                    })
                  }
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors cursor-pointer"
                >
                  Hủy Bỏ
                </button>
                <button
                  type="button"
                  onClick={handleSaveQuota}
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-sm transition-all disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? "Đang Lưu..." : "Lưu Cấu Hình Quota"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL 2: KHÓA TÀI KHOẢN (30 PHÚT, 1 NGÀY, VĨNH VIỄN) ── */}
      {lockModal.isOpen && lockModal.user && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-[28px] max-w-md w-full p-7 shadow-2xl font-sans relative">
            <button
              onClick={() => setLockModal({ isOpen: false, user: null, lockMinutes: 30 })}
              className="absolute top-5 right-5 p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>

            <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700 mb-4">
              <Lock size={24} />
            </div>

            <h2 className="text-xl font-extrabold font-heading text-[#0F172A] mb-1">
              Khóa Phiên Tài Khoản
            </h2>
            <p className="text-slate-600 text-xs mb-5">
              Tài khoản <b>{lockModal.user.email}</b> sẽ bị ngắt kết nối ngay lập tức và không thể đăng nhập trong thời gian chỉ định.
            </p>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Thời Gian Khóa
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: "30 Phút", minutes: 30 },
                    { label: "1 Ngày (24h)", minutes: 1440 },
                    { label: "Vĩnh Viễn", minutes: 525600 },
                  ].map((item) => (
                    <button
                      key={item.minutes}
                      type="button"
                      onClick={() => setLockModal((prev) => ({ ...prev, lockMinutes: item.minutes }))}
                      className={`p-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        lockModal.lockMinutes === item.minutes
                          ? "bg-amber-600 text-white border-amber-700 shadow-sm"
                          : "bg-slate-50 hover:bg-amber-50 text-slate-800 border-slate-200"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-3 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setLockModal({ isOpen: false, user: null, lockMinutes: 30 })}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors cursor-pointer"
                >
                  Hủy Bỏ
                </button>
                <button
                  type="button"
                  onClick={handleLockUser}
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-sm transition-all disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? "Đang Khóa..." : "Xác Nhận Khóa"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL 3: XÁC NHẬN XÓA TÀI KHOẢN ── */}
      {deleteConfirm.isOpen && deleteConfirm.user && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-[28px] max-w-md w-full p-7 shadow-2xl font-sans">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 mb-4">
              <AlertTriangle size={24} />
            </div>

            <h3 className="text-xl font-extrabold font-heading text-[#0F172A] mb-2">
              Vô Hiệu Hóa Tài Khoản?
            </h3>
            <p className="text-slate-600 text-xs mb-6 leading-relaxed">
              Bạn có chắc chắn muốn vô hiệu hóa tài khoản <b>{deleteConfirm.user.email}</b> (
              {deleteConfirm.user.nickname})? Tài khoản sẽ chuyển sang trạng thái <b>DELETED</b> và phiên đăng nhập hiện tại sẽ bị hủy ngay lập tức.
            </p>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteConfirm({ isOpen: false, user: null })}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors cursor-pointer"
              >
                Hủy Bỏ
              </button>
              <button
                type="button"
                onClick={handleDeleteUser}
                disabled={submitting}
                className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-sm transition-all disabled:opacity-60 cursor-pointer"
              >
                {submitting ? "Đang Xử Lý..." : "Xác Nhận Vô Hiệu Hóa"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
