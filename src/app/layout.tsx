import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppShell } from "@/components/AppShell";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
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
    var tcColor = theme === 'light' ? '#f5f1ea' : '#181614';
    var metas = document.querySelectorAll('meta[name="theme-color"]');
    if (metas.length > 0) {
      metas.forEach(function(m) { m.setAttribute('content', tcColor); });
    } else {
      var meta = document.createElement('meta');
      meta.name = 'theme-color';
      meta.content = tcColor;
      document.head.appendChild(meta);
    }
    var fs = localStorage.getItem('mirror_font_scale_v1');
    var scale = (fs === 'sm' || fs === 'md' || fs === 'lg' || fs === 'xl') ? fs : 'lg';
    document.documentElement.setAttribute('data-font-scale', scale);
  } catch (e) {}

  // Pre-hydration build-skew guard: heals stale chunk errors silently once per 20s
  var recover = function(msg) {
    if (!msg) return;
    var s = String(msg);
    if (
      s.indexOf('ChunkLoadError') !== -1 ||
      s.indexOf('Loading chunk') !== -1 ||
      s.indexOf('Failed to fetch dynamically imported module') !== -1 ||
      s.indexOf("reading 'call'") !== -1
    ) {
      try {
        var last = Number(sessionStorage.getItem('lovemyself_chunk_recover_ts_v1') || '0');
        if (Date.now() - last < 20000) return;
        sessionStorage.setItem('lovemyself_chunk_recover_ts_v1', String(Date.now()));
      } catch (e) {}
      if ('caches' in window) {
        caches.keys().then(function(keys) {
          return Promise.all(keys.filter(function(k){ return k.indexOf('lovemyself-shell-') === 0; }).map(function(k){ return caches.delete(k); }));
        }).finally(function(){ location.reload(); });
      } else {
        location.reload();
      }
    }
  };
  window.addEventListener('error', function(ev) { recover(ev && (ev.message || (ev.error && ev.error.message))); });
  window.addEventListener('unhandledrejection', function(ev) { recover(ev && ev.reason && (ev.reason.message || ev.reason)); });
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
      <body className="min-h-[100dvh] bg-[var(--bg-obsidian)] text-[var(--text-primary)] antialiased selection:bg-[#a8b19d]/30">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
