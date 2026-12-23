import { NextResponse, type NextRequest } from "next/server";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function isLocalOrigin(originOrReferer: string): boolean {
  try {
    const parsed = new URL(originOrReferer);
    return (
      parsed.hostname === "127.0.0.1" ||
      parsed.hostname === "localhost" ||
      parsed.hostname === "::1"
    );
  } catch {
    return false;
  }
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (!pathname.startsWith("/api/")) {
    return NextResponse.next();
  }

  // Hosted web runtime (Vercel): strictly disable server-side persistence/AI APIs.
  // Every visitor's data stays 100% private in their own browser localStorage.
  if (process.env.VERCEL === "1" || process.env.NEXT_PUBLIC_MIRROR_RUNTIME === "web") {
    if (pathname === "/api/health" && request.method === "GET") {
      return NextResponse.json(
        { mode: "web", privacy: "on-device", status: "ok" },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    }
    return NextResponse.json(
      { error: "Server APIs are disabled in private browser mode." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  // Local Mac runtime: block cross-site CSRF / DNS-rebinding on mutating API calls
  if (MUTATING_METHODS.has(request.method)) {
    const origin = request.headers.get("origin");
    const referer = request.headers.get("referer");
    if (origin && !isLocalOrigin(origin)) {
      return NextResponse.json(
        { error: "Cross-origin API mutation blocked by local-only policy." },
        { status: 403 }
      );
    }
    if (!origin && referer && !isLocalOrigin(referer)) {
      return NextResponse.json(
        { error: "Cross-origin API mutation blocked by local-only policy." },
        { status: 403 }
      );
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*"],
};
