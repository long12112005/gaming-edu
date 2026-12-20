import Cookies from "js-cookie";
import { api } from "@/lib/api";

export interface GuestAvatarOption {
  id: string;
  label: string;
  url: string;
}

export const GUEST_AVATAR_PRESETS: GuestAvatarOption[] = [
  {
    id: "rocket",
    label: "Robot Tên Lửa",
    url: "https://api.dicebear.com/7.x/bottts/svg?seed=Rocket",
  },
  {
    id: "cyber",
    label: "Chiến Binh Cyber",
    url: "https://api.dicebear.com/7.x/bottts/svg?seed=Cyber",
  },
  {
    id: "pixel",
    label: "Robot Pixel",
    url: "https://api.dicebear.com/7.x/bottts/svg?seed=Pixel",
  },
  {
    id: "astro",
    label: "Phi Hành Gia",
    url: "https://api.dicebear.com/7.x/bottts/svg?seed=AstroNova",
  },
  {
    id: "felix",
    label: "Thám Hiểm Felix",
    url: "https://api.dicebear.com/7.x/adventurer/svg?seed=Felix",
  },
  {
    id: "luna",
    label: "Phù Thủy Luna",
    url: "https://api.dicebear.com/7.x/adventurer/svg?seed=Luna",
  },
  {
    id: "leo",
    label: "Hiệp Sĩ Leo",
    url: "https://api.dicebear.com/7.x/adventurer/svg?seed=Leo",
  },
  {
    id: "milo",
    label: "Học Giả Milo",
    url: "https://api.dicebear.com/7.x/adventurer/svg?seed=Milo",
  },
  {
    id: "aria",
    label: "Nữ Tướng Aria",
    url: "https://api.dicebear.com/7.x/adventurer/svg?seed=Aria",
  },
  {
    id: "kai",
    label: "Thuyền Trưởng Kai",
    url: "https://api.dicebear.com/7.x/adventurer/svg?seed=Kai",
  },
  {
    id: "sunny",
    label: "Mặt Trời Tỏa Sáng",
    url: "https://api.dicebear.com/7.x/fun-emoji/svg?seed=SunnyStar",
  },
  {
    id: "cool",
    label: "Kính Đen Cực Ngầu",
    url: "https://api.dicebear.com/7.x/fun-emoji/svg?seed=CoolAce",
  },
  {
    id: "ninja",
    label: "Siêu Sao Tốc Độ",
    url: "https://api.dicebear.com/7.x/fun-emoji/svg?seed=BlazeHero",
  },
  {
    id: "panda",
    label: "Bạn Nhỏ Tinh Anh",
    url: "https://api.dicebear.com/7.x/thumbs/svg?seed=Panda",
  },
  {
    id: "fox",
    label: "Chiến Thần Tri Thức",
    url: "https://api.dicebear.com/7.x/thumbs/svg?seed=FoxClever",
  },
  {
    id: "captain",
    label: "Chỉ Huy Hạm Đội",
    url: "https://api.dicebear.com/7.x/bottts/svg?seed=Captain",
  },
];

export interface GuestRoomProfile {
  playerId: string;
  nickname: string;
  avatarUrl: string;
  roomId?: string;
  confirmed: boolean;
}

export function generateGuestUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function getLoggedInAccount(): {
  id: string;
  nickname: string;
  avatarUrl?: string;
} | null {
  if (typeof window === "undefined") return null;
  const token = Cookies.get("token");
  const userStr = Cookies.get("user");
  if (!token || !userStr) return null;
  try {
    const parsed = JSON.parse(userStr);
    if (!parsed?.id) return null;
    return {
      id: String(parsed.id),
      nickname: String(parsed.nickname || "Người chơi"),
      avatarUrl: parsed.avatarUrl || parsed.avatar_url || undefined,
    };
  } catch {
    return null;
  }
}

function getStorageKey(pin: string): string {
  return `gamingedu_guest_room_${String(pin || "").trim().toUpperCase()}`;
}

/**
 * Lấy thông tin khách riêng biệt theo từng Tab / Thiết bị (sessionStorage)
 * để nhiều người chơi khách (hoặc nhiều tab test trên 1 máy) KHÔNG bao giờ bị gộp chung 1 ID.
 */
export function getGuestRoomProfile(
  pin: string,
  expectedRoomId?: string
): GuestRoomProfile | null {
  if (typeof window === "undefined" || !pin) return null;
  try {
    const raw = window.sessionStorage.getItem(getStorageKey(pin));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GuestRoomProfile;
    if (!parsed?.confirmed || !parsed?.playerId || !parsed?.nickname?.trim()) {
      return null;
    }
    if (
      expectedRoomId &&
      parsed.roomId &&
      parsed.roomId.toLowerCase() !== expectedRoomId.toLowerCase()
    ) {
      window.sessionStorage.removeItem(getStorageKey(pin));
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveGuestRoomProfile(
  pin: string,
  input: {
    playerId?: string;
    nickname: string;
    avatarUrl: string;
    roomId?: string;
  }
): GuestRoomProfile {
  const existing = getGuestRoomProfile(pin, input.roomId);
  const profile: GuestRoomProfile = {
    playerId: input.playerId || existing?.playerId || generateGuestUuid(),
    nickname: input.nickname.trim(),
    avatarUrl: input.avatarUrl || GUEST_AVATAR_PRESETS[0].url,
    roomId: input.roomId || existing?.roomId,
    confirmed: true,
  };
  if (typeof window !== "undefined" && pin) {
    try {
      window.sessionStorage.setItem(getStorageKey(pin), JSON.stringify(profile));
    } catch {
      // ignore storage quota errors
    }
  }
  return profile;
}

export function clearGuestRoomProfile(pin: string): void {
  if (typeof window === "undefined" || !pin) return;
  try {
    window.sessionStorage.removeItem(getStorageKey(pin));
  } catch {}
}

const MULTI_GAME_THEMES = [
  "HEX_CONQUEST",
  "TOWER_DEFENSE",
  "DRAGON_BOAT",
  "RUNAWAY_TRAIN",
  "ARTILLERY_DUEL",
  "EDU_AMONG_US",
  "QUIZ_BOMBERMAN",
];

/**
 * Hỗ trợ tìm phòng bằng cả Mã PIN 6 số (VD: 170472) LẪN ID Phòng UUID (VD: 5e7d297d-2ca4-...)
 * mà KHÔNG yêu cầu đăng nhập tài khoản.
 */
export async function resolveRoomByPinOrId(rawInput: string): Promise<{
  room: any;
  pinCode: string;
  targetPath: string;
}> {
  const trimmed = String(rawInput || "").trim();
  if (!trimmed) {
    throw new Error("Vui lòng nhập Mã PIN hoặc ID phòng chơi.");
  }

  // Hỗ trợ nếu người dùng dán nguyên đường link phòng hoặc UUID phòng
  const uuidMatch = trimmed.match(
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i
  );
  const pinFromQuery = trimmed.match(/[?&]pin=(\d{4,8})/i)?.[1];
  const pinFromPath = trimmed.match(/\/(?:play|rooms)\/(\d{4,8})/i)?.[1];

  let room: any = null;
  if (pinFromQuery || pinFromPath) {
    const extractedPin = (pinFromQuery || pinFromPath)!;
    const res = await api.get(`/rooms/pin/${extractedPin}`);
    room = res.data?.data || res.data;
  } else if (uuidMatch) {
    const res = await api.get(`/rooms/${uuidMatch[0]}`);
    room = res.data?.data || res.data;
  } else {
    const cleanPin = trimmed.replace(/\s|-/g, "").toUpperCase();
    if (cleanPin.length < 4) {
      throw new Error("Vui lòng nhập đúng Mã PIN phòng (4–6 ký tự) hoặc ID phòng.");
    }
    const res = await api.get(`/rooms/pin/${cleanPin}`);
    room = res.data?.data || res.data;
  }

  if (!room || !room.pinCode) {
    throw new Error("Không tìm thấy phòng chơi với mã này.");
  }
  if (room.status === "FINISHED") {
    throw new Error("Phòng chơi này đã kết thúc hoặc đã đóng.");
  }

  const pinCode = String(room.pinCode);
  const roomTheme = String(
    room.gameType || room.theme || room.gameModeTheme || "CLASSIC"
  ).toUpperCase();

  let targetPath = `/play/${pinCode}`;
  if (roomTheme === "NAVAL_WAR") {
    targetPath = `/rooms/${pinCode}/naval`;
  } else if (MULTI_GAME_THEMES.includes(roomTheme)) {
    targetPath = `/rooms/${pinCode}/multi-game?game=${encodeURIComponent(roomTheme)}`;
  }

  return { room, pinCode, targetPath };
}
