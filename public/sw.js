// LoveMyself Offline Service Worker
// Caches the app shell, static chunks, RSC payloads, and pages so the UI stays
// usable even while offline or while the local Mac server is paused/restarting.

const CACHE_NAME = "lovemyself-shell-v10";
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

/**
 * Next.js App Router sends `Vary: rsc, next-router-state-tree, ...` on HTML and RSC
 * responses, which causes standard `caches.match()` to miss across navigation modes.
 * Stripping `Vary` on stored offline copies makes cache lookups 100% reliable in
 * Chrome, Safari, and macOS WKWebView.
 */
async function storeCleanResponse(cache, key, response) {
  if (!response || !response.ok) return;
  const headers = new Headers(response.headers);
  headers.delete("vary");
  headers.delete("Vary");
  const body = await response.clone().arrayBuffer();
  const clean = new Response(body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
  await cache.put(key, clean);
}

function extractNextStaticAssets(htmlText) {
  const assets = new Set();
  const re = /(?:src|href)="(\/_next\/static\/[^"]+)"/g;
  let match;
  while ((match = re.exec(htmlText)) !== null) {
    assets.add(match[1]);
  }
  return Array.from(assets);
}

async function fetchWithTimeout(request, timeoutMs, init) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(request, { ...(init || {}), signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const discoveredAssets = new Set();

      // Precache in gentle batches of 4 so local single-process servers never drop requests
      for (let i = 0; i < CORE_ROUTES.length; i += 4) {
        const batch = CORE_ROUTES.slice(i, i + 4);
        await Promise.allSettled(
          batch.map(async (route) => {
            try {
              const res = await fetchWithTimeout(route, 6000, { cache: "no-store" });
              if (!res || !res.ok) return;
              const contentType = res.headers.get("content-type") || "";
              if (route === "/" && contentType.includes("text/html")) {
                const html = await res.clone().text();
                for (const asset of extractNextStaticAssets(html)) {
                  discoveredAssets.add(asset);
                }
              }
              await storeCleanResponse(cache, route, res);
            } catch {
              // ignore individual offline failures during install
            }
          })
        );
      }

      // Precache core JS/CSS chunks discovered from `/` so cold offline boots always render
      const assetList = Array.from(discoveredAssets);
      for (let i = 0; i < assetList.length; i += 6) {
        const batch = assetList.slice(i, i + 6);
        await Promise.allSettled(
          batch.map(async (assetUrl) => {
            try {
              const res = await fetchWithTimeout(assetUrl, 6000);
              if (res && res.ok) await cache.put(assetUrl, res.clone());
            } catch {
              // ignore
            }
          })
        );
      }

      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Only evict previous caches if the new cache successfully stored the root shell
      const currentCache = await caches.open(CACHE_NAME);
      const hasRoot = await currentCache.match("/", { ignoreVary: true });
      if (hasRoot) {
        const keys = await caches.keys();
        await Promise.all(
          keys
            .filter((k) => k !== CACHE_NAME && k.startsWith("lovemyself-shell-"))
            .map((k) => caches.delete(k))
        );
      }
      await self.clients.claim();
    })()
  );
});

function buildOfflineFallbackResponse(hostname) {
  const isLocal = hostname === "127.0.0.1" || hostname === "localhost";
  const title = isLocal ? "Local server is paused" : "You are offline";
  const subtitle = isLocal
    ? "LoveMyself is waiting for your local Mac server on port 3434. Start it below and this page will reconnect automatically."
    : "Reconnect once so LoveMyself can save the latest pages for offline use on this device.";
  const codeBlock = isLocal ? "<code>pnpm start</code>" : "";
  const pingTarget = isLocal ? "/api/health" : "/";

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
    <h1>${title}</h1>
    <p>${subtitle}</p>
    ${codeBlock}
    <button onclick="location.reload()">Retry connection</button>
  </div>
  <script>setInterval(() => fetch('${pingTarget}', { cache: 'no-store' }).then(r => { if (r.ok) location.reload(); }).catch(() => {}), 2200);</script>
</body>
</html>`,
    { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } }
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  // Only handle same-origin app shell & static assets; never intercept /api/*
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  // 1. Navigation requests (HTML pages): network-first with fast fallback to cached shell
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const response = await fetchWithTimeout(request, 3500);
          if (response && response.ok) {
            const cache = await caches.open(CACHE_NAME);
            void storeCleanResponse(cache, url.pathname, response.clone());
          }
          return response;
        } catch {
          const cached =
            (await caches.match(url.pathname, { ignoreVary: true, ignoreSearch: true })) ||
            (await caches.match(request, { ignoreVary: true, ignoreSearch: true })) ||
            (await caches.match("/", { ignoreVary: true, ignoreSearch: true }));
          if (cached) return cached;
          return buildOfflineFallbackResponse(url.hostname);
        }
      })()
    );
    return;
  }

  // 2. RSC flight payloads (client-side Next.js <Link> navigation):
  // Network-first so fresh builds never mix payloads; cache clean copy for offline links.
  const isRscPayload =
    url.searchParams.has("_rsc") || request.headers.get("RSC") === "1";

  if (isRscPayload) {
    const rscCacheKey = `${url.pathname}?__rsc_offline=1`;
    event.respondWith(
      (async () => {
        try {
          const response = await fetchWithTimeout(request, 3000, { cache: "no-store" });
          if (response && response.ok) {
            const cache = await caches.open(CACHE_NAME);
            void storeCleanResponse(cache, rscCacheKey, response.clone());
          }
          return response;
        } catch {
          const cached =
            (await caches.match(rscCacheKey, { ignoreVary: true })) ||
            (await caches.match(request, { ignoreVary: true }));
          if (cached) return cached;
          return new Response("", { status: 503 });
        }
      })()
    );
    return;
  }

  // 3. Immutable content-hashed Next.js static chunks & CSS: cache-first with network fallback
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      (async () => {
        const cached = await caches.match(request, { ignoreVary: true });
        if (cached) return cached;
        try {
          const response = await fetch(request);
          if (response && response.ok) {
            const cache = await caches.open(CACHE_NAME);
            void cache.put(request, response.clone());
          }
          return response;
        } catch {
          return new Response("", { status: 504 });
        }
      })()
    );
    return;
  }

  // 4. Other static assets (icons, manifest, fonts, MediaPipe): stale-while-revalidate
  event.respondWith(
    caches.match(request, { ignoreVary: true }).then((cached) => {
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
