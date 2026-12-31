import { NextResponse, type NextRequest } from "next/server";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);

function isLocalOrigin(originOrReferer: string): boolean {
  try {
    const parsed = new URL(originOrReferer);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    return LOCAL_HOSTS.has(parsed.hostname);
  } catch {
    return false;
  }
}

function isLocalHostHeader(hostHeader: string | null): boolean {
  if (!hostHeader) return false;
  const trimmed = hostHeader.trim().toLowerCase();
  // IPv6 bracketed form: [::1] or [::1]:3434
  if (trimmed.startsWith("[")) {
    const end = trimmed.indexOf("]");
    if (end === -1) return false;
    return LOCAL_HOSTS.has(trimmed.slice(0, end + 1));
  }
  const hostname = trimmed.split(":")[0];
  return LOCAL_HOSTS.has(hostname);
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (!pathname.startsWith("/api/")) {
    return NextResponse.next();
  }

  // Hosted web runtime (Vercel): strictly disable server-side persistence/AI APIs.
  // Every visitor's data stays 100% private in their own browser localStorage.
  // Only /api/health and the zero-knowledge ciphertext relay /api/sync/vault are allowed.
  if (process.env.VERCEL === "1" || process.env.NEXT_PUBLIC_MIRROR_RUNTIME === "web") {
    if (pathname === "/api/health" && request.method === "GET") {
      return NextResponse.json(
        { mode: "web", privacy: "on-device", status: "ok" },
        {
          status: 200,
          headers: {
            "Cache-Control": "no-store",
            "X-Robots-Tag": "noindex, nofollow",
          },
        }
      );
    }
    if (pathname === "/api/sync/vault") {
      if (
        request.method !== "GET" &&
        request.method !== "PUT" &&
        request.method !== "DELETE"
      ) {
        return NextResponse.json(
          { error: "Method not allowed." },
          {
            status: 405,
            headers: {
              Allow: "GET, PUT, DELETE",
              "Cache-Control": "no-store",
              "X-Robots-Tag": "noindex, nofollow",
            },
          }
        );
      }

      // Block cross-site browser requests (CSRF / third-party storage abuse)
      const webFetchSite = request.headers.get("sec-fetch-site");
      if (webFetchSite === "cross-site") {
        return NextResponse.json(
          { error: "Cross-site sync requests are not allowed." },
          {
            status: 403,
            headers: {
              "Cache-Control": "no-store",
              "X-Robots-Tag": "noindex, nofollow",
            },
          }
        );
      }

      const reqOrigin = request.headers.get("origin");
      if (reqOrigin) {
        const expectedOrigin = request.nextUrl.origin;
        if (reqOrigin !== expectedOrigin && !isLocalOrigin(reqOrigin)) {
          return NextResponse.json(
            { error: "Untrusted request origin." },
            {
              status: 403,
              headers: {
                "Cache-Control": "no-store",
                "X-Robots-Tag": "noindex, nofollow",
              },
            }
          );
        }
      }

      const res = NextResponse.next();
      res.headers.set("Cache-Control", "no-store");
      res.headers.set("X-Content-Type-Options", "nosniff");
      res.headers.set("X-Robots-Tag", "noindex, nofollow");
      return res;
    }
    return NextResponse.json(
      { error: "Server APIs are disabled in private browser mode." },
      {
        status: 403,
        headers: {
          "Cache-Control": "no-store",
          "X-Robots-Tag": "noindex, nofollow",
        },
      }
    );
  }

  // Local Mac runtime: block DNS-rebinding on ALL /api/* calls (GET & mutations)
  const host = request.headers.get("host");
  if (!isLocalHostHeader(host)) {
    return NextResponse.json(
      { error: "Non-local Host header blocked by local-only policy." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  // Block browser cross-site fetches (GET exfiltration & CSRF) via Fetch Metadata + Origin/Referer
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return NextResponse.json(
      { error: "Cross-site API request blocked by local-only policy." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const origin = request.headers.get("origin");
  if (origin && !isLocalOrigin(origin)) {
    return NextResponse.json(
      { error: "Cross-origin API request blocked by local-only policy." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (MUTATING_METHODS.has(request.method)) {
    const referer = request.headers.get("referer");
    if (!origin && referer && !isLocalOrigin(referer)) {
      return NextResponse.json(
        { error: "Cross-origin API mutation blocked by local-only policy." },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      );
    }
  }

  const res = NextResponse.next();
  if (pathname !== "/api/tts") {
    res.headers.set("Cache-Control", "private, no-store");
  }
  res.headers.set("X-Content-Type-Options", "nosniff");
  return res;
}

export const config = {
  matcher: ["/api/:path*"],
};
