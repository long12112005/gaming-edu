"use client";

import React, { useState } from "react";
import { Check, Sparkles, User, ArrowRight, LogOut } from "lucide-react";
import { GUEST_AVATAR_PRESETS } from "@/lib/guestSession";

interface GuestRoomSetupModalProps {
  pinCode: string;
  quizTitle?: string;
  gameModeLabel?: string;
  initialNickname?: string;
  initialAvatarUrl?: string;
  submitLabel?: string;
  onConfirm: (profile: { nickname: string; avatarUrl: string }) => void;
  onCancel?: () => void;
}

export default function GuestRoomSetupModal({
  pinCode,
  quizTitle,
  gameModeLabel,
  initialNickname = "",
  initialAvatarUrl,
  submitLabel = "Vào Phòng Ngay",
  onConfirm,
  onCancel,
}: GuestRoomSetupModalProps) {
  const [nickname, setNickname] = useState(initialNickname);
  const [selectedAvatar, setSelectedAvatar] = useState(
    initialAvatarUrl || GUEST_AVATAR_PRESETS[0].url
  );
  const [error, setError] = useState("");

  const activePreset =
    GUEST_AVATAR_PRESETS.find((item) => item.url === selectedAvatar) ||
    GUEST_AVATAR_PRESETS[0];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = nickname.trim();
    if (!cleanName) {
      setError("Vui lòng nhập tên hiển thị của bạn trước khi vào phòng!");
      return;
    }
    if (cleanName.length > 30) {
      setError("Tên hiển thị tối đa 30 ký tự.");
      return;
    }
    setError("");
    onConfirm({
      nickname: cleanName,
      avatarUrl: selectedAvatar,
    });
  };

  return (
    <div className="min-h-screen w-full bg-[#F4F6FB] text-slate-900 flex items-center justify-center p-4 font-sans relative overflow-y-auto">
      <div className="fixed top-0 left-1/4 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="fixed bottom-0 right-1/4 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="relative z-10 w-full max-w-xl bg-white rounded-[32px] border-2 border-slate-200/90 shadow-2xl p-6 sm:p-8 space-y-6 animate-in fade-in zoom-in-95 duration-200">
        {/* Header thông tin phòng */}
        <div className="text-center space-y-2">
          <div className="inline-flex flex-wrap items-center justify-center gap-2">
            <span className="px-3.5 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-black tracking-wider uppercase">
              PIN: {pinCode}
            </span>
            {gameModeLabel && (
              <span className="px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
                {gameModeLabel}
              </span>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Chọn Icon & Tên Hiển Thị
          </h1>
          <p className="text-xs sm:text-sm font-semibold text-slate-500">
            {quizTitle
              ? `Bộ đề: ${quizTitle}`
              : "Chọn nhân vật đại diện và nhập tên của bạn để hiển thị trong phòng chơi"}
          </p>
        </div>

        {/* Thẻ xem trước nhân vật của bạn */}
        <div className="flex items-center gap-4 p-4 rounded-2xl bg-gradient-to-r from-indigo-50/80 via-violet-50/60 to-amber-50/60 border-2 border-indigo-100">
          <div className="relative shrink-0">
            <img
              src={selectedAvatar}
              alt={activePreset.label}
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white border-4 border-indigo-300 shadow-md object-cover p-1"
            />
            <span className="absolute -bottom-1.5 -right-1.5 w-6 h-6 rounded-full bg-emerald-500 border-2 border-white text-white flex items-center justify-center shadow">
              <Sparkles size={12} />
            </span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-black uppercase tracking-wider text-indigo-600">
              Xem trước trong phòng
            </div>
            <div className="text-lg sm:text-xl font-black text-slate-900 truncate mt-0.5">
              {nickname.trim() || "Tên của bạn..."}
            </div>
            <div className="text-xs font-semibold text-slate-500">
              Icon: {activePreset.label}
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Lưới chọn 16 Icon đại diện */}
          <div className="space-y-2.5">
            <label className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center justify-between">
              <span>1. Chọn Icon Đại Diện Của Bạn</span>
              <span className="text-[11px] font-semibold text-indigo-600">
                {GUEST_AVATAR_PRESETS.length} nhân vật
              </span>
            </label>

            <div className="grid grid-cols-4 sm:grid-cols-8 gap-2.5 p-3 rounded-2xl bg-slate-50 border border-slate-200/80 max-h-52 overflow-y-auto">
              {GUEST_AVATAR_PRESETS.map((avatar) => {
                const isSelected = selectedAvatar === avatar.url;
                return (
                  <button
                    key={avatar.id}
                    type="button"
                    onClick={() => setSelectedAvatar(avatar.url)}
                    title={avatar.label}
                    className={`relative aspect-square rounded-2xl p-1.5 transition-all flex items-center justify-center cursor-pointer ${
                      isSelected
                        ? "bg-indigo-100 border-2 border-indigo-600 ring-2 ring-indigo-300 scale-105 shadow-md"
                        : "bg-white hover:bg-indigo-50/60 border border-slate-200 hover:border-indigo-300"
                    }`}
                  >
                    <img
                      src={avatar.url}
                      alt={avatar.label}
                      className="w-full h-full object-contain"
                    />
                    {isSelected && (
                      <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center shadow">
                        <Check size={11} className="stroke-[3]" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Ô nhập tên hiển thị */}
          <div className="space-y-2">
            <label
              htmlFor="guest-room-nickname"
              className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5"
            >
              <User size={14} className="text-amber-500" />
              <span>2. Nhập Tên Hiển Thị Của Bạn</span>
            </label>
            <input
              id="guest-room-nickname"
              type="text"
              value={nickname}
              onChange={(e) => {
                setNickname(e.target.value);
                if (error) setError("");
              }}
              maxLength={30}
              placeholder="VD: Minh Anh, Tuấn Kiệt, Nhóm 1..."
              autoFocus
              className="w-full h-14 px-4 bg-slate-50 border-2 border-slate-200 rounded-2xl text-center font-black text-lg text-slate-900 placeholder:text-slate-400 placeholder:font-semibold outline-none focus:bg-white focus:border-indigo-600 focus:ring-4 focus:ring-indigo-100 transition-all"
            />
          </div>

          {error && (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs sm:text-sm font-bold text-center">
              {error}
            </div>
          )}

          {/* Nút hành động */}
          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="order-2 sm:order-1 px-5 h-14 rounded-2xl border-2 border-slate-200 hover:bg-slate-100 text-slate-700 font-black text-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <LogOut size={17} />
                <span>Thoát</span>
              </button>
            )}

            <button
              type="submit"
              className="order-1 sm:order-2 flex-1 h-14 rounded-2xl bg-gradient-to-r from-indigo-600 via-violet-600 to-indigo-600 hover:from-indigo-500 hover:to-violet-500 text-white font-black text-base sm:text-lg shadow-lg shadow-indigo-500/25 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>{submitLabel}</span>
              <ArrowRight size={20} />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
