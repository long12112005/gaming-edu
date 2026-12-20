"use client";

import { use, useEffect, useState, useMemo, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { api } from "@/lib/api";
import MultiGameArenaLayout, {
  QuestionSlideItem,
  DEFAULT_SOLO_SLIDES,
} from "@/components/arena/MultiGameArenaLayout";
import GuestRoomSetupModal from "@/components/common/GuestRoomSetupModal";
import {
  getLoggedInAccount,
  getGuestRoomProfile,
  saveGuestRoomProfile,
  GUEST_AVATAR_PRESETS,
  GuestRoomProfile,
} from "@/lib/guestSession";

const VALID_MULTI_GAMES = [
  "HEX_CONQUEST",
  "TOWER_DEFENSE",
  "DRAGON_BOAT",
  "RUNAWAY_TRAIN",
  "ARTILLERY_DUEL",
  "EDU_AMONG_US",
  "QUIZ_BOMBERMAN",
];

function MultiGameContent({ pin }: { pin: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryGameType = searchParams.get("game") || searchParams.get("gameType");
  const isSoloMode = pin.toUpperCase() === "SOLO";

  const loggedInAccount = useMemo(() => getLoggedInAccount(), []);
  const [guestProfile, setGuestProfile] = useState<GuestRoomProfile | null>(() =>
    isSoloMode ? null : getGuestRoomProfile(pin)
  );

  const [loadingRoom, setLoadingRoom] = useState(!isSoloMode);
  const [joiningPlayer, setJoiningPlayer] = useState(false);
  const [roomData, setRoomData] = useState<any>(null);
  const [slides, setSlides] = useState<QuestionSlideItem[]>(DEFAULT_SOLO_SLIDES);
  const [playerId, setPlayerId] = useState<string>(isSoloMode ? "solo-player-1" : "");
  const [nickname, setNickname] = useState<string>(
    loggedInAccount?.nickname || guestProfile?.nickname || "Chiến Binh Tri Thức"
  );
  const [avatarUrl, setAvatarUrl] = useState<string>(
    loggedInAccount?.avatarUrl || guestProfile?.avatarUrl || GUEST_AVATAR_PRESETS[0].url
  );
  const [isHost, setIsHost] = useState<boolean>(isSoloMode);

  // Bước 1: Nạp thông tin phòng & danh sách câu hỏi (chưa tự gộp/join khách ẩn danh)
  useEffect(() => {
    let isMounted = true;

    async function fetchRoomMetadata() {
      try {
        if (isSoloMode) {
          try {
            const qRes = await api.get("/quizzes");
            const qList = qRes.data?.data || qRes.data;
            if (Array.isArray(qList) && qList.length > 0 && qList[0].id) {
              const detailRes = await api.get(`/quizzes/${qList[0].id}`);
              const detailData = detailRes.data?.data || detailRes.data;
              if (Array.isArray(detailData?.slides) && detailData.slides.length > 0) {
                if (isMounted) setSlides(detailData.slides);
              }
            }
          } catch {}
          if (isMounted) setLoadingRoom(false);
          return;
        }

        setLoadingRoom(true);
        const roomRes = await api.get(`/rooms/pin/${pin}`);
        const room = roomRes.data?.data || roomRes.data;

        if (room && isMounted) {
          const serverType = String(
            room.gameType || room.theme || room.gameModeTheme || ""
          ).toUpperCase();
          if (serverType === "NAVAL_WAR") {
            router.replace(`/rooms/${pin}/naval`);
            return;
          }
          if (serverType === "CLASSIC") {
            const roomHostIdCheck = room.hostId || room.host_id;
            if (
              roomHostIdCheck &&
              loggedInAccount?.id &&
              roomHostIdCheck.toLowerCase() === loggedInAccount.id.toLowerCase()
            ) {
              router.replace(`/host/${room.id}?pin=${pin}`);
            } else {
              router.replace(`/play/${pin}`);
            }
            return;
          }

          setRoomData(room);
          setGuestProfile(getGuestRoomProfile(pin, room.id));

          const roomHostId = room.hostId || room.host_id;
          if (
            roomHostId &&
            loggedInAccount?.id &&
            roomHostId.toLowerCase() === loggedInAccount.id.toLowerCase()
          ) {
            setIsHost(true);
          }

          const quizId = room.quizId || room.quiz_id;
          if (quizId) {
            try {
              const quizRes = await api.get(`/quizzes/${quizId}`);
              const quizData = quizRes.data?.data || quizRes.data;
              if (Array.isArray(quizData?.slides) && quizData.slides.length > 0 && isMounted) {
                setSlides(quizData.slides);
              }
            } catch (e) {
              console.warn("Lỗi tải slides bộ đề:", e);
            }
          }
        }
      } catch (err: any) {
        console.warn("Lỗi tải thông tin phòng MultiGame:", err?.message);
      } finally {
        if (isMounted) {
          setLoadingRoom(false);
        }
      }
    }

    fetchRoomMetadata();
    return () => {
      isMounted = false;
    };
  }, [pin, isSoloMode, loggedInAccount?.id, router]);

  // Bước 2: Sau khi đã xác định danh tính (Tài khoản đăng nhập hoặc Khách đã chọn Icon & Tên), đăng ký RoomPlayer riêng biệt
  useEffect(() => {
    if (isSoloMode || loadingRoom || !roomData) return;
    if (!loggedInAccount && !guestProfile?.confirmed) return;

    let isMounted = true;

    async function registerParticipant() {
      setJoiningPlayer(true);
      try {
        const effectiveNick =
          loggedInAccount?.nickname || guestProfile?.nickname || "Chiến Binh";
        const effectiveAvatar =
          loggedInAccount?.avatarUrl ||
          guestProfile?.avatarUrl ||
          GUEST_AVATAR_PRESETS[0].url;
        const sessionKey = `multi_player_${pin}`;
        const savedTabPlayerId =
          typeof window !== "undefined"
            ? window.sessionStorage.getItem(sessionKey) || guestProfile?.playerId || undefined
            : guestProfile?.playerId || undefined;

        if (isMounted) {
          setNickname(effectiveNick);
          setAvatarUrl(effectiveAvatar);
        }

        const joinRes = await api.post("/rooms/join", {
          pinCode: pin,
          nickname: effectiveNick,
          avatarUrl: effectiveAvatar,
          userId: loggedInAccount?.id || null,
          playerId: savedTabPlayerId || null,
        });
        const joinedData = joinRes.data?.data || joinRes.data;
        if (joinedData?.player?.id && isMounted) {
          const resolvedId = String(joinedData.player.id);
          setPlayerId(resolvedId);
          if (typeof window !== "undefined") {
            window.sessionStorage.setItem(sessionKey, resolvedId);
          }
          if (!loggedInAccount && guestProfile?.confirmed && guestProfile.playerId !== resolvedId) {
            const synced = saveGuestRoomProfile(pin, {
              playerId: resolvedId,
              nickname: effectiveNick,
              avatarUrl: effectiveAvatar,
              roomId: roomData?.id,
            });
            setGuestProfile(synced);
          }
        }
      } catch (e) {
        console.warn("Lỗi tham gia phòng MultiGame:", e);
      } finally {
        if (isMounted) {
          setJoiningPlayer(false);
        }
      }
    }

    registerParticipant();
    return () => {
      isMounted = false;
    };
  }, [
    isSoloMode,
    loadingRoom,
    roomData,
    pin,
    loggedInAccount,
    guestProfile?.confirmed,
    guestProfile?.nickname,
    guestProfile?.avatarUrl,
    guestProfile?.playerId,
  ]);

  if (loadingRoom) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center gap-3 text-white">
        <Loader2 size={36} className="animate-spin text-indigo-500" />
        <span className="text-sm font-bold text-slate-300">
          Đang khởi tạo đấu trường trò chơi...
        </span>
      </div>
    );
  }

  const normalizedQuery = (queryGameType || "").toUpperCase();
  const normalizedRoomType = String(
    roomData?.gameType || roomData?.theme || roomData?.gameModeTheme || ""
  ).toUpperCase();

  const effectiveGameType = isSoloMode
    ? VALID_MULTI_GAMES.includes(normalizedQuery)
      ? normalizedQuery
      : "HEX_CONQUEST"
    : VALID_MULTI_GAMES.includes(normalizedRoomType)
    ? normalizedRoomType
    : VALID_MULTI_GAMES.includes(normalizedQuery)
    ? normalizedQuery
    : "HEX_CONQUEST";

  // Màn hình chọn Icon đại diện & Nhập tên cho tài khoản khách trước khi vào sảnh MultiGame
  if (!isSoloMode && !loggedInAccount && !guestProfile?.confirmed) {
    return (
      <GuestRoomSetupModal
        pinCode={pin}
        quizTitle={roomData?.quizTitle || roomData?.title}
        gameModeLabel={`🎮 ${effectiveGameType.replace(/_/g, " ")}`}
        onConfirm={({ nickname: chosenName, avatarUrl: chosenAvatar }) => {
          const saved = saveGuestRoomProfile(pin, {
            nickname: chosenName,
            avatarUrl: chosenAvatar,
            roomId: roomData?.id,
          });
          setGuestProfile(saved);
          setNickname(saved.nickname);
          setAvatarUrl(saved.avatarUrl);
        }}
        onCancel={() => router.push("/play")}
      />
    );
  }

  if (!isSoloMode && (joiningPlayer || !playerId)) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center gap-3 text-white">
        <Loader2 size={36} className="animate-spin text-cyan-400" />
        <span className="text-sm font-bold text-slate-300">
          Đang đăng ký nhân vật vào phòng thi đấu...
        </span>
      </div>
    );
  }

  return (
    <MultiGameArenaLayout
      pin={pin}
      playerId={playerId}
      nickname={nickname}
      avatarUrl={avatarUrl}
      isHost={isHost}
      gameType={effectiveGameType}
      roomData={roomData}
      slides={slides}
      onExit={() => router.push(isHost && !isSoloMode ? "/dashboard" : "/")}
    />
  );
}

export default function MultiGamePage({
  params,
}: {
  params: Promise<{ pin: string }>;
}) {
  const unwrappedParams = use(params);
  const pin = unwrappedParams.pin;

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 flex items-center justify-center text-white">
          <Loader2 size={32} className="animate-spin text-indigo-500" />
        </div>
      }
    >
      <MultiGameContent pin={pin} />
    </Suspense>
  );
}
