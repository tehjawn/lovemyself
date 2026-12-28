"use client";

import { getLocalDateKey } from "@/lib/dateUtils";
import type { CheckInRecord, EpiphanyRecord, SmallWinRecord } from "@/types/mirror";
import type { AssessmentAttempt } from "@/modules/assessment/types";
import type { PracticeSessionRecord } from "@/modules/practice/types";

const LAST_VISIT_KEY = "lovemyself_last_visit_day_v1";
const ECHO_DISMISSED_KEY = "lovemyself_echo_dismissed_day_v1";

export interface RhythmDay {
  dateKey: string;
  weekdayShort: string; // "M", "T", "W", ...
  weekdayFull: string; // "Mon", "Tue", ...
  isToday: boolean;
  present: boolean;
}

export interface GentlePresenceSummary {
  /** Rolling 7-day window ending today (oldest -> today) */
  last7Days: RhythmDay[];
  /** Distinct days with any quiet activity in the last 7 days */
  daysThisWeek: number;
  /** Cumulative distinct days with activity across loaded history (never resets) */
  totalDaysPresent: number;
  /** True when the user has already had a moment today */
  presentToday: boolean;
}

export interface GentleEchoItem {
  id: string;
  kind: "win" | "epiphany";
  text: string;
  subtext?: string;
  dateKey: string;
  relativeLabel: string;
  href: string;
  sticker?: SmallWinRecord["sticker"];
}

function normalizeDateKey(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const d = new Date(
    /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(trimmed)
      ? `${trimmed.replace(" ", "T")}Z`
      : trimmed
  );
  if (Number.isNaN(d.getTime())) return null;
  return getLocalDateKey(d);
}

function daysBetweenDateKeys(olderKey: string, newerKey: string): number {
  const [oy, om, od] = olderKey.split("-").map(Number);
  const [ny, nm, nd] = newerKey.split("-").map(Number);
  if (!oy || !om || !od || !ny || !nm || !nd) return 0;
  const a = Date.UTC(oy, om - 1, od);
  const b = Date.UTC(ny, nm - 1, nd);
  return Math.round((b - a) / 86_400_000);
}

export function formatRelativeAge(dateKey: string, now = new Date()): string {
  const todayKey = getLocalDateKey(now);
  const diff = daysBetweenDateKeys(dateKey, todayKey);
  if (diff <= 0) return "earlier today";
  if (diff === 1) return "yesterday";
  if (diff < 7) return `${diff} days ago`;
  const weeks = Math.round(diff / 7);
  if (diff < 28) return weeks === 1 ? "about a week ago" : `${weeks} weeks ago`;
  const months = Math.max(1, Math.round(diff / 30));
  return months === 1 ? "about a month ago" : `${months} months ago`;
}

/**
 * Computes a shame-free 7-day rolling rhythm and cumulative days of presence.
 * Never resets to zero and counts any gentle interaction (check-in, win,
 * epiphany, reflection, or practice).
 */
export function computeGentlePresence(
  input: {
    checkIns?: CheckInRecord[];
    wins?: SmallWinRecord[];
    epiphanies?: EpiphanyRecord[];
    attempts?: AssessmentAttempt[];
    practiceSessions?: PracticeSessionRecord[];
  },
  now = new Date()
): GentlePresenceSummary {
  const activeDates = new Set<string>();

  for (const c of input.checkIns || []) {
    const k = normalizeDateKey(c.entryDate) || normalizeDateKey(c.createdAt);
    if (k) activeDates.add(k);
  }
  for (const w of input.wins || []) {
    const k = normalizeDateKey(w.winDate) || normalizeDateKey(w.createdAt);
    if (k) activeDates.add(k);
  }
  for (const e of input.epiphanies || []) {
    if (e.sourceLibraryId || e.archived) continue;
    const k = normalizeDateKey(e.entryDate) || normalizeDateKey(e.createdAt);
    if (k) activeDates.add(k);
  }
  for (const a of input.attempts || []) {
    const k = normalizeDateKey(a.createdAt);
    if (k) activeDates.add(k);
  }
  for (const p of input.practiceSessions || []) {
    const k = normalizeDateKey(p.createdAt);
    if (k) activeDates.add(k);
  }

  const todayKey = getLocalDateKey(now);
  const last7Days: RhythmDay[] = [];

  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
    const key = getLocalDateKey(d);
    const weekdayFull = d.toLocaleDateString(undefined, { weekday: "short" });
    const weekdayShort = weekdayFull.slice(0, 1).toUpperCase();
    last7Days.push({
      dateKey: key,
      weekdayShort,
      weekdayFull,
      isToday: key === todayKey,
      present: activeDates.has(key),
    });
  }

  const daysThisWeek = last7Days.filter((d) => d.present).length;

  return {
    last7Days,
    daysThisWeek,
    totalDaysPresent: activeDates.size,
    presentToday: activeDates.has(todayKey),
  };
}

/**
 * Checks if the user is returning after 3+ days away and quietly records today's visit.
 * Returns true for the whole return day (via sessionStorage) so the warm greeting
 * feels steady across page navigation without ever mentioning how many days passed.
 */
export function checkWarmReturnState(now = new Date()): boolean {
  if (typeof window === "undefined") return false;
  const todayKey = getLocalDateKey(now);
  const sessionKey = `lovemyself_warm_return_${todayKey}`;

  try {
    const cached = window.sessionStorage.getItem(sessionKey);
    if (cached === "1") return true;
    if (cached === "0") return false;

    const prevKey = window.localStorage.getItem(LAST_VISIT_KEY);
    window.localStorage.setItem(LAST_VISIT_KEY, todayKey);

    if (!prevKey || prevKey === todayKey) {
      window.sessionStorage.setItem(sessionKey, "0");
      return false;
    }

    const gapDays = daysBetweenDateKeys(prevKey, todayKey);
    const isWarmReturn = gapDays >= 3;
    window.sessionStorage.setItem(sessionKey, isWarmReturn ? "1" : "0");
    return isWarmReturn;
  } catch {
    return false;
  }
}

/**
 * Builds a prioritized list of personal past Small Wins & Epiphanies to surface
 * as a calm "Gentle Echo". Prefers memories from 2+ days ago so returning feels
 * rewarding and personal.
 */
export function buildGentleEchoPool(
  wins: SmallWinRecord[],
  epiphanies: EpiphanyRecord[],
  now = new Date()
): GentleEchoItem[] {
  const todayKey = getLocalDateKey(now);
  const items: Array<{ item: GentleEchoItem; ageDays: number }> = [];

  for (const w of wins) {
    if (!w.title?.trim()) continue;
    const dateKey = normalizeDateKey(w.winDate) || normalizeDateKey(w.createdAt) || todayKey;
    const ageDays = Math.max(0, daysBetweenDateKeys(dateKey, todayKey));
    items.push({
      ageDays,
      item: {
        id: `win:${w.id}`,
        kind: "win",
        text: w.title.trim(),
        subtext: w.note?.trim() || undefined,
        dateKey,
        relativeLabel: formatRelativeAge(dateKey, now),
        href: "/wins",
        sticker: w.sticker,
      },
    });
  }

  for (const e of epiphanies) {
    if (e.archived || e.sourceLibraryId || !e.insight?.trim()) continue;
    const dateKey = normalizeDateKey(e.entryDate) || normalizeDateKey(e.createdAt) || todayKey;
    const ageDays = Math.max(0, daysBetweenDateKeys(dateKey, todayKey));
    items.push({
      ageDays,
      item: {
        id: `epi:${e.id}`,
        kind: "epiphany",
        text: e.insight.trim(),
        subtext: e.context?.trim() || undefined,
        dateKey,
        relativeLabel: formatRelativeAge(dateKey, now),
        href: "/epiphanies",
      },
    });
  }

  if (items.length === 0) return [];

  // Prefer older memories (2+ days ago) so the echo feels like a real reflection across time
  const older = items.filter((entry) => entry.ageDays >= 2);
  const pool = older.length > 0 ? older : items;

  // Stable daily rotation seeded by today's calendar day
  const seed = Number(todayKey.replace(/-/g, "")) || 1;
  const ordered = [...pool].sort((a, b) => a.item.id.localeCompare(b.item.id));
  const offset = seed % ordered.length;
  const rotated = [...ordered.slice(offset), ...ordered.slice(0, offset)];
  return rotated.map((entry) => entry.item);
}

export function isEchoDismissedToday(now = new Date()): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(ECHO_DISMISSED_KEY) === getLocalDateKey(now);
  } catch {
    return false;
  }
}

export function dismissEchoForToday(now = new Date()): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ECHO_DISMISSED_KEY, getLocalDateKey(now));
  } catch {
    // ignore
  }
}
