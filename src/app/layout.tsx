import type { Metadata } from "next";
import "./globals.css";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "LoveMyself — Private Emotional Maturity Mirror",
  description:
    "A calm, private emotional maturity mirror. Track your 6 dimensions, daily pulses, and practice reps—100% stored on your own device.",
};

const THEME_INIT_SCRIPT = `
(function() {
  try {
    var saved = localStorage.getItem('mirror_theme');
    var theme = saved === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', theme);
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-[var(--bg-obsidian)] text-[var(--text-primary)] antialiased selection:bg-[#a8b19d]/30">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
