/**
 * Shared timezone-safe date and duration formatting helpers.
 */

export function getLocalDateKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function isTodayEntry(
  entryDate: string | null | undefined,
  now = new Date()
): boolean {
  if (!entryDate) return false;
  const localKey = getLocalDateKey(now);
  const utcKey = now.toISOString().slice(0, 10);
  return entryDate === localKey || entryDate === utcKey;
}

export function formatClockSeconds(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/**
 * Formats an ISO timestamp or SQLite UTC timestamp ("YYYY-MM-DD HH:MM:SS")
 * as a concise local time string (e.g., "2:15 PM").
 */
export function formatLocalTime(ts: string | null | undefined): string {
  if (!ts) return "";
  const normalized =
    /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(ts)
      ? `${ts.replace(" ", "T")}Z`
      : ts;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}
