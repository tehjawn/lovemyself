"use client";

import { safeSetLocalStorage } from "@/lib/storageHealth";
import { emitLocalMutation } from "@/lib/syncEvents";

export interface AppendixReviewsState {
  reviewedAt: Record<string, string>; // itemKey -> ISO timestamp
  updatedAt?: string;
}

export const APPENDIX_REVIEWS_STORAGE_KEY = "lovemyself_appendix_reviews_v1";

export type ReviewFreshnessTone = "unread" | "fresh" | "warm" | "stale";

export interface ReviewFreshnessInfo {
  filledDots: number; // 0..5 (5 = fresh, 1 = stale, 0 = not reviewed)
  tone: ReviewFreshnessTone;
  daysAgo: number | null;
  shortLabel: string;
  tooltip: string;
  needsReview: boolean; // unread or 22+ days old
}

export function normalizeAppendixReviews(raw: unknown): AppendixReviewsState {
  if (!raw || typeof raw !== "object") {
    return { reviewedAt: {} };
  }
  const parsed = raw as Partial<AppendixReviewsState>;
  const reviewedAt: Record<string, string> = {};
  if (parsed.reviewedAt && typeof parsed.reviewedAt === "object") {
    for (const [key, val] of Object.entries(parsed.reviewedAt)) {
      if (typeof key === "string" && typeof val === "string" && key.length <= 120) {
        const ts = Date.parse(val);
        if (Number.isFinite(ts)) {
          reviewedAt[key] = val;
        }
      }
    }
  }
  return {
    reviewedAt,
    updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : undefined,
  };
}

export function loadAppendixReviews(): AppendixReviewsState {
  if (typeof window === "undefined") return { reviewedAt: {} };
  try {
    const raw = window.localStorage.getItem(APPENDIX_REVIEWS_STORAGE_KEY);
    if (!raw) return { reviewedAt: {} };
    return normalizeAppendixReviews(JSON.parse(raw));
  } catch {
    return { reviewedAt: {} };
  }
}

export function saveAppendixReviews(
  state: AppendixReviewsState,
  options?: { silentSync?: boolean }
): void {
  if (typeof window === "undefined") return;
  const payload: AppendixReviewsState = {
    reviewedAt: state.reviewedAt,
    updatedAt: new Date().toISOString(),
  };
  safeSetLocalStorage(APPENDIX_REVIEWS_STORAGE_KEY, JSON.stringify(payload));
  if (!options?.silentSync) {
    emitLocalMutation();
  }
}

export function mergeAppendixReviews(
  localRaw: AppendixReviewsState,
  incomingRaw: AppendixReviewsState
): { merged: AppendixReviewsState; changed: boolean } {
  const local = normalizeAppendixReviews(localRaw);
  const incoming = normalizeAppendixReviews(incomingRaw);
  const mergedMap: Record<string, string> = { ...local.reviewedAt };
  let changed = false;

  for (const [k, v] of Object.entries(incoming.reviewedAt)) {
    if (!mergedMap[k] || v > mergedMap[k]) {
      mergedMap[k] = v;
      changed = true;
    }
  }

  const localTs = local.updatedAt || "";
  const incomingTs = incoming.updatedAt || "";

  return {
    merged: {
      reviewedAt: mergedMap,
      updatedAt:
        incomingTs > localTs ? incoming.updatedAt : local.updatedAt || new Date().toISOString(),
    },
    changed,
  };
}

export function toLocalDateInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function offsetDaysToLocalIso(offsetDays: number): string {
  const now = new Date();
  if (offsetDays === 0) return now.toISOString();
  return new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - offsetDays,
    12,
    0,
    0
  ).toISOString();
}

export function describeReviewFreshness(iso: string | null | undefined): ReviewFreshnessInfo {
  if (!iso) {
    return {
      filledDots: 0,
      tone: "unread",
      daysAgo: null,
      shortLabel: "Not reviewed",
      tooltip: "Not reviewed yet - tap Reviewed to mark today",
      needsReview: true,
    };
  }

  const then = new Date(iso);
  if (!Number.isFinite(then.getTime())) {
    return {
      filledDots: 0,
      tone: "unread",
      daysAgo: null,
      shortLabel: "Not reviewed",
      tooltip: "Not reviewed yet",
      needsReview: true,
    };
  }

  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startThen = new Date(then.getFullYear(), then.getMonth(), then.getDate()).getTime();
  const days = Math.max(0, Math.round((startToday - startThen) / 86_400_000));
  const dateLabel = then.toLocaleDateString(undefined, { month: "short", day: "numeric" });

  if (days === 0) {
    return {
      filledDots: 5,
      tone: "fresh",
      daysAgo: days,
      shortLabel: "Today",
      tooltip: "Reviewed today",
      needsReview: false,
    };
  }
  if (days === 1) {
    return {
      filledDots: 5,
      tone: "fresh",
      daysAgo: days,
      shortLabel: "Yesterday",
      tooltip: "Reviewed yesterday",
      needsReview: false,
    };
  }
  if (days <= 3) {
    return {
      filledDots: 5,
      tone: "fresh",
      daysAgo: days,
      shortLabel: `${days}d ago`,
      tooltip: `Fresh - reviewed ${days} days ago (${dateLabel})`,
      needsReview: false,
    };
  }
  if (days <= 10) {
    return {
      filledDots: 4,
      tone: "fresh",
      daysAgo: days,
      shortLabel: days < 7 ? `${days}d ago` : "Last week",
      tooltip: `Fresh - reviewed ${days} days ago (${dateLabel})`,
      needsReview: false,
    };
  }
  if (days <= 21) {
    const weeks = Math.round(days / 7);
    return {
      filledDots: 3,
      tone: "warm",
      daysAgo: days,
      shortLabel: `${weeks}w ago`,
      tooltip: `Settling - reviewed ${days} days ago (${dateLabel})`,
      needsReview: false,
    };
  }
  if (days <= 45) {
    return {
      filledDots: 2,
      tone: "stale",
      daysAgo: days,
      shortLabel: dateLabel,
      tooltip: `Getting stale - reviewed ${days} days ago (${dateLabel})`,
      needsReview: true,
    };
  }
  return {
    filledDots: 1,
    tone: "stale",
    daysAgo: days,
    shortLabel: dateLabel,
    tooltip: `Stale - reviewed ${days} days ago (${dateLabel})`,
    needsReview: true,
  };
}
