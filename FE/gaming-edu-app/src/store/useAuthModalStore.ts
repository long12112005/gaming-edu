import { create } from "zustand";
import Cookies from "js-cookie";
import { useAuthStore } from "./useAuthStore";

interface AuthModalState {
  isOpen: boolean;
  featureName: string;
  redirectUrl: string;
  openAuthPrompt: (featureName: string, redirectUrl?: string) => void;
  closeAuthPrompt: () => void;
}

export function isUserLoggedIn(): boolean {
  if (typeof window === "undefined") return false;
  const storeAuth = useAuthStore.getState().isAuthenticated;
  const cookieToken = Cookies.get("token");
  return Boolean(storeAuth || cookieToken);
}

export const useAuthModalStore = create<AuthModalState>((set) => ({
  isOpen: false,
  featureName: "sử dụng tính năng này",
  redirectUrl: "/",
  openAuthPrompt: (featureName, redirectUrl) => {
    const fallbackUrl =
      redirectUrl ||
      (typeof window !== "undefined"
        ? window.location.pathname + window.location.search
        : "/");
    set({
      isOpen: true,
      featureName,
      redirectUrl: fallbackUrl.startsWith("/auth") ? "/" : fallbackUrl,
    });
  },
  closeAuthPrompt: () => set({ isOpen: false }),
}));
