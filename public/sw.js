// LoveMyself Offline Service Worker
// Caches the local app shell, static chunks, and pages so the UI stays
// responsive and usable even while the local Mac server is stopped or restarting.

const CACHE_NAME = "lovemyself-shell-v9";
const CORE_ROUTES = [
  "/",
  "/check-in",
  "/wins",
  "/epiphanies",
  "/patterns",
  "/connections",
  "/assessment",
  "/practice",
  "/flashcards",
  "/talk",
  "/insights",
  "/appendix",
  "/emotional-age",
  "/vault",
  "/pair",
  "/us",
  "/us/today",
  "/us/check-in",
  "/us/appreciations",
  "/us/loops",
  "/us/practice",
  "/us/talk",
  "/us/journey",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          CORE_ROUTES.map((route) =>
            fetch(route, { cache: "no-store" })
              .then((res) => {
                if (res && res.ok) return cache.put(route, res.clone());
              })
              .catch(() => {})
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== CACHE_NAME && k.startsWith("lovemyself-shell-"))
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  // Only handle same-origin app shell & static assets; never intercept /api/*
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  // Navigation requests (HTML pages): network-first with fast fallback to cached page
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cached =
            (await caches.match(request)) ||
            (await caches.match(url.pathname)) ||
            (await caches.match("/"));
          if (cached) return cached;
          return new Response(
            `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>LoveMyself - Offline</title>
  <style>
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, system-ui, sans-serif; background: #181614; color: #e7e0d5; display: grid; place-items: center; min-height: 100vh; padding: 24px; }
    .card { max-width: 440px; background: #221f1c; border: 1px solid rgba(235,228,218,0.12); border-radius: 24px; padding: 28px; text-align: center; }
    h1 { font-family: Georgia, serif; font-weight: 500; font-size: 24px; margin: 0 0 10px; }
    p { font-size: 14px; line-height: 1.6; color: #b2a799; margin: 0 0 18px; }
    code { display: block; background: rgba(255,255,255,0.05); padding: 10px 12px; border-radius: 12px; font-size: 12px; color: #c3cdb8; margin-bottom: 18px; }
    button { background: #e5ddd2; color: #181614; border: 0; border-radius: 999px; padding: 10px 20px; font-size: 13px; font-weight: 600; cursor: pointer; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Local server is paused</h1>
    <p>LoveMyself is waiting for your local Mac server on port 3434. Start it below and this page will reconnect automatically.</p>
    <code>pnpm start</code>
    <button onclick="location.reload()">Retry connection</button>
  </div>
  <script>setInterval(() => fetch('/api/health').then(r => { if (r.ok) location.reload(); }).catch(() => {}), 4000);</script>
</body>
</html>`,
            { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } }
          );
        })
    );
    return;
  }

  // RSC flight payloads: always fetch fresh from network (never mix old RSC payloads
  // across rebuilds; falls back cleanly only when truly offline)
  const isRscPayload =
    url.searchParams.has("_rsc") || request.headers.get("RSC") === "1";

  if (isRscPayload) {
    event.respondWith(
      fetch(request, { cache: "no-store" }).catch(() => caches.match(request))
    );
    return;
  }

  // Next.js build chunks & assets: network-first so fresh builds never collide with stale chunks
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // Other static assets (icons, CSS, fonts, MediaPipe): stale-while-revalidate
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});
