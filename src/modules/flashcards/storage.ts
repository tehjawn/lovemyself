"use client";

import { safeSetLocalStorage } from "@/lib/storageHealth";

export type FlashcardReviewStatus = "got_it" | "review_later";

export interface FlashcardsState {
  statuses: Record<string, FlashcardReviewStatus>;
  shuffled: boolean;
  reviewLaterOnly: boolean;
}

const STORAGE_KEY = "lovemyself_em_flashcards_v1";

const DEFAULT_STATE: FlashcardsState = {
  statuses: {},
  shuffled: false,
  reviewLaterOnly: false,
};

export function loadFlashcardsState(): FlashcardsState {
  if (typeof window === "undefined") return { ...DEFAULT_STATE };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STATE };
    const parsed = JSON.parse(raw) as Partial<FlashcardsState> & {
      filter?: string;
    };
    const statuses: Record<string, FlashcardReviewStatus> = {};
    if (parsed.statuses && typeof parsed.statuses === "object") {
      for (const [k, v] of Object.entries(parsed.statuses)) {
        if (v === "got_it" || v === "review_later") {
          statuses[k] = v;
        }
      }
    }
    const reviewLaterOnly =
      typeof parsed.reviewLaterOnly === "boolean"
        ? parsed.reviewLaterOnly
        : parsed.filter === "review_later";
    return {
      statuses,
      shuffled: Boolean(parsed.shuffled),
      reviewLaterOnly,
    };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

export function saveFlashcardsState(state: FlashcardsState): void {
  if (typeof window === "undefined") return;
  safeSetLocalStorage(STORAGE_KEY, JSON.stringify(state));
}
