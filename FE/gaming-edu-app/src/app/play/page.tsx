"use client";

import { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Compass, Key } from "lucide-react";
import SiteHeader from "@/components/layout/SiteHeader";
import { resolveRoomByPinOrId } from "@/lib/guestSession";

function PlayJoinForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [pin, setPin] = useState(searchParams.get("pin") || "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!pin.trim()) {
      setError("Vui lòng nhập Mã PIN hoặc ID phòng chơi");
      return;
    }

    setLoading(true);
    try {
      const { targetPath } = await resolveRoomByPinOrId(pin);
      router.push(targetPath);
    } catch (err: any) {
      setError(
        err.response?.data?.message ||
          err?.message ||
          "Không tìm thấy phòng chơi với Mã PIN / ID này"
      );
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6FB] text-slate-900 flex flex-col font-sans relative overflow-hidden">
      <div className="fixed top-0 left-1/4 w-96 h-96 bg-indigo-500/5 rounded-full blur-3xl pointer-events-none" />
      <div className="fixed bottom-0 right-1/4 w-96 h-96 bg-purple-500/5 rounded-full blur-3xl pointer-events-none" />

      <SiteHeader />

      <div className="flex-1 flex items-center justify-center p-4 pt-20 relative z-10 font-sans">
        <div className="w-full max-w-md">
          <div className="flex flex-col items-center justify-center mb-8 gap-3 text-center">
            <div className="w-16 h-16 rounded-2xl bg-indigo-50 border-2 border-indigo-200 flex items-center justify-center text-indigo-600 shadow-sm">
              <Compass size={32} />
            </div>
            <h1 className="text-3xl font-black font-heading text-slate-900 tracking-tight">
              Tham Gia Phòng Chơi
            </h1>
            <p className="text-sm font-semibold text-slate-500">
              Nhập Mã PIN hoặc ID phòng để vào ngay — không cần đăng nhập tài khoản
            </p>
          </div>

          <div className="bg-white rounded-[32px] p-8 border border-slate-200/90 shadow-2xl">
            <form onSubmit={handleJoin} className="space-y-5">
              {error && (
                <div className="p-3.5 bg-rose-50 text-rose-700 text-sm font-bold rounded-2xl text-center border border-rose-200">
                  {error}
                </div>
              )}

              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <Key size={14} className="text-amber-500" /> Mã PIN Hoặc ID Phòng
                </label>
                <input
                  type="text"
                  placeholder="VD: 170472"
                  value={pin}
                  onChange={(e) => {
                    setPin(e.target.value);
                    if (error) setError("");
                  }}
                  maxLength={120}
                  className="w-full text-center font-black text-2xl tracking-[0.15em] h-16 px-3 bg-slate-50 border-2 border-slate-200 rounded-2xl text-slate-900 placeholder-slate-400 outline-none focus:border-indigo-500 focus:bg-white focus:shadow-md transition-all"
                  autoFocus
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-14 mt-2 bg-gradient-to-r from-amber-400 via-amber-300 to-yellow-400 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-black text-lg rounded-2xl shadow-md active:scale-95 transition-all disabled:opacity-60 disabled:cursor-not-allowed uppercase tracking-wider flex items-center justify-center gap-2 font-heading cursor-pointer"
              >
                {loading ? "Đang Tìm Phòng..." : "Tiếp Tục Vào Phòng"}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function PlayJoinPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F4F6FB] flex items-center justify-center text-indigo-600 font-sans text-xl animate-pulse">
          Đang kết nối phòng chơi...
        </div>
      }
    >
      <PlayJoinForm />
    </Suspense>
  );
}
