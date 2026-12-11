"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import Cookies from "js-cookie";
import {
  BookOpen,
  Search,
  Trash2,
  Eye,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  X,
  Sparkles,
  ShieldAlert,
  Globe,
  Lock,
  RotateCcw,
  Gamepad2,
} from "lucide-react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/useAuthStore";
import SiteHeader from "@/components/layout/SiteHeader";
import AdminNavHeader from "@/components/admin/AdminNavHeader";

interface AdminQuizItem {
  id: string;
  title: string;
  topic?: string | null;
  coverImageUrl?: string | null;
  isPublic: boolean;
  isDeleted: boolean;
  slideCount: number;
  aiSlideCount: number;
  roomsCount: number;
  creatorId: string;
  creatorNickname: string;
  creatorEmail: string;
  createdAt: string;
  updatedAt: string;
}

export default function AdminQuizzesPage() {
  const { user, isAuthenticated } = useAuthStore();
  const [isAdminUser, setIsAdminUser] = useState(false);

  const [quizzes, setQuizzes] = useState<AdminQuizItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTopic, setSelectedTopic] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "PUBLIC" | "PRIVATE" | "DELETED">("ALL");

  const [toastMsg, setToastMsg] = useState<{ text: string; type: "success" | "error" } | null>(null);

  // Modal Xóa Bộ Đề
  const [deleteConfirm, setDeleteConfirm] = useState<{
    isOpen: boolean;
    quiz: AdminQuizItem | null;
  }>({
    isOpen: false,
    quiz: null,
  });
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  useEffect(() => {
    const token = Cookies.get("token");
    const hasAdminRole = !!(user?.isAdmin || (user as unknown as { is_admin?: boolean })?.is_admin);
    setIsAdminUser(!!token && hasAdminRole);
  }, [user, isAuthenticated]);

  const fetchQuizzes = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get("/admin/quizzes?pageSize=200");
      const list = res.data?.data?.items || res.data?.data || [];
      if (Array.isArray(list)) {
        setQuizzes(list);
      } else {
        setQuizzes([]);
      }
    } catch (err: unknown) {
      console.warn("Lỗi khi tải danh sách bộ đề cho admin:", err);
      setQuizzes([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchQuizzes();
  }, [fetchQuizzes]);

  const availableTopics = useMemo(() => {
    const set = new Set<string>();
    quizzes.forEach((q) => {
      if (q.topic) set.add(q.topic);
    });
    return Array.from(set);
  }, [quizzes]);

  const counts = useMemo(() => {
    return {
      all: quizzes.length,
      publicCount: quizzes.filter((q) => !q.isDeleted && q.isPublic).length,
      privateCount: quizzes.filter((q) => !q.isDeleted && !q.isPublic).length,
      deletedCount: quizzes.filter((q) => q.isDeleted).length,
    };
  }, [quizzes]);

  const filteredQuizzes = useMemo(() => {
    return quizzes.filter((q) => {
      const term = searchQuery.trim().toLowerCase();
      const matchSearch =
        !term ||
        q.title.toLowerCase().includes(term) ||
        (q.topic && q.topic.toLowerCase().includes(term)) ||
        q.creatorNickname.toLowerCase().includes(term) ||
        q.creatorEmail.toLowerCase().includes(term);

      const matchTopic =
        selectedTopic === "ALL" ||
        (q.topic && q.topic.toUpperCase() === selectedTopic.toUpperCase());

      const matchStatus =
        statusFilter === "ALL" ||
        (statusFilter === "PUBLIC" && !q.isDeleted && q.isPublic) ||
        (statusFilter === "PRIVATE" && !q.isDeleted && !q.isPublic) ||
        (statusFilter === "DELETED" && q.isDeleted);

      return matchSearch && matchTopic && matchStatus;
    });
  }, [quizzes, searchQuery, selectedTopic, statusFilter]);

  // 1. Chuyển đổi trạng thái Public / Private
  const handleToggleVisibility = async (quiz: AdminQuizItem) => {
    try {
      setSubmittingId(quiz.id);
      const nextPublic = !quiz.isPublic;
      const res = await api.put(`/admin/quizzes/${quiz.id}/visibility`, {
        isPublic: nextPublic,
      });

      setQuizzes((prev) =>
        prev.map((q) => (q.id === quiz.id ? { ...q, isPublic: nextPublic } : q))
      );
      setToastMsg({
        text:
          res.data?.message ||
          `Đã chuyển bộ đề "${quiz.title}" sang ${nextPublic ? "Công khai" : "Riêng tư"}!`,
        type: "success",
      });
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { message?: string } } };
      setToastMsg({
        text:
          errorObj.response?.data?.message ||
          "Không thể đổi chế độ hiển thị (yêu cầu đăng nhập tài khoản Admin).",
        type: "error",
      });
    } finally {
      setSubmittingId(null);
    }
  };

  // 2. Khôi phục bộ đề đã xóa mềm (Undo Soft-Delete)
  const handleRestoreQuiz = async (quiz: AdminQuizItem) => {
    try {
      setSubmittingId(quiz.id);
      const res = await api.put(`/admin/quizzes/${quiz.id}/restore`);
      setQuizzes((prev) =>
        prev.map((q) => (q.id === quiz.id ? { ...q, isDeleted: false } : q))
      );
      setToastMsg({
        text: res.data?.message || `Đã khôi phục bộ đề "${quiz.title}" thành công!`,
        type: "success",
      });
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { message?: string } } };
      setToastMsg({
        text: errorObj.response?.data?.message || "Không thể khôi phục bộ đề này.",
        type: "error",
      });
    } finally {
      setSubmittingId(null);
    }
  };

  // 3. Xóa mềm bộ đề (Admin Override Delete)
  const handleDeleteQuiz = async () => {
    if (!deleteConfirm.quiz) return;
    try {
      setSubmittingId(deleteConfirm.quiz.id);
      const res = await api.delete(`/admin/quizzes/${deleteConfirm.quiz.id}`);
      setQuizzes((prev) =>
        prev.map((q) =>
          q.id === deleteConfirm.quiz?.id ? { ...q, isDeleted: true, isPublic: false } : q
        )
      );
      setToastMsg({
        text: res.data?.message || `Đã gỡ bỏ bộ đề "${deleteConfirm.quiz.title}" khỏi hệ thống!`,
        type: "success",
      });
      setDeleteConfirm({ isOpen: false, quiz: null });
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { message?: string } } };
      setToastMsg({
        text:
          errorObj.response?.data?.message ||
          "Không thể gỡ bỏ bộ đề này (yêu cầu đăng nhập tài khoản Admin).",
        type: "error",
      });
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col font-sans">
      <SiteHeader />

      <main className="flex-1 pt-24 pb-16 px-4 md:px-8 max-w-7xl mx-auto w-full space-y-6">
        {/* Navigation & Header */}
        <AdminNavHeader
          title="Kiểm Duyệt Kho Học Liệu & Khôi Phục Dữ Liệu"
          badge="Kiểm Duyệt Học Liệu Toàn Hệ Thống"
          actionButton={
            <Link
              href="/quiz/create"
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-heading font-bold text-xs shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <span>+ Tạo Bộ Đề Mới</span>
            </Link>
          }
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

        {/* ── TAB LỌC TRẠNG THÁI NHANH ── */}
        <div className="flex items-center gap-2 flex-wrap">
          {[
            { key: "ALL", label: `Tất Cả (${counts.all})` },
            { key: "PUBLIC", label: `Công Khai (${counts.publicCount})` },
            { key: "PRIVATE", label: `Riêng Tư (${counts.privateCount})` },
            { key: "DELETED", label: `Thùng Rác / Đã Xóa (${counts.deletedCount})` },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setStatusFilter(tab.key as "ALL" | "PUBLIC" | "PRIVATE" | "DELETED")}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                statusFilter === tab.key
                  ? tab.key === "DELETED"
                    ? "bg-rose-600 text-white shadow-xs"
                    : "bg-indigo-600 text-white shadow-xs"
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
              placeholder="Tìm theo tiêu đề bộ đề, chủ đề hoặc tên/email tác giả..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-11 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 text-xs sm:text-sm font-medium outline-none focus:border-indigo-500 focus:bg-white transition-all"
            />
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <select
              value={selectedTopic}
              onChange={(e) => setSelectedTopic(e.target.value)}
              aria-label="Lọc theo chủ đề"
              className="px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none cursor-pointer"
            >
              <option value="ALL">Chủ đề: Tất cả</option>
              {availableTopics.map((topic) => (
                <option key={topic} value={topic}>
                  {topic}
                </option>
              ))}
            </select>

            <button
              onClick={fetchQuizzes}
              className="p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600 transition-colors shrink-0 cursor-pointer"
              title="Làm mới danh sách"
            >
              <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            </button>
          </div>
        </div>

        {/* ── BẢNG DANH SÁCH BỘ ĐỀ ── */}
        <div className="bg-white border border-[#E2E8F0] rounded-[24px] overflow-hidden shadow-xs">
          {loading ? (
            <div className="p-14 text-center text-slate-500 flex flex-col items-center justify-center">
              <RefreshCw size={32} className="animate-spin mb-3 text-indigo-600" />
              <p className="font-bold text-sm">Đang tải toàn bộ học liệu hệ thống...</p>
            </div>
          ) : filteredQuizzes.length === 0 ? (
            <div className="p-14 text-center text-slate-400">
              <BookOpen size={44} className="mx-auto mb-3 text-slate-300" />
              <p className="font-bold text-base text-slate-700">Không tìm thấy bộ đề nào phù hợp!</p>
              <p className="text-xs text-slate-400 mt-1">Hãy thử tìm với từ khóa hoặc chuyển tab bộ lọc.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-[#E2E8F0] text-[11px] uppercase tracking-wider text-slate-400 font-heading font-bold">
                    <th className="py-4 px-5">Bộ Đề Học Liệu</th>
                    <th className="py-4 px-4">Chủ Đề</th>
                    <th className="py-4 px-4">Tác Giả</th>
                    <th className="py-4 px-4">Câu Hỏi / AI</th>
                    <th className="py-4 px-4">Trạng Thái</th>
                    <th className="py-4 px-4">Phòng Đã Mở</th>
                    <th className="py-4 px-5 text-right">Thao Tác Quản Trị</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {filteredQuizzes.map((quiz) => (
                    <tr
                      key={quiz.id}
                      className={`hover:bg-slate-50/70 transition-colors ${
                        quiz.isDeleted ? "bg-rose-50/30" : ""
                      }`}
                    >
                      {/* Tiêu đề */}
                      <td className="py-4 px-5">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-10 h-10 rounded-xl border flex items-center justify-center font-black shrink-0 ${
                              quiz.isDeleted
                                ? "bg-rose-50 border-rose-200 text-rose-600"
                                : "bg-indigo-50 border-indigo-100 text-indigo-600"
                            }`}
                          >
                            📚
                          </div>
                          <div className="min-w-0">
                            <h4 className="font-heading font-extrabold text-slate-900 text-sm truncate max-w-xs">
                              {quiz.title}
                            </h4>
                            <span className="text-[11px] text-slate-400 font-mono">
                              {new Date(quiz.createdAt).toLocaleDateString("vi-VN")}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Chủ đề */}
                      <td className="py-4 px-4">
                        <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200/80 text-xs font-bold">
                          {quiz.topic || "Tổng Hợp"}
                        </span>
                      </td>

                      {/* Tác giả */}
                      <td className="py-4 px-4">
                        <div className="text-xs font-bold text-slate-800">{quiz.creatorNickname}</div>
                        <div className="text-[11px] text-slate-400 font-mono truncate max-w-[160px]">
                          {quiz.creatorEmail}
                        </div>
                      </td>

                      {/* Số câu hỏi & AI */}
                      <td className="py-4 px-4">
                        <div className="text-xs font-bold text-slate-800">{quiz.slideCount} câu hỏi</div>
                        {quiz.aiSlideCount > 0 && (
                          <div className="text-[11px] text-purple-600 font-bold flex items-center gap-1">
                            <Sparkles size={11} />
                            <span>{quiz.aiSlideCount} câu AI</span>
                          </div>
                        )}
                      </td>

                      {/* Trạng thái */}
                      <td className="py-4 px-4">
                        {quiz.isDeleted ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-100 border border-rose-300 text-rose-800 text-xs font-bold">
                            Đã Xóa Mềm
                          </span>
                        ) : quiz.isPublic ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
                            <Globe size={11} /> Công Khai
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-600 text-xs font-bold">
                            <Lock size={11} /> Riêng Tư
                          </span>
                        )}
                      </td>

                      {/* Số phòng đã tổ chức */}
                      <td className="py-4 px-4 font-bold text-slate-700 text-xs">
                        <span className="inline-flex items-center gap-1">
                          <Gamepad2 size={13} className="text-emerald-600" />
                          {quiz.roomsCount} phòng
                        </span>
                      </td>

                      {/* Thao tác */}
                      <td className="py-4 px-5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link
                            href={`/quiz/${quiz.id}`}
                            className="p-2 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200 transition-colors"
                            title="Xem chi tiết câu hỏi trong bộ đề"
                          >
                            <Eye size={14} />
                          </Link>

                          {quiz.isDeleted ? (
                            <button
                              onClick={() => handleRestoreQuiz(quiz)}
                              disabled={submittingId === quiz.id}
                              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              title="Khôi phục bộ đề đã xóa mềm"
                            >
                              <RotateCcw size={13} />
                              <span>Khôi Phục</span>
                            </button>
                          ) : (
                            <>
                              <button
                                onClick={() => handleToggleVisibility(quiz)}
                                disabled={submittingId === quiz.id}
                                className={`px-2.5 py-1.5 rounded-xl border font-bold text-xs transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                                  quiz.isPublic
                                    ? "bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300"
                                    : "bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200"
                                }`}
                                title={
                                  quiz.isPublic
                                    ? "Ẩn bộ đề khỏi thư viện Cộng đồng (chuyển về Riêng tư)"
                                    : "Duyệt xuất bản lên thư viện Cộng đồng (Công khai)"
                                }
                              >
                                {quiz.isPublic ? (
                                  <>
                                    <Lock size={12} />
                                    <span>Ẩn Private</span>
                                  </>
                                ) : (
                                  <>
                                    <Globe size={12} />
                                    <span>Duyệt Public</span>
                                  </>
                                )}
                              </button>

                              <button
                                onClick={() => setDeleteConfirm({ isOpen: true, quiz })}
                                disabled={submittingId === quiz.id}
                                className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition-colors cursor-pointer disabled:opacity-50"
                                title="Gỡ bỏ bộ đề khỏi hệ thống (Soft-Delete)"
                              >
                                <Trash2 size={14} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {/* ── MODAL XÁC NHẬN GỠ BỎ BỘ ĐỀ ── */}
      {deleteConfirm.isOpen && deleteConfirm.quiz && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white rounded-[28px] max-w-md w-full p-6 shadow-2xl relative border border-slate-200">
            <button
              onClick={() => setDeleteConfirm({ isOpen: false, quiz: null })}
              className="absolute top-5 right-5 p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>

            <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mb-4">
              <Trash2 size={24} />
            </div>

            <h3 className="text-xl font-heading font-extrabold text-slate-900 mb-2">
              Gỡ Bỏ Bộ Đề Khỏi Hệ Thống?
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 mb-6 leading-relaxed">
              Bộ đề{" "}
              <strong className="text-slate-900 font-bold">
                &ldquo;{deleteConfirm.quiz.title}&rdquo;
              </strong>{" "}
              của tác giả <b>{deleteConfirm.quiz.creatorNickname}</b> sẽ bị chuyển vào{" "}
              <b>Thùng Rác (Soft-Delete)</b> và ẩn khỏi thư viện cộng đồng. Bạn vẫn có thể khôi phục lại bất cứ lúc nào.
            </p>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setDeleteConfirm({ isOpen: false, quiz: null })}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs font-heading transition-colors cursor-pointer"
              >
                Hủy Bỏ
              </button>
              <button
                type="button"
                disabled={submittingId === deleteConfirm.quiz.id}
                onClick={handleDeleteQuiz}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs font-heading shadow-sm transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {submittingId === deleteConfirm.quiz.id ? "Đang gỡ bỏ..." : "Xác Nhận Gỡ Bỏ"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
