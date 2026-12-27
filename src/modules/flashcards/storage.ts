"use client";

import { safeSetLocalStorage } from "@/lib/storageHealth";

export type FlashcardReviewStatus = "got_it" | "review_later";
export type FlashcardFilter = "all" | "review_later" | "got_it";

export interface FlashcardsState {
  statuses: Record<string, FlashcardReviewStatus>;
  shuffled: boolean;
  filter: FlashcardFilter;
}

const STORAGE_KEY = "lovemyself_em_flashcards_v1";

const DEFAULT_STATE: FlashcardsState = {
  statuses: {},
  shuffled: false,
  filter: "all",
};

export function loadFlashcardsState(): FlashcardsState {
  if (typeof window === "undefined") return { ...DEFAULT_STATE };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STATE };
    const parsed = JSON.parse(raw) as Partial<FlashcardsState>;
    const statuses: Record<string, FlashcardReviewStatus> = {};
    if (parsed.statuses && typeof parsed.statuses === "object") {
      for (const [k, v] of Object.entries(parsed.statuses)) {
        if (v === "got_it" || v === "review_later") {
          statuses[k] = v;
        }
      }
    }
    const filter: FlashcardFilter =
      parsed.filter === "review_later" || parsed.filter === "got_it"
        ? parsed.filter
        : "all";
    return {
      statuses,
      shuffled: Boolean(parsed.shuffled),
      filter,
    };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

export function saveFlashcardsState(state: FlashcardsState): void {
  if (typeof window === "undefined") return;
  safeSetLocalStorage(STORAGE_KEY, JSON.stringify(state));
}
