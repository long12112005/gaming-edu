"use client";

import { useState, useEffect, useRef, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Users,
  Sparkles,
  ArrowRight,
  Anchor,
  Loader2,
  AlertCircle,
} from "lucide-react";
import SiteHeader from "@/components/layout/SiteHeader";
import Footer from "@/components/layout/Footer";
import CreateRoomModal from "@/components/modals/CreateRoomModal";
import NavalRulesModal from "@/components/modals/NavalRulesModal";
import GameModesSection from "@/components/home/GameModesSection";
import QuizGallerySection from "@/components/home/QuizGallerySection";
import { useAuthModalStore, isUserLoggedIn } from "@/store/useAuthModalStore";

function HomeContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const openCreateRoomParam = searchParams.get("openCreateRoom");
  const selectedQuizParam = searchParams.get("selectedQuiz");

  const { openAuthPrompt } = useAuthModalStore();
  const pinInputRef = useRef<HTMLInputElement>(null);

  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState("");
  const [isJoining, setIsJoining] = useState(false);
  const [isCreateRoomOpen, setIsCreateRoomOpen] = useState(false);
  const [isRulesModalOpen, setIsRulesModalOpen] = useState(false);
  const [createRoomMode, setCreateRoomMode] = useState<"HOST_PACED" | "ASYNC_TOURNAMENT">("HOST_PACED");
  const [createRoomTheme, setCreateRoomTheme] = useState<string>("CLASSIC");
  const [selectedQuizForRoom, setSelectedQuizForRoom] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (openCreateRoomParam === "true") {
      if (typeof window !== "undefined") {
        window.history.replaceState({}, "", window.location.pathname);
      }
      if (!isUserLoggedIn()) {
        const redirectTarget = selectedQuizParam
          ? `/?openCreateRoom=true&selectedQuiz=${encodeURIComponent(selectedQuizParam)}`
          : "/?openCreateRoom=true";
        openAuthPrompt("tạo phòng chơi", redirectTarget);
        return;
      }
      if (selectedQuizParam) {
        setSelectedQuizForRoom(selectedQuizParam);
      }
      setIsCreateRoomOpen(true);
    }
  }, [openCreateRoomParam, selectedQuizParam, openAuthPrompt]);

  useEffect(() => {
    const onCustomOpenRoom = () => {
      if (!isUserLoggedIn()) {
        openAuthPrompt("tạo phòng chơi", "/?openCreateRoom=true");
        return;
      }
      setCreateRoomMode("HOST_PACED");
      setCreateRoomTheme("CLASSIC");
      setSelectedQuizForRoom(undefined);
      setIsCreateRoomOpen(true);
    };
    window.addEventListener("gamingedu:open-create-room", onCustomOpenRoom);
    return () => window.removeEventListener("gamingedu:open-create-room", onCustomOpenRoom);
  }, [openAuthPrompt]);

  const formatPin = (value: string) => {
    const digits = value.replace(/\D/g, "").slice(0, 6);
    if (digits.length <= 3) return digits;
    return digits.slice(0, 3) + " - " + digits.slice(3);
  };

  const handleJoinByPin = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setPinError("");
    const cleanPin = pin.replace(/\D/g, "");

    if (!isUserLoggedIn()) {
      openAuthPrompt(
        "tham gia phòng chơi",
        cleanPin.length >= 4 ? `/play/${cleanPin}` : "/play"
      );
      return;
    }

    if (cleanPin.length < 4) {
      setPinError("Vui lòng nhập mã PIN phòng (4–6 chữ số) trước khi bấm Vào Chơi.");
      pinInputRef.current?.focus();
      return;
    }

    setIsJoining(true);
    try {
      const { api } = await import("@/lib/api");
      const res = await api.get(`/rooms/pin/${cleanPin}`);
      const room = res.data?.data;
      const roomTheme = String(room?.gameType || room?.theme || room?.gameModeTheme || "CLASSIC").toUpperCase();
      const multiGames = [
        "HEX_CONQUEST",
        "TOWER_DEFENSE",
        "DRAGON_BOAT",
        "RUNAWAY_TRAIN",
        "ARTILLERY_DUEL",
        "EDU_AMONG_US",
        "QUIZ_BOMBERMAN",
      ];
      if (roomTheme === "NAVAL_WAR") {
        router.push(`/rooms/${cleanPin}/naval`);
      } else if (multiGames.includes(roomTheme)) {
        router.push(`/rooms/${cleanPin}/multi-game?game=${encodeURIComponent(roomTheme)}`);
      } else {
        router.push(`/play/${cleanPin}`);
      }
    } catch (err: any) {
      setIsJoining(false);
      setPinError(err.response?.data?.message || "Không tìm thấy phòng chơi với mã PIN này.");
    }
  };

  const handleOpenCreateRoom = (
    mode: "HOST_PACED" | "ASYNC_TOURNAMENT" = "HOST_PACED",
    theme: string = "CLASSIC"
  ) => {
    if (!isUserLoggedIn()) {
      const label =
        mode === "ASYNC_TOURNAMENT"
          ? "mở phòng giải đấu 24/7"
          : theme && theme !== "CLASSIC"
          ? "mở phòng đấu trường trò chơi"
          : "tạo phòng chơi";
      openAuthPrompt(label, "/?openCreateRoom=true");
      return;
    }
    setCreateRoomMode(mode);
    setCreateRoomTheme(theme);
    setSelectedQuizForRoom(undefined);
    setIsCreateRoomOpen(true);
  };

  const handleCreateAiQuizClick = () => {
    if (!isUserLoggedIn()) {
      openAuthPrompt("tạo bộ đề bằng AI", "/quiz/create");
      return;
    }
    router.push("/quiz/create");
  };

  const handleSelectQuizToHost = (quizId: string) => {
    if (!isUserLoggedIn()) {
      const redirectUrl = quizId.startsWith("demo-")
        ? "/?openCreateRoom=true"
        : `/?openCreateRoom=true&selectedQuiz=${encodeURIComponent(quizId)}`;
      openAuthPrompt("mở phòng chơi từ bộ đề này", redirectUrl);
      return;
    }
    setSelectedQuizForRoom(quizId.startsWith("demo-") ? undefined : quizId);
    setCreateRoomMode("HOST_PACED");
    setCreateRoomTheme("CLASSIC");
    setIsCreateRoomOpen(true);
  };

  const handleScrollToGames = (e: React.MouseEvent) => {
    e.preventDefault();
    const section = document.getElementById("kham-pha-tro-choi");
    if (section) {
      section.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col font-sans select-none">
      <SiteHeader />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-16">
        {/* ══════════════════════════════════════════════════════════════════
            HERO BANNER: TIÊU ĐỀ LỚN & KHUNG NHẬP PIN THAM GIA PHÒNG
        ══════════════════════════════════════════════════════════════════ */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center mb-12">
          {/* CỘT TRÁI: TIÊU ĐỀ CHÍNH & MÔ TẢ NỀN TẢNG */}
          <div className="lg:col-span-6 text-center lg:text-left">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-50 border border-indigo-200/60 text-indigo-700 text-xs font-black mb-5 shadow-xs">
              <Sparkles size={14} className="text-indigo-600 animate-pulse" />
              <span>NỀN TẢNG HỌC TẬP GAMIFICATION 60 FPS</span>
            </div>

            <h1 className="font-heading font-black text-4xl sm:text-5xl lg:text-6xl text-slate-900 tracking-tight leading-[1.1]">
              Học tập vui hơn <br className="hidden sm:inline" />
              với <span className="text-[#1E1B4B]">Gaming Edu</span>
            </h1>

            <p className="mt-5 text-sm sm:text-base text-slate-500 max-w-lg leading-relaxed mx-auto lg:mx-0">
              Tạo phòng học, sinh đề bằng AI và trải nghiệm Đấu trường Hải Tặc Tri Thức cùng các chế độ thi đấu trực tiếp theo thời gian thực. Mọi buổi học đều trở nên hào hứng, kịch tính và kết nối tri thức.
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center lg:justify-start gap-3">
              <a
                href="#kham-pha-tro-choi"
                onClick={handleScrollToGames}
                className="inline-flex items-center gap-2 text-xs sm:text-sm font-heading font-bold text-cyan-700 bg-cyan-50 border border-cyan-200 px-4 py-2 rounded-xl hover:bg-cyan-100 transition-colors shadow-2xs cursor-pointer"
              >
                <Anchor size={15} className="text-cyan-600 animate-pulse" />
                <span>Khám Phá Hải Tặc Tri Thức</span>
                <ArrowRight size={14} />
              </a>
            </div>
          </div>

          {/* CỘT PHẢI: KHUNG NHẬP PIN NỔI BẬT & 2 THẺ HÀNH ĐỘNG */}
          <div className="lg:col-span-6 flex flex-col gap-4 max-w-xl mx-auto w-full">
            {/* THẺ VIỀN VÀNG: SẴN SÀNG CHƠI? */}
            <div className="bg-white border-[2.5px] border-[#F59E0B] rounded-[28px] sm:rounded-[32px] p-6 sm:p-8 shadow-xl shadow-amber-500/10 text-center relative overflow-hidden">
              <h2 className="font-heading font-black text-2xl sm:text-3xl text-slate-900 mb-5">
                Sẵn sàng chơi?
              </h2>

              <form onSubmit={handleJoinByPin} className="space-y-4">
                <div>
                  <label
                    htmlFor="pin-input-home"
                    className="block text-[11px] font-black text-[#6366F1] uppercase tracking-wider mb-2 text-center"
                  >
                    NHẬP MÃ PHÒNG PIN
                  </label>
                  <input
                    ref={pinInputRef}
                    id="pin-input-home"
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    value={pin}
                    onChange={(e) => {
                      setPin(formatPin(e.target.value));
                      if (pinError) setPinError("");
                    }}
                    placeholder="000 - 000"
                    maxLength={9}
                    className="w-full text-center py-3.5 sm:py-4 bg-[#F8FAFC] border-2 border-indigo-100/90 rounded-2xl font-heading font-black text-3xl sm:text-4xl tracking-widest text-[#6366F1] placeholder:text-slate-300 outline-none focus:bg-white focus:border-[#6366F1] focus:ring-4 focus:ring-indigo-100 transition-all shadow-inner"
                  />
                </div>

                {pinError && (
                  <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center justify-center gap-1.5 animate-in fade-in">
                    <AlertCircle size={14} className="shrink-0 text-rose-500" />
                    <span>{pinError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isJoining}
                  className="w-full py-4 rounded-2xl bg-[#F59E0B] hover:bg-[#D97706] active:translate-y-0.5 text-slate-950 font-heading font-black text-base shadow-md shadow-amber-500/25 transition-all flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  <span>{isJoining ? "Đang Kết Nối..." : "Vào Chơi"}</span>
                </button>
              </form>
            </div>

            {/* 2 THẺ SUB-CARDS BÊN DƯỚI: TẠO PHÒNG & TẠO ĐỀ BẰNG AI */}
            <div className="grid grid-cols-2 gap-4">
              {/* Thẻ 1: Tạo Phòng */}
              <button
                type="button"
                onClick={() => handleOpenCreateRoom("HOST_PACED", "CLASSIC")}
                className="bg-white border-2 border-slate-100 hover:border-indigo-200 rounded-2xl p-4 sm:p-5 flex items-center justify-center gap-3 shadow-xs hover:shadow-md transition-all group text-left cursor-pointer"
              >
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <Users size={20} />
                </div>
                <span className="font-heading font-black text-xs sm:text-sm text-slate-800 group-hover:text-indigo-600 transition-colors">
                  Tạo Phòng
                </span>
              </button>

              {/* Thẻ 2: Tạo Đề Bằng AI */}
              <button
                type="button"
                onClick={handleCreateAiQuizClick}
                className="bg-white border-2 border-slate-100 hover:border-pink-200 rounded-2xl p-4 sm:p-5 flex items-center justify-center gap-3 shadow-xs hover:shadow-md transition-all group text-left cursor-pointer"
              >
                <div className="w-10 h-10 rounded-xl bg-pink-50 text-pink-600 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <Sparkles size={20} />
                </div>
                <span className="font-heading font-black text-xs sm:text-sm text-slate-800 group-hover:text-pink-600 transition-colors">
                  Tạo Đề Bằng AI
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* ══════════════════════════════════════════════════════════════════
            KHÁM PHÁ TRÒ CHƠI & CÁC CHẾ ĐỘ ĐẤU TRƯỜNG
        ══════════════════════════════════════════════════════════════════ */}
        <GameModesSection
          onOpenCreateRoom={handleOpenCreateRoom}
          onOpenRulesModal={() => setIsRulesModalOpen(true)}
        />

        {/* ══════════════════════════════════════════════════════════════════
            KHO BỘ ĐỀ TRẮC NGHIỆM CỘNG ĐỒNG NỔI BẬT
        ══════════════════════════════════════════════════════════════════ */}
        <QuizGallerySection onSelectQuiz={handleSelectQuizToHost} />
      </main>

      {/* Modal Tạo Phòng */}
      <CreateRoomModal
        isOpen={isCreateRoomOpen}
        onClose={() => setIsCreateRoomOpen(false)}
        initialMode={createRoomMode}
        initialTheme={createRoomTheme}
        initialQuizId={selectedQuizForRoom}
      />

      {/* Modal Hướng Dẫn Luật Chơi Hải Tặc Tri Thức */}
      <NavalRulesModal
        isOpen={isRulesModalOpen}
        onClose={() => setIsRulesModalOpen(false)}
        onPlayNow={() => {
          setIsRulesModalOpen(false);
          handleOpenCreateRoom("HOST_PACED", "NAVAL_WAR");
        }}
      />

      <Footer />
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
          <Loader2 className="animate-spin text-indigo-600" size={32} />
        </div>
      }
    >
      <HomeContent />
    </Suspense>
  );
}
