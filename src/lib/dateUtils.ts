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
