import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppShell } from "@/components/AppShell";

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#181614" },
    { media: "(prefers-color-scheme: light)", color: "#f5f1ea" },
  ],
};

export const metadata: Metadata = {
  title: "LoveMyself - Private Emotional Maturity Mirror",
  description:
    "A calm, private emotional maturity mirror. Track your 6 dimensions, daily pulses, and practice reps - 100% stored on your own device.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "LoveMyself",
  },
};

const THEME_INIT_SCRIPT = `
(function() {
  try {
    var saved = localStorage.getItem('mirror_theme');
    var theme = saved === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', theme);
    var fs = localStorage.getItem('mirror_font_scale_v1');
    var scale = (fs === 'sm' || fs === 'md' || fs === 'lg' || fs === 'xl') ? fs : 'lg';
    document.documentElement.setAttribute('data-font-scale', scale);
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="dark" data-font-scale="lg" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-[var(--bg-obsidian)] text-[var(--text-primary)] antialiased selection:bg-[#a8b19d]/30">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
