"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  MessageCircle,
  X,
  Send,
  ThumbsUp,
  Pin,
  CheckCircle,
  EyeOff,
  CornerDownRight,
  Crown,
  Reply,
} from "lucide-react";
import { QAQuestion } from "@/hooks/useQAHub";

interface RoomQAChatDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  role: "host" | "player";
  questions: QAQuestion[];
  currentPlayerId?: string | null;
  currentNickname?: string;
  currentAvatarUrl?: string;
  errorMessage?: string | null;
  onAskQuestion?: (
    playerId: string | null | undefined,
    content: string,
    nickname?: string,
    avatarUrl?: string
  ) => Promise<void> | void;
  onSendHostMessage?: (content: string) => Promise<void> | void;
  onReplyQuestion?: (questionId: string, replyContent: string) => Promise<void> | void;
  onUpvote?: (questionId: string) => Promise<void> | void;
  onPin?: (questionId: string, isPinned: boolean) => Promise<void> | void;
  onResolve?: (questionId: string) => Promise<void> | void;
  onHide?: (questionId: string) => Promise<void> | void;
}

function formatTime(iso?: string | null): string {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

export default function RoomQAChatDrawer({
  isOpen,
  onClose,
  role,
  questions,
  currentPlayerId,
  currentNickname,
  currentAvatarUrl,
  errorMessage,
  onAskQuestion,
  onSendHostMessage,
  onReplyQuestion,
  onUpvote,
  onPin,
  onResolve,
  onHide,
}: RoomQAChatDrawerProps) {
  const [inputText, setInputText] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [replyTarget, setReplyTarget] = useState<QAQuestion | null>(null);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        listEndRef.current?.scrollIntoView({ behavior: "smooth" });
        inputRef.current?.focus();
      }, 80);
    }
  }, [isOpen, questions.length]);

  useEffect(() => {
    if (replyTarget) {
      inputRef.current?.focus();
    }
  }, [replyTarget]);

  if (!isOpen) return null;

  const pinnedItem = questions.find((q) => q.isPinned);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanText = inputText.trim();
    if (!cleanText) {
      setLocalError("Vui lòng nhập nội dung tin nhắn trước khi gửi.");
      return;
    }
    setLocalError(null);
    setSending(true);
    try {
      if (role === "host") {
        if (replyTarget && onReplyQuestion) {
          await onReplyQuestion(replyTarget.id, cleanText);
          setReplyTarget(null);
        } else if (onSendHostMessage) {
          await onSendHostMessage(cleanText);
        }
      } else if (onAskQuestion) {
        await onAskQuestion(currentPlayerId, cleanText, currentNickname, currentAvatarUrl);
      }
      setInputText("");
    } catch (err: any) {
      setLocalError(err?.message || "Không thể gửi tin nhắn. Vui lòng thử lại.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[90] flex justify-end bg-slate-950/35 backdrop-blur-[2px] font-sans select-text">
      {/* Vùng bấm bên ngoài để đóng nhanh */}
      <div className="flex-1" onClick={onClose} />

      {/* Khung Chat & Hỏi Đáp trượt bên phải */}
      <div className="w-full sm:w-[430px] h-full bg-white border-l-4 border-teal-200 shadow-2xl flex flex-col animate-in slide-in-from-right duration-200">
        {/* 1. Header */}
        <div className="px-5 py-4 border-b border-slate-200 bg-gradient-to-r from-teal-50/90 via-emerald-50/50 to-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 bg-teal-600 rounded-xl flex items-center justify-center text-white shadow-sm shrink-0">
              <MessageCircle size={20} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-black text-base sm:text-lg text-slate-900 truncate">
                  Hộp Thoại Hỏi Đáp
                </h3>
                <span className="px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 text-[11px] font-black">
                  {questions.length}
                </span>
              </div>
              <p className="text-[11px] font-semibold text-slate-500 truncate">
                {role === "host"
                  ? "Nhắn tin cho cả phòng hoặc bấm Trả lời từng câu hỏi"
                  : "Đặt câu hỏi trực tiếp và xem phản hồi từ Chủ phòng"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl hover:bg-slate-100 flex items-center justify-center text-slate-500 hover:text-slate-800 transition-colors cursor-pointer shrink-0"
            title="Đóng hộp thoại"
          >
            <X size={18} />
          </button>
        </div>

        {/* 2. Tin nhắn được ghim nổi bật ở đầu (nếu có) */}
        {pinnedItem && (
          <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 flex items-start justify-between gap-2 shrink-0">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[11px] font-black text-amber-800 uppercase tracking-wide">
                <Pin size={12} className="fill-amber-500 text-amber-700 shrink-0" />
                <span>Đang ghim ({pinnedItem.playerNickname})</span>
              </div>
              <p className="text-xs font-bold text-slate-800 line-clamp-2 mt-0.5">
                {pinnedItem.content}
              </p>
              {pinnedItem.hostReply && (
                <p className="text-[11px] font-semibold text-teal-800 line-clamp-1 mt-0.5">
                  ↳ Chủ phòng: {pinnedItem.hostReply}
                </p>
              )}
            </div>
            {role === "host" && onPin && (
              <button
                type="button"
                onClick={() => onPin(pinnedItem.id, false)}
                className="text-[11px] font-black text-amber-800 hover:text-amber-950 px-2 py-1 rounded-lg bg-amber-200/70 hover:bg-amber-300/70 shrink-0 cursor-pointer"
              >
                Bỏ ghim
              </button>
            )}
          </div>
        )}

        {/* 3. Luồng tin nhắn & câu hỏi thời gian thực */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-[#F8FAFC]">
          {questions.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-6 py-12">
              <div className="w-16 h-16 rounded-2xl bg-teal-50 border-2 border-dashed border-teal-200 text-teal-500 flex items-center justify-center mb-3">
                <MessageCircle size={28} />
              </div>
              <p className="font-black text-sm text-slate-700">
                Chưa có tin nhắn hỏi đáp nào
              </p>
              <p className="text-xs font-medium text-slate-400 mt-1 leading-relaxed">
                {role === "host"
                  ? "Bạn có thể gửi lời chào / hướng dẫn cho cả phòng ở khung chat bên dưới, hoặc chờ người tham gia đặt câu hỏi."
                  : "Hãy nhập câu hỏi vào khung chat bên dưới để gửi trực tiếp cho Chủ phòng nhé!"}
              </p>
            </div>
          ) : (
            questions.map((q) => {
              const isHostMsg = q.senderRole === "HOST";
              const isOwnPlayerMsg =
                !isHostMsg &&
                Boolean(
                  currentPlayerId &&
                    q.playerId &&
                    String(currentPlayerId).toLowerCase() === String(q.playerId).toLowerCase()
                );

              const fallbackAvatar = `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(
                q.playerNickname || "user"
              )}`;

              return (
                <div
                  key={q.id}
                  className={`rounded-2xl p-3.5 border-2 transition-all ${
                    q.isPinned
                      ? "bg-amber-50/90 border-amber-300 shadow-sm"
                      : isHostMsg
                      ? "bg-gradient-to-br from-violet-50 via-indigo-50/80 to-white border-violet-200 shadow-sm"
                      : isOwnPlayerMsg
                      ? "bg-teal-50/70 border-teal-200 shadow-xs"
                      : "bg-white border-slate-200/80 shadow-xs"
                  }`}
                >
                  {/* Dòng thông tin người gửi */}
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <img
                        src={q.playerAvatar || fallbackAvatar}
                        alt={q.playerNickname}
                        className={`w-7 h-7 rounded-lg bg-white p-0.5 object-contain border shrink-0 ${
                          isHostMsg ? "border-violet-300" : "border-slate-200"
                        }`}
                      />
                      <span
                        className={`font-black text-xs truncate ${
                          isHostMsg ? "text-violet-900" : "text-slate-800"
                        }`}
                      >
                        {q.playerNickname}
                        {isOwnPlayerMsg && (
                          <span className="text-teal-600 font-extrabold ml-1">(Bạn)</span>
                        )}
                      </span>

                      {isHostMsg && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-violet-600 text-white text-[10px] font-black uppercase tracking-wider shrink-0">
                          <Crown size={10} /> Chủ Phòng
                        </span>
                      )}

                      {q.isPinned && (
                        <span className="px-1.5 py-0.5 rounded-md bg-amber-300/80 text-amber-950 text-[10px] font-black shrink-0">
                          📌 Ghim
                        </span>
                      )}

                      {!isHostMsg && q.isResolved && (
                        <span className="px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-black shrink-0">
                          ✓ Đã giải đáp
                        </span>
                      )}
                    </div>

                    <span className="text-[10px] font-semibold text-slate-400 shrink-0">
                      {formatTime(q.createdAt)}
                    </span>
                  </div>

                  {/* Nội dung tin nhắn / câu hỏi */}
                  <p className="text-sm font-semibold text-slate-900 whitespace-pre-wrap break-words leading-relaxed">
                    {q.content}
                  </p>

                  {/* Khung hiển thị câu trả lời của Chủ phòng (nếu đã trả lời trực tiếp câu hỏi này) */}
                  {q.hostReply && (
                    <div className="mt-2.5 p-3 rounded-xl bg-violet-50/90 border border-violet-200 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-[11px] font-black text-violet-800">
                          <CornerDownRight size={12} className="text-violet-600" />
                          <Crown size={11} className="text-amber-500" />
                          <span>Phản hồi từ Chủ phòng</span>
                        </span>
                        {q.repliedAt && (
                          <span className="text-[10px] font-semibold text-violet-400">
                            {formatTime(q.repliedAt)}
                          </span>
                        )}
                      </div>
                      <p className="text-xs sm:text-sm font-bold text-violet-950 whitespace-pre-wrap break-words leading-relaxed">
                        {q.hostReply}
                      </p>
                    </div>
                  )}

                  {/* Thanh tương tác bên dưới tin nhắn */}
                  <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                    {!isHostMsg ? (
                      <button
                        type="button"
                        onClick={() => onUpvote && onUpvote(q.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-teal-50 text-slate-700 hover:text-teal-700 border border-slate-200/80 text-[11px] font-bold transition-colors cursor-pointer"
                        title="Đồng tình / Đẩy câu hỏi lên"
                      >
                        <ThumbsUp size={12} />
                        <span>{q.upvotes}</span>
                      </button>
                    ) : (
                      <span className="text-[11px] font-semibold text-violet-500">
                        Thông báo phòng chơi
                      </span>
                    )}

                    {role === "host" && (
                      <div className="flex items-center gap-1.5 text-[11px] font-bold ml-auto">
                        {!isHostMsg && onReplyQuestion && (
                          <button
                            type="button"
                            onClick={() => setReplyTarget(q)}
                            className={`px-2.5 py-1 rounded-lg border flex items-center gap-1 transition-colors cursor-pointer ${
                              replyTarget?.id === q.id
                                ? "bg-violet-600 border-violet-700 text-white"
                                : "bg-violet-50 hover:bg-violet-100 border-violet-200 text-violet-700"
                            }`}
                          >
                            <Reply size={12} />
                            <span>{q.hostReply ? "Sửa trả lời" : "Trả lời"}</span>
                          </button>
                        )}

                        {onPin && (
                          <button
                            type="button"
                            onClick={() => onPin(q.id, !q.isPinned)}
                            className={`px-2 py-1 rounded-lg border flex items-center gap-1 transition-colors cursor-pointer ${
                              q.isPinned
                                ? "bg-amber-400 border-amber-600 text-amber-950"
                                : "bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700"
                            }`}
                          >
                            <Pin size={11} />
                            <span>{q.isPinned ? "Bỏ ghim" : "Ghim"}</span>
                          </button>
                        )}

                        {!isHostMsg && !q.isResolved && onResolve && (
                          <button
                            type="button"
                            onClick={() => onResolve(q.id)}
                            className="px-2 py-1 rounded-lg border bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-700 flex items-center gap-1 transition-colors cursor-pointer"
                            title="Đánh dấu đã giải đáp"
                          >
                            <CheckCircle size={11} />
                          </button>
                        )}

                        {onHide && (
                          <button
                            type="button"
                            onClick={() => onHide(q.id)}
                            className="px-2 py-1 rounded-lg border bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-600 flex items-center gap-1 transition-colors cursor-pointer"
                            title="Ẩn tin nhắn này"
                          >
                            <EyeOff size={11} />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
          <div ref={listEndRef} />
        </div>

        {/* 4. Khung nhập Chat chuẩn cho CẢ Chủ phòng VÀ Người tham gia */}
        <div className="border-t-2 border-slate-200 bg-white p-3.5 shrink-0 space-y-2">
          {/* Thanh báo đang trả lời câu hỏi cụ thể (dành cho Host) */}
          {role === "host" && replyTarget && (
            <div className="px-3 py-2 rounded-xl bg-violet-50 border border-violet-200 flex items-start justify-between gap-2 animate-in fade-in">
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-black text-violet-700 flex items-center gap-1">
                  <Reply size={12} />
                  <span>Đang trả lời {replyTarget.playerNickname}:</span>
                </div>
                <p className="text-xs font-medium text-slate-600 truncate mt-0.5">
                  &ldquo;{replyTarget.content}&rdquo;
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReplyTarget(null)}
                className="p-1 rounded-lg hover:bg-violet-100 text-violet-600 shrink-0 cursor-pointer"
                title="Hủy trả lời riêng (chuyển về nhắn chung cả phòng)"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {(localError || errorMessage) && (
            <div className="px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
              {localError || errorMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <input
              ref={inputRef}
              type="text"
              value={inputText}
              onChange={(e) => {
                setInputText(e.target.value);
                if (localError) setLocalError(null);
              }}
              maxLength={800}
              placeholder={
                role === "host"
                  ? replyTarget
                    ? `Nhập câu trả lời cho ${replyTarget.playerNickname}...`
                    : "Nhập tin nhắn hoặc giải đáp gửi cả phòng..."
                  : "Nhập câu hỏi gửi Chủ phòng..."
              }
              className="flex-1 h-11 px-3.5 bg-slate-50 border-2 border-slate-200 rounded-xl text-sm font-semibold text-slate-900 placeholder:text-slate-400 outline-none focus:bg-white focus:border-teal-500 transition-all"
            />
            <button
              type="submit"
              disabled={sending || !inputText.trim()}
              className={`h-11 px-4 rounded-xl font-black text-sm text-white shadow-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0 ${
                role === "host" && replyTarget
                  ? "bg-violet-600 hover:bg-violet-500"
                  : "bg-teal-600 hover:bg-teal-500"
              }`}
            >
              <Send size={15} />
              <span>{role === "host" && replyTarget ? "Trả lời" : "Gửi"}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
