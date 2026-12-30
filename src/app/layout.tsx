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
      { url: "/icons/icon.svg", type: "image/svg+xml" },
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
    var THEME_META = {
      'sunlit-linen': { polarity: 'light', mood: 'paper', color: '#f6f1e8' },
      'candlelight': { polarity: 'dark', mood: 'paper', color: '#171513' },
      'break-of-dawn': { polarity: 'light', mood: 'horizon', color: '#e7eff5' },
      'living-dusk': { polarity: 'dark', mood: 'horizon', color: '#141b26' },
      'minimal-light': { polarity: 'light', mood: 'minimal', color: '#ffffff' },
      'minimal-dark': { polarity: 'dark', mood: 'minimal', color: '#080808' }
    };
    var savedId = localStorage.getItem('lovemyself_theme_id_v1');
    if (savedId === 'high-contrast') savedId = 'minimal-dark';
    var legacy = localStorage.getItem('mirror_theme');
    var themeId = THEME_META[savedId]
      ? savedId
      : (legacy === 'light' ? 'sunlit-linen' : 'candlelight');
    var info = THEME_META[themeId];
    document.documentElement.setAttribute('data-theme', info.polarity);
    document.documentElement.setAttribute('data-mood', info.mood);
    document.documentElement.setAttribute('data-theme-id', themeId);
    var metas = document.querySelectorAll('meta[name="theme-color"]');
    if (metas.length > 0) {
      metas.forEach(function(m) { m.setAttribute('content', info.color); });
    } else {
      var meta = document.createElement('meta');
      meta.name = 'theme-color';
      meta.content = info.color;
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
    <html lang="en" data-theme="dark" data-mood="paper" data-theme-id="candlelight" data-font-scale="lg" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-[100dvh] bg-[var(--bg-obsidian)] text-[var(--text-primary)] antialiased selection:bg-[var(--theme-accent-soft)]">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
