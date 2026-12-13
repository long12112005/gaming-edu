import axios from "axios";
import Cookies from "js-cookie";
import { useAuthStore } from "@/store/useAuthStore";

const rawUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";
const configuredApiUrl = rawUrl.endsWith("/api")
  ? rawUrl
  : `${rawUrl.replace(/\/+$/, "")}/api`;

/**
 * Resolve SignalR Hub URL dynamically so LAN/QR clients connect to the host machine's port 5000
 * instead of their own device's localhost.
 */
export function getHubUrl(hubPath: string, envUrl?: string): string {
  const normalizedPath = hubPath.startsWith("/") ? hubPath : `/${hubPath}`;
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    if (host !== "localhost" && host !== "127.0.0.1") {
      if (envUrl && !envUrl.includes("localhost") && !envUrl.includes("127.0.0.1")) {
        return envUrl;
      }
      // Behind Nginx reverse proxy on standard HTTP/HTTPS ports (80/443), route SignalR via same-origin
      if (!window.location.port || window.location.port === "80" || window.location.port === "443") {
        return `${window.location.origin}${normalizedPath}`;
      }
      return `${window.location.protocol}//${host}:5000${normalizedPath}`;
    }
  }
  return envUrl || `${configuredApiUrl.replace(/\/api\/?$/, "")}${normalizedPath}`;
}

export const api = axios.create({
  baseURL: configuredApiUrl,
  headers: {
    "Content-Type": "application/json",
  },
});

// Interceptor to dynamically route via same-origin /api proxy when opened via LAN IP (e.g. 172.20.10.4:3000)
// and attach JWT token
api.interceptors.request.use((config) => {
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    if (host !== "localhost" && host !== "127.0.0.1") {
      config.baseURL = "/api";
    }
  }
  const token = Cookies.get("token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Interceptor to handle expired session (401 Unauthorized)
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      const url = error.config?.url || "";
      const isAuthEndpoint =
        url.includes("/auth/login") ||
        url.includes("/auth/register") ||
        url.includes("/auth/forgot-password") ||
        url.includes("/auth/reset-password");

      if (!isAuthEndpoint && typeof window !== "undefined") {
        Cookies.remove("token");
        Cookies.remove("user");
        try {
          useAuthStore.getState().logout();
        } catch {}

        const currentPath = window.location.pathname + window.location.search;
        if (
          !window.location.pathname.startsWith("/auth") &&
          !window.location.pathname.startsWith("/login") &&
          !window.location.pathname.startsWith("/register") &&
          !window.location.pathname.startsWith("/forgot-password")
        ) {
          window.location.href = `/auth?mode=login&expired=true&redirect=${encodeURIComponent(
            currentPath
          )}`;
        }
      }
    }
    return Promise.reject(error);
  }
);
