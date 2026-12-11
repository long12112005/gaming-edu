import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";
import "@/styles/gameEffects.css";
import QueryProvider from "@/components/providers/QueryProvider";
import AuthRequiredModal from "@/components/modals/AuthRequiredModal";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["vietnamese", "latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-heading",
  display: "swap",
});

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ["vietnamese", "latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "GameEdu – Nền Tảng Học Tập & Thi Đấu Tương Tác",
  description:
    "Học tập qua trò chơi, thi đấu trực tiếp, sáng tạo bộ đề với AI và gắn kết tri thức theo phong cách hiện đại.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi" className="h-full" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem("theme");if(t==="dark"){document.documentElement.classList.add("dark");document.documentElement.setAttribute("data-theme","dark");}}catch(e){}`,
          }}
        />
      </head>
      <body
        className={`${plusJakartaSans.variable} ${beVietnamPro.variable} font-sans min-h-full antialiased bg-[#F8FAFC] text-slate-900 transition-colors duration-200`}
        suppressHydrationWarning
      >
        <QueryProvider>
          {children}
          <AuthRequiredModal />
        </QueryProvider>
      </body>
    </html>
  );
}
