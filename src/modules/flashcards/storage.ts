"use client";

import type { DimensionId } from "@/modules/assessment/types";
import { safeSetLocalStorage } from "@/lib/storageHealth";
import { emitLocalMutation } from "@/lib/syncEvents";
import {
  DEFAULT_ACTIVE_DECK_IDS,
  EMOTIONAL_MATURITY_DECK,
  inferDimensionFromTag,
  type EmotionalMaturityCard,
} from "./deck";

export type FlashcardReviewStatus = "got_it" | "review_later";

const VALID_DIMENSIONS = new Set<DimensionId>([
  "ownership",
  "autonomy",
  "deescalation",
  "non_reactive",
  "direct_expression",
  "repair",
]);

function normalizeDimension(raw: unknown, fallbackTag: string): DimensionId {
  if (typeof raw === "string" && VALID_DIMENSIONS.has(raw as DimensionId)) {
    return raw as DimensionId;
  }
  return inferDimensionFromTag(fallbackTag);
}

export interface CustomFlashcard extends EmotionalMaturityCard {
  isCustom: true;
  createdAt: string;
  updatedAt: string;
}

export interface FlashcardOverride {
  dimension?: DimensionId;
  tag: string;
  front: string;
  back: string;
  updatedAt: string;
}

export interface ResolvedFlashcard extends EmotionalMaturityCard {
  isCustom: boolean;
  isEdited: boolean;
  /** True when the card is currently selected for the active Practice Deck */
  inDeck: boolean;
  /** Legacy alias kept for compatibility (`!inDeck`) */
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
  /** Ordered list of card IDs currently in the user's active Practice Deck */
  activeDeckIds: string[];
  /** Legacy field preserved cleanly for older clients during migration */
  hiddenIds: string[];
  updatedAt?: string;
}

export const FLASHCARDS_STORAGE_KEY = "lovemyself_em_flashcards_v1";

const BUILTIN_ID_SET = new Set(EMOTIONAL_MATURITY_DECK.map((c) => c.id));

const DEFAULT_STATE: FlashcardsState = {
  statuses: {},
  shuffled: false,
  reviewLaterOnly: false,
  customCards: [],
  overrides: {},
  activeDeckIds: [...DEFAULT_ACTIVE_DECK_IDS],
  hiddenIds: [],
};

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

/**
 * Picks a fresh, balanced 10-card deck spanning all 6 Emotional Maturity dimensions
 * (at least 1 from each dimension + 4 additional varied cards).
 */
export function buildBalancedRandomDeck(
  allCards: ResolvedFlashcard[],
  targetSize = 10
): string[] {
  if (allCards.length <= targetSize) return allCards.map((c) => c.id);

  const shuffle = <T,>(arr: T[]): T[] => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  const byDim = new Map<DimensionId, ResolvedFlashcard[]>();
  for (const c of allCards) {
    const list = byDim.get(c.dimension) || [];
    list.push(c);
    byDim.set(c.dimension, list);
  }

  const picked: string[] = [];
  const pickedSet = new Set<string>();

  // Guarantee at least 1 card from every represented dimension
  for (const list of byDim.values()) {
    const shuffledDim = shuffle(list);
    if (shuffledDim[0] && picked.length < targetSize) {
      picked.push(shuffledDim[0].id);
      pickedSet.add(shuffledDim[0].id);
    }
  }

  // Fill remaining slots from the rest of the library
  const remaining = shuffle(allCards.filter((c) => !pickedSet.has(c.id)));
  for (const card of remaining) {
    if (picked.length >= targetSize) break;
    picked.push(card.id);
    pickedSet.add(card.id);
  }

  return shuffle(picked);
}

export function normalizeFlashcardsState(raw: unknown): FlashcardsState {
  if (!raw || typeof raw !== "object") {
    return {
      ...DEFAULT_STATE,
      statuses: {},
      customCards: [],
      overrides: {},
      activeDeckIds: [...DEFAULT_ACTIVE_DECK_IDS],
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
      const dimension = normalizeDimension(
        (item as CustomFlashcard).dimension,
        tag
      );
      if (!id || !front || !back || seenCustom.has(id) || BUILTIN_ID_SET.has(id)) {
        continue;
      }
      seenCustom.add(id);
      const now = new Date().toISOString();
      customCards.push({
        id,
        dimension,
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
        dimension: normalizeDimension((ov as FlashcardOverride).dimension, tag),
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

  const validCardIdSet = new Set<string>([
    ...BUILTIN_ID_SET,
    ...customCards.map((c) => c.id),
  ]);

  let activeDeckIds: string[];
  if (Array.isArray(parsed.activeDeckIds)) {
    const seenActive = new Set<string>();
    activeDeckIds = [];
    for (const id of parsed.activeDeckIds) {
      if (typeof id === "string" && validCardIdSet.has(id) && !seenActive.has(id)) {
        seenActive.add(id);
        activeDeckIds.push(id);
      }
    }
  } else {
    // Seamless migration from older v1 state (10 starter cards minus legacy hiddenIds + custom cards)
    const hiddenSet = new Set(hiddenIds);
    activeDeckIds = [
      ...customCards.map((c) => c.id),
      ...DEFAULT_ACTIVE_DECK_IDS.filter((id) => !hiddenSet.has(id)),
    ];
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
    activeDeckIds,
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
 * Resolves the full library (custom cards first, followed by all 30 built-in cards
 * with user edits and active-deck membership applied).
 */
export function resolveLibraryCards(state: FlashcardsState): ResolvedFlashcard[] {
  const inDeckSet = new Set(state.activeDeckIds);
  const custom: ResolvedFlashcard[] = state.customCards.map((c) => {
    const inDeck = inDeckSet.has(c.id);
    return {
      ...c,
      isCustom: true,
      isEdited: false,
      inDeck,
      isHidden: !inDeck,
    };
  });

  const builtin: ResolvedFlashcard[] = EMOTIONAL_MATURITY_DECK.map((base) => {
    const override = state.overrides[base.id];
    const inDeck = inDeckSet.has(base.id);
    if (override) {
      return {
        id: base.id,
        dimension: override.dimension ?? base.dimension,
        tag: override.tag,
        front: override.front,
        back: override.back,
        isCustom: false,
        isEdited: true,
        inDeck,
        isHidden: !inDeck,
        updatedAt: override.updatedAt,
      };
    }
    return {
      ...base,
      isCustom: false,
      isEdited: false,
      inDeck,
      isHidden: !inDeck,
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

  // Prefer fresher snapshot for review statuses and activeDeckIds
  const localTs = local.updatedAt || "";
  const incomingTs = incoming.updatedAt || "";
  const incomingIsNewer = incomingTs > localTs;

  const statuses: Record<string, FlashcardReviewStatus> = incomingIsNewer
    ? { ...local.statuses, ...incoming.statuses }
    : { ...incoming.statuses, ...local.statuses };

  const validIds = new Set<string>([
    ...BUILTIN_ID_SET,
    ...customCards.map((c) => c.id),
  ]);
  const rawActiveIds = incomingIsNewer ? incoming.activeDeckIds : local.activeDeckIds;
  const activeDeckIds = rawActiveIds.filter((id) => validIds.has(id));
  const hiddenIds = incomingIsNewer ? incoming.hiddenIds : local.hiddenIds;
  if (incomingIsNewer) changed = true;

  return {
    merged: {
      statuses,
      shuffled: local.shuffled,
      reviewLaterOnly: local.reviewLaterOnly,
      customCards,
      overrides,
      activeDeckIds,
      hiddenIds,
      updatedAt: incomingIsNewer ? incoming.updatedAt : local.updatedAt || new Date().toISOString(),
    },
    changed,
  };
}
