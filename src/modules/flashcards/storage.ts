"use client";

import { safeSetLocalStorage } from "@/lib/storageHealth";
import { emitLocalMutation } from "@/lib/syncEvents";
import { EMOTIONAL_MATURITY_DECK, type EmotionalMaturityCard } from "./deck";

export type FlashcardReviewStatus = "got_it" | "review_later";

export interface CustomFlashcard extends EmotionalMaturityCard {
  isCustom: true;
  createdAt: string;
  updatedAt: string;
}

export interface FlashcardOverride {
  tag: string;
  front: string;
  back: string;
  updatedAt: string;
}

export interface ResolvedFlashcard extends EmotionalMaturityCard {
  isCustom: boolean;
  isEdited: boolean;
  isHidden: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface FlashcardsState {
  statuses: Record<string, FlashcardReviewStatus>;
  shuffled: boolean;
  reviewLaterOnly: boolean;
  customCards: CustomFlashcard[];
  overrides: Record<string, FlashcardOverride>;
  hiddenIds: string[];
  updatedAt?: string;
}

export const FLASHCARDS_STORAGE_KEY = "lovemyself_em_flashcards_v1";

const DEFAULT_STATE: FlashcardsState = {
  statuses: {},
  shuffled: false,
  reviewLaterOnly: false,
  customCards: [],
  overrides: {},
  hiddenIds: [],
};

const BUILTIN_ID_SET = new Set(EMOTIONAL_MATURITY_DECK.map((c) => c.id));

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}

export function createCustomCardId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `custom-${crypto.randomUUID().slice(0, 12)}`;
  }
  return `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function normalizeFlashcardsState(raw: unknown): FlashcardsState {
  if (!raw || typeof raw !== "object") {
    return {
      ...DEFAULT_STATE,
      statuses: {},
      customCards: [],
      overrides: {},
      hiddenIds: [],
    };
  }

  const parsed = raw as Partial<FlashcardsState> & { filter?: string };

  const statuses: Record<string, FlashcardReviewStatus> = {};
  if (parsed.statuses && typeof parsed.statuses === "object") {
    for (const [k, v] of Object.entries(parsed.statuses)) {
      if (v === "got_it" || v === "review_later") {
        statuses[k] = v;
      }
    }
  }

  const customCards: CustomFlashcard[] = [];
  const seenCustom = new Set<string>();
  if (Array.isArray(parsed.customCards)) {
    for (const item of parsed.customCards) {
      if (!item || typeof item !== "object") continue;
      const id = sanitizeText((item as CustomFlashcard).id, 64);
      const front = sanitizeText((item as CustomFlashcard).front, 600);
      const back = sanitizeText((item as CustomFlashcard).back, 900);
      const tag = sanitizeText((item as CustomFlashcard).tag, 48) || "Personal";
      if (!id || !front || !back || seenCustom.has(id) || BUILTIN_ID_SET.has(id)) {
        continue;
      }
      seenCustom.add(id);
      const now = new Date().toISOString();
      customCards.push({
        id,
        tag,
        front,
        back,
        isCustom: true,
        createdAt:
          typeof (item as CustomFlashcard).createdAt === "string"
            ? (item as CustomFlashcard).createdAt
            : now,
        updatedAt:
          typeof (item as CustomFlashcard).updatedAt === "string"
            ? (item as CustomFlashcard).updatedAt
            : now,
      });
    }
  }

  const overrides: Record<string, FlashcardOverride> = {};
  if (parsed.overrides && typeof parsed.overrides === "object") {
    for (const [id, ov] of Object.entries(parsed.overrides)) {
      if (!BUILTIN_ID_SET.has(id) || !ov || typeof ov !== "object") continue;
      const front = sanitizeText((ov as FlashcardOverride).front, 600);
      const back = sanitizeText((ov as FlashcardOverride).back, 900);
      const tag = sanitizeText((ov as FlashcardOverride).tag, 48) || "Personal";
      if (!front || !back) continue;
      overrides[id] = {
        tag,
        front,
        back,
        updatedAt:
          typeof (ov as FlashcardOverride).updatedAt === "string"
            ? (ov as FlashcardOverride).updatedAt
            : new Date().toISOString(),
      };
    }
  }

  const hiddenIds: string[] = [];
  if (Array.isArray(parsed.hiddenIds)) {
    const seenHidden = new Set<string>();
    for (const id of parsed.hiddenIds) {
      if (typeof id === "string" && BUILTIN_ID_SET.has(id) && !seenHidden.has(id)) {
        seenHidden.add(id);
        hiddenIds.push(id);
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
    customCards,
    overrides,
    hiddenIds,
    updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : undefined,
  };
}

export function loadFlashcardsState(): FlashcardsState {
  if (typeof window === "undefined") {
    return normalizeFlashcardsState(null);
  }
  try {
    const raw = window.localStorage.getItem(FLASHCARDS_STORAGE_KEY);
    if (!raw) return normalizeFlashcardsState(null);
    return normalizeFlashcardsState(JSON.parse(raw));
  } catch {
    return normalizeFlashcardsState(null);
  }
}

export function saveFlashcardsState(
  state: FlashcardsState,
  options?: { silentSync?: boolean }
): void {
  if (typeof window === "undefined") return;
  const payload: FlashcardsState = {
    ...state,
    updatedAt: new Date().toISOString(),
  };
  safeSetLocalStorage(FLASHCARDS_STORAGE_KEY, JSON.stringify(payload));
  if (!options?.silentSync) {
    emitLocalMutation();
  }
}

/**
 * Resolves the full library (custom cards first, followed by built-in starter cards
 * with any user edits or hidden flags applied).
 */
export function resolveLibraryCards(state: FlashcardsState): ResolvedFlashcard[] {
  const hiddenSet = new Set(state.hiddenIds);
  const custom: ResolvedFlashcard[] = state.customCards.map((c) => ({
    ...c,
    isCustom: true,
    isEdited: false,
    isHidden: false,
  }));

  const builtin: ResolvedFlashcard[] = EMOTIONAL_MATURITY_DECK.map((base) => {
    const override = state.overrides[base.id];
    if (override) {
      return {
        id: base.id,
        tag: override.tag,
        front: override.front,
        back: override.back,
        isCustom: false,
        isEdited: true,
        isHidden: hiddenSet.has(base.id),
        updatedAt: override.updatedAt,
      };
    }
    return {
      ...base,
      isCustom: false,
      isEdited: false,
      isHidden: hiddenSet.has(base.id),
    };
  });

  return [...custom, ...builtin];
}

/**
 * Merges two FlashcardsState snapshots for zero-knowledge cross-device sync.
 */
export function mergeFlashcardsStates(
  localRaw: FlashcardsState,
  incomingRaw: FlashcardsState,
  tombstones?: Record<string, string>
): { merged: FlashcardsState; changed: boolean } {
  const local = normalizeFlashcardsState(localRaw);
  const incoming = normalizeFlashcardsState(incomingRaw);

  const isTombstoned = (id: string, ts?: string) => {
    const deletedAt = tombstones?.[`flashcards:${id}`];
    if (!deletedAt) return false;
    if (!ts) return true;
    return deletedAt >= ts;
  };

  // Merge custom cards by ID + freshest updatedAt
  const customMap = new Map<string, CustomFlashcard>();
  for (const c of local.customCards) {
    if (!isTombstoned(c.id, c.updatedAt)) {
      customMap.set(c.id, c);
    }
  }
  let changed = false;
  for (const c of incoming.customCards) {
    if (isTombstoned(c.id, c.updatedAt)) continue;
    const existing = customMap.get(c.id);
    if (!existing || c.updatedAt > existing.updatedAt) {
      customMap.set(c.id, c);
      changed = true;
    }
  }
  const customCards = Array.from(customMap.values()).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );

  // Merge overrides by freshest updatedAt
  const overrides: Record<string, FlashcardOverride> = { ...local.overrides };
  for (const [id, ov] of Object.entries(incoming.overrides)) {
    const curr = overrides[id];
    if (!curr || ov.updatedAt > curr.updatedAt) {
      overrides[id] = ov;
      changed = true;
    }
  }

  // Prefer fresher snapshot for review statuses and hiddenIds
  const localTs = local.updatedAt || "";
  const incomingTs = incoming.updatedAt || "";
  const incomingIsNewer = incomingTs > localTs;

  const statuses: Record<string, FlashcardReviewStatus> = incomingIsNewer
    ? { ...local.statuses, ...incoming.statuses }
    : { ...incoming.statuses, ...local.statuses };

  const hiddenIds = incomingIsNewer ? incoming.hiddenIds : local.hiddenIds;
  if (incomingIsNewer) changed = true;

  return {
    merged: {
      statuses,
      shuffled: local.shuffled,
      reviewLaterOnly: local.reviewLaterOnly,
      customCards,
      overrides,
      hiddenIds,
      updatedAt: incomingIsNewer ? incoming.updatedAt : local.updatedAt || new Date().toISOString(),
    },
    changed,
  };
}
