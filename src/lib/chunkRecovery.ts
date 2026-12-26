"use client";

const RECOVERY_TS_KEY = "lovemyself_chunk_recover_ts_v1";
const RECOVERY_COOLDOWN_MS = 20_000;

export function extractErrorMessage(err: unknown): string {
  if (!err) return "";
  if (typeof err === "string") return err;
  if (err instanceof Error) return `${err.name}: ${err.message}`;
  if (typeof err === "object" && "message" in err) {
    return String((err as { message?: unknown }).message ?? "");
  }
  return String(err);
}

/**
 * Detects Webpack / Next.js build-skew errors that occur when an already-open tab
 * navigates after the local server or Vercel deployment swapped in a fresh build.
 */
export function isChunkSkewError(err: unknown): boolean {
  const msg = extractErrorMessage(err);
  if (!msg) return false;
  return (
    msg.includes("ChunkLoadError") ||
    msg.includes("Loading chunk") ||
    msg.includes("Loading CSS chunk") ||
    msg.includes("Failed to fetch dynamically imported module") ||
    msg.includes("Importing a module script failed") ||
    msg.includes("Cannot read properties of undefined (reading 'call')") ||
    msg.includes("Cannot read properties of undefined (reading 'apply')") ||
    msg.includes("originalFactory.call") ||
    msg.includes("Minified React error #130")
  );
}

export async function clearShellCachesAndReload(): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    if ("caches" in window) {
      const keys = await window.caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith("lovemyself-shell-"))
          .map((k) => window.caches.delete(k))
      );
    }
  } catch {
    // ignore cache API errors
  }
  window.location.reload();
}

/**
 * Silently heals build-skew chunk errors by clearing stale SW caches and reloading
 * once (loop-guarded with a 20-second cooldown in sessionStorage).
 * Returns true if auto-recovery was triggered.
 */
export function attemptChunkAutoRecovery(err: unknown): boolean {
  if (typeof window === "undefined" || !isChunkSkewError(err)) return false;
  try {
    const last = Number(window.sessionStorage.getItem(RECOVERY_TS_KEY) || "0");
    if (Number.isFinite(last) && Date.now() - last < RECOVERY_COOLDOWN_MS) {
      return false;
    }
    window.sessionStorage.setItem(RECOVERY_TS_KEY, String(Date.now()));
  } catch {
    // proceed cleanly even if sessionStorage is unavailable
  }
  void clearShellCachesAndReload();
  return true;
}
