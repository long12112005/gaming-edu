"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Lock, LogIn, UserPlus, X, ShieldCheck } from "lucide-react";
import { useAuthModalStore } from "@/store/useAuthModalStore";

export default function AuthRequiredModal() {
  const router = useRouter();
  const { isOpen, featureName, redirectUrl, closeAuthPrompt } = useAuthModalStore();

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeAuthPrompt();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, closeAuthPrompt]);

  if (!isOpen) return null;

  const buildAuthUrl = (mode: "login" | "register") => {
    const params = new URLSearchParams();
    params.set("mode", mode);
    if (featureName) params.set("reason", featureName);
    if (redirectUrl && !redirectUrl.startsWith("/auth")) {
      params.set("redirect", redirectUrl);
    }
    return `/auth?${params.toString()}`;
  };

  const handleGoToAuth = (mode: "login" | "register") => {
    const target = buildAuthUrl(mode);
    closeAuthPrompt();
    router.push(target);
  };

  return (
    <div
      className="fixed inset-0 z-[100] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
      onClick={closeAuthPrompt}
    >
      <div
        className="bg-white rounded-[28px] border border-slate-200 shadow-2xl max-w-md w-full p-6 sm:p-7 text-center relative overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-indigo-600 via-purple-600 to-amber-500" />

        <button
          type="button"
          onClick={closeAuthPrompt}
          className="absolute top-4 right-4 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer"
          aria-label="Đóng thông báo"
        >
          <X size={16} />
        </button>

        <div className="w-16 h-16 rounded-2xl bg-indigo-50 border border-indigo-200/80 text-indigo-600 flex items-center justify-center mx-auto mb-4 shadow-xs">
          <Lock size={28} />
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-black uppercase tracking-wider mb-2.5">
          <ShieldCheck size={13} className="text-amber-600" />
          <span>Yêu Cầu Đăng Nhập</span>
        </div>

        <h3 className="font-heading font-black text-xl sm:text-2xl text-slate-900 mb-2">
          Vui lòng đăng nhập để tiếp tục
        </h3>

        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed mb-6">
          Bạn cần đăng nhập tài khoản Gaming Edu để{" "}
          <strong className="text-indigo-700 font-bold">{featureName}</strong>.
        </p>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => handleGoToAuth("login")}
            className="w-full py-3.5 px-4 rounded-2xl bg-[#4C49E8] hover:bg-[#3E3BD4] text-white font-heading font-black text-sm shadow-md shadow-indigo-600/20 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogIn size={17} />
            <span>Đăng Nhập Ngay</span>
          </button>

          <button
            type="button"
            onClick={() => handleGoToAuth("register")}
            className="w-full py-3 px-4 rounded-2xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 font-heading font-bold text-xs sm:text-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <UserPlus size={16} />
            <span>Chưa có tài khoản? Đăng Ký Miễn Phí</span>
          </button>

          <button
            type="button"
            onClick={closeAuthPrompt}
            className="w-full py-2 text-xs font-semibold text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
          >
            Để sau
          </button>
        </div>
      </div>
    </div>
  );
}
