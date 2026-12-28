"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowUpRight,
  BookCopy,
  Check,
  ChevronDown,
  Copy,
  Dices,
  Layers,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { EASE_PEACE, TRANSITION_BACKDROP } from "@/lib/motion";
import { sfx } from "@/lib/sfx";
import { safeSetLocalStorage } from "@/lib/storageHealth";
import { DimensionIcon } from "@/components/SemanticIcons";
import { ASSESSMENT_DIMENSIONS } from "@/modules/assessment/questions";
import type { DimensionId } from "@/modules/assessment/types";
import {
  CARD_STARTER_TEMPLATES,
  DEFAULT_ACTIVE_DECK_IDS,
  DIMENSION_DEFAULT_TAG,
  PRESET_CARD_TAGS,
  getTagToneClass,
} from "./deck";
import type { FlashcardReviewStatus, ResolvedFlashcard } from "./storage";

const NEW_CARD_DRAFT_KEY = "lovemyself_flashcard_new_draft_v2";

type DeckFilter = "all" | "in_deck" | "on_shelf";
type SortMode = "deck_first" | "dimension" | "needs_review" | "newest";

interface CardDraftPayload {
  dimension: DimensionId;
  tag: string;
  front: string;
  back: string;
}

const DIMENSION_META_MAP = new Map(
  ASSESSMENT_DIMENSIONS.map((d, idx) => [d.id, { ...d, order: idx }])
);

const PRESET_TAG_SET = new Set<string>(PRESET_CARD_TAGS);

const SORT_LABELS: Record<SortMode, string> = {
  deck_first: "In deck first",
  dimension: "By skill",
  needs_review: "Needs review",
  newest: "Newest first",
};

export interface IndexCardLibraryProps {
  cards: ResolvedFlashcard[];
  activeDeckIds: string[];
  activeCardId: string | null;
  statuses: Record<string, FlashcardReviewStatus>;
  externalEditCardId?: string | null;
  onClearExternalEdit?: () => void;
  onOpenChange?: (open: boolean) => void;
  onJumpToCard: (cardId: string) => void;
  onToggleInDeck: (cardId: string) => void;
  onAddMultipleToDeck: (cardIds: string[], label?: string) => void;
  onAddRandomCards: (count: number, dimensionFilter: DimensionId | "all") => void;
  onDealFreshDeck: () => void;
  onShuffleDeck: () => void;
  onResetDefaultDeck: () => void;
  onCycleCardStatus?: (
    cardId: string,
    e: React.MouseEvent | React.KeyboardEvent
  ) => void;
  onCreateCard: (input: {
    dimension: DimensionId;
    tag: string;
    front: string;
    back: string;
  }) => void;
  onUpdateCard: (
    cardId: string,
    input: { dimension: DimensionId; tag: string; front: string; back: string }
  ) => void;
  onDeleteCustomCard: (cardId: string) => void;
  onRestoreBuiltinCard: (cardId: string) => void;
}

export function IndexCardLibrary({
  cards,
  activeDeckIds,
  activeCardId,
  statuses,
  externalEditCardId,
  onClearExternalEdit,
  onOpenChange,
  onJumpToCard,
  onToggleInDeck,
  onAddMultipleToDeck,
  onAddRandomCards,
  onDealFreshDeck,
  onShuffleDeck,
  onResetDefaultDeck,
  onCreateCard,
  onUpdateCard,
  onDeleteCustomCard,
  onRestoreBuiltinCard,
}: IndexCardLibraryProps) {
  const prefersReducedMotion = useReducedMotion();

  const [isOpen, setIsOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [deckFilter, setDeckFilter] = useState<DeckFilter>("all");
  const [selectedDimension, setSelectedDimension] = useState<DimensionId | "all">("all");
  const [sortMode, setSortMode] = useState<SortMode>("deck_first");

  // Quiet header popovers (kept tucked away until asked for)
  const [openMenu, setOpenMenu] = useState<"deck" | "skill" | null>(null);

  // Composer / Editor state: null = closed, "new" = creating, cardId = editing existing
  const [editingTarget, setEditingTarget] = useState<string | null>(null);
  const [draftDimension, setDraftDimension] = useState<DimensionId>("autonomy");
  const [draftTag, setDraftTag] = useState<string>("Boundaries & Space");
  const [draftFront, setDraftFront] = useState("");
  const [draftBack, setDraftBack] = useState("");

  const modalBodyRef = useRef<HTMLDivElement | null>(null);
  const frontTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const deckMenuRef = useRef<HTMLDivElement | null>(null);
  const skillMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    onOpenChange?.(isOpen);
  }, [isOpen, onOpenChange]);

  // Close popovers on outside click
  useEffect(() => {
    if (!openMenu) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (openMenu === "deck" && deckMenuRef.current?.contains(target)) return;
      if (openMenu === "skill" && skillMenuRef.current?.contains(target)) return;
      setOpenMenu(null);
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [openMenu]);

  // Lock background scroll & support Escape cleanly
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (openMenu) {
          setOpenMenu(null);
          sfx.tick(450);
        } else if (editingTarget) {
          setEditingTarget(null);
          sfx.tick(450);
        } else {
          setIsOpen(false);
          sfx.tick(440);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, openMenu, editingTarget]);

  const activeDeckPosition = useMemo(() => {
    const map = new Map<string, number>();
    activeDeckIds.forEach((id, idx) => map.set(id, idx));
    return map;
  }, [activeDeckIds]);

  const stats = useMemo(() => {
    let inDeck = 0;
    let onShelf = 0;
    const byDimension: Record<DimensionId, { total: number; inDeck: number }> = {
      ownership: { total: 0, inDeck: 0 },
      autonomy: { total: 0, inDeck: 0 },
      deescalation: { total: 0, inDeck: 0 },
      non_reactive: { total: 0, inDeck: 0 },
      direct_expression: { total: 0, inDeck: 0 },
      repair: { total: 0, inDeck: 0 },
    };

    for (const c of cards) {
      if (c.inDeck) inDeck++;
      else onShelf++;
      const bucket = byDimension[c.dimension];
      if (bucket) {
        bucket.total++;
        if (c.inDeck) bucket.inDeck++;
      }
    }

    return {
      total: cards.length,
      inDeck,
      onShelf,
      byDimension,
    };
  }, [cards]);

  const isDefaultStarterDeck = useMemo(() => {
    if (activeDeckIds.length !== DEFAULT_ACTIVE_DECK_IDS.length) return false;
    const set = new Set(activeDeckIds);
    return DEFAULT_ACTIVE_DECK_IDS.every((id) => set.has(id));
  }, [activeDeckIds]);

  const shelfCardsForDimension = useMemo(
    () =>
      cards.filter(
        (c) =>
          !c.inDeck &&
          (selectedDimension === "all" || c.dimension === selectedDimension)
      ),
    [cards, selectedDimension]
  );

  // Persist unfinished "new card" draft locally
  useEffect(() => {
    if (editingTarget !== "new" || typeof window === "undefined") return;
    if (!draftFront.trim() && !draftBack.trim()) {
      try {
        window.localStorage.removeItem(NEW_CARD_DRAFT_KEY);
      } catch {
        // ignore
      }
      return;
    }
    const payload: CardDraftPayload = {
      dimension: draftDimension,
      tag: draftTag,
      front: draftFront,
      back: draftBack,
    };
    safeSetLocalStorage(NEW_CARD_DRAFT_KEY, JSON.stringify(payload));
  }, [editingTarget, draftDimension, draftTag, draftFront, draftBack]);

  const openModal = () => {
    setIsOpen(true);
    sfx.tick(520);
  };

  const closeModal = () => {
    setOpenMenu(null);
    setIsOpen(false);
    setEditingTarget(null);
    sfx.tick(440);
  };

  const openNewComposer = (seed?: CardDraftPayload) => {
    setOpenMenu(null);
    setIsOpen(true);
    setEditingTarget("new");

    if (seed) {
      setDraftDimension(seed.dimension);
      setDraftTag(seed.tag || DIMENSION_DEFAULT_TAG[seed.dimension]);
      setDraftFront(seed.front);
      setDraftBack(seed.back);
    } else {
      let restored: CardDraftPayload | null = null;
      if (typeof window !== "undefined") {
        try {
          const raw = window.localStorage.getItem(NEW_CARD_DRAFT_KEY);
          if (raw) {
            const parsed = JSON.parse(raw) as Partial<CardDraftPayload>;
            if (parsed && (parsed.front || parsed.back)) {
              const dim: DimensionId =
                parsed.dimension && DIMENSION_META_MAP.has(parsed.dimension)
                  ? parsed.dimension
                  : "autonomy";
              restored = {
                dimension: dim,
                tag:
                  typeof parsed.tag === "string" && parsed.tag.trim()
                    ? parsed.tag
                    : DIMENSION_DEFAULT_TAG[dim],
                front: typeof parsed.front === "string" ? parsed.front : "",
                back: typeof parsed.back === "string" ? parsed.back : "",
              };
            }
          }
        } catch {
          // ignore
        }
      }
      const defaultDim: DimensionId =
        restored?.dimension ??
        (selectedDimension !== "all" ? selectedDimension : "autonomy");
      setDraftDimension(defaultDim);
      setDraftTag(restored?.tag || DIMENSION_DEFAULT_TAG[defaultDim]);
      setDraftFront(restored?.front || "");
      setDraftBack(restored?.back || "");
    }

    sfx.tick(540);
    window.setTimeout(() => {
      modalBodyRef.current?.scrollTo({ top: 0, behavior: "smooth" });
      frontTextareaRef.current?.focus();
    }, 90);
  };

  const openEditComposer = (card: ResolvedFlashcard) => {
    setOpenMenu(null);
    setIsOpen(true);
    setEditingTarget(card.id);
    setDraftDimension(card.dimension);
    setDraftTag(card.tag);
    setDraftFront(card.front);
    setDraftBack(card.back);
    sfx.tick(520);
    window.setTimeout(() => {
      modalBodyRef.current?.scrollTo({ top: 0, behavior: "smooth" });
      frontTextareaRef.current?.focus();
    }, 90);
  };

  useEffect(() => {
    if (!externalEditCardId) return;
    if (externalEditCardId === "__open__") {
      setIsOpen(true);
      sfx.tick(520);
    } else if (externalEditCardId === "__new__") {
      openNewComposer();
    } else {
      const target = cards.find((c) => c.id === externalEditCardId);
      if (target) openEditComposer(target);
    }
    onClearExternalEdit?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalEditCardId]);

  const closeComposer = (clearDraft = false) => {
    setEditingTarget(null);
    if (clearDraft && typeof window !== "undefined") {
      try {
        window.localStorage.removeItem(NEW_CARD_DRAFT_KEY);
      } catch {
        // ignore
      }
    }
  };

  const canSaveDraft = draftFront.trim().length > 0 && draftBack.trim().length > 0;

  const handleSaveComposer = () => {
    if (!canSaveDraft || !editingTarget) return;
    const cleanInput = {
      dimension: draftDimension,
      tag: draftTag.trim().slice(0, 36) || DIMENSION_DEFAULT_TAG[draftDimension],
      front: draftFront.trim().slice(0, 600),
      back: draftBack.trim().slice(0, 900),
    };

    if (editingTarget === "new") {
      onCreateCard(cleanInput);
      closeComposer(true);
    } else {
      onUpdateCard(editingTarget, cleanInput);
      closeComposer(false);
    }
  };

  const handleComposerKeyDown = (e: React.KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      handleSaveComposer();
    }
  };

  const handleJumpAndClose = (cardId: string) => {
    setOpenMenu(null);
    setIsOpen(false);
    setEditingTarget(null);
    onJumpToCard(cardId);
  };

  const editingCardRecord = useMemo(
    () =>
      editingTarget && editingTarget !== "new"
        ? cards.find((c) => c.id === editingTarget) ?? null
        : null,
    [cards, editingTarget]
  );

  const filteredAndSortedCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = cards.filter((card) => {
      if (deckFilter === "in_deck" && !card.inDeck) return false;
      if (deckFilter === "on_shelf" && card.inDeck) return false;
      if (selectedDimension !== "all" && card.dimension !== selectedDimension) {
        return false;
      }

      if (!q) return true;
      const dimMeta = DIMENSION_META_MAP.get(card.dimension);
      return (
        card.front.toLowerCase().includes(q) ||
        card.back.toLowerCase().includes(q) ||
        card.tag.toLowerCase().includes(q) ||
        (dimMeta?.label.toLowerCase().includes(q) ?? false) ||
        (dimMeta?.shortLabel.toLowerCase().includes(q) ?? false)
      );
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      if (sortMode === "deck_first") {
        if (a.inDeck !== b.inDeck) return a.inDeck ? -1 : 1;
        if (a.inDeck && b.inDeck) {
          return (
            (activeDeckPosition.get(a.id) ?? 999) -
            (activeDeckPosition.get(b.id) ?? 999)
          );
        }
        return (
          (DIMENSION_META_MAP.get(a.dimension)?.order ?? 99) -
          (DIMENSION_META_MAP.get(b.dimension)?.order ?? 99)
        );
      }

      if (sortMode === "dimension") {
        const dimDiff =
          (DIMENSION_META_MAP.get(a.dimension)?.order ?? 99) -
          (DIMENSION_META_MAP.get(b.dimension)?.order ?? 99);
        if (dimDiff !== 0) return dimDiff;
        if (a.inDeck !== b.inDeck) return a.inDeck ? -1 : 1;
        return 0;
      }

      if (sortMode === "needs_review") {
        const rank = (id: string) => {
          const st = statuses[id];
          if (st === "review_later") return 0;
          if (!st) return 1;
          return 2;
        };
        const rDiff = rank(a.id) - rank(b.id);
        if (rDiff !== 0) return rDiff;
        if (a.inDeck !== b.inDeck) return a.inDeck ? -1 : 1;
        return 0;
      }

      // newest
      if (a.isCustom !== b.isCustom) return a.isCustom ? -1 : 1;
      const aTime = a.updatedAt ? Date.parse(a.updatedAt) : 0;
      const bTime = b.updatedAt ? Date.parse(b.updatedAt) : 0;
      if (aTime !== bTime) return bTime - aTime;
      if (a.inDeck !== b.inDeck) return a.inDeck ? -1 : 1;
      return 0;
    });

    return sorted;
  }, [cards, deckFilter, selectedDimension, searchQuery, sortMode, statuses, activeDeckPosition]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    selectedDimension !== "all" ||
    deckFilter !== "all";

  const selectedDimensionMeta =
    selectedDimension !== "all" ? DIMENSION_META_MAP.get(selectedDimension) ?? null : null;

  const randomAddCount = Math.min(3, shelfCardsForDimension.length);

  return (
    <section aria-label="Index Card Library" className="pt-1">
      {/* ==================== QUIET TRIGGER BAR ==================== */}
      <button
        type="button"
        onClick={openModal}
        className="hidden sm:flex group w-full rounded-2xl border border-[var(--border-subtle)] bg-white/[0.015] hover:bg-white/[0.04] hover:border-[var(--border-strong)] px-4 sm:px-5 py-3.5 sm:py-4 items-center justify-between gap-3 text-left transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-white/[0.03] text-zinc-300">
            <BookCopy className="h-4 w-4 text-emerald-300/85" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium text-zinc-100">
                Index Card Library
              </span>
              <span className="text-xs text-zinc-500">
                {stats.inDeck} of {stats.total} in deck
              </span>
            </div>
            <p className="text-xs text-zinc-500 truncate mt-0.5">
              Swap cards in or out, explore by skill, or write your own.
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] group-hover:bg-white/[0.07] px-2.5 py-1 text-[11px] text-zinc-400 group-hover:text-zinc-100 transition-colors shrink-0">
          <span>Open</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </span>
      </button>

      {/* ==================== CALM FLOATING LIBRARY MODAL ==================== */}
      {mounted &&
        createPortal(
          <AnimatePresence>
            {isOpen && (
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="index-card-library-title"
                className="fixed inset-0 z-[115] flex items-center justify-center p-3 sm:p-6"
              >
                {/* Frosted Backdrop */}
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={TRANSITION_BACKDROP}
                  onClick={closeModal}
                  className="fixed inset-0 bg-black/65 backdrop-blur-sm"
                />

                {/* Centered Floating Modal */}
                <motion.div
                  initial={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, y: 12, scale: 0.985 }
                  }
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, y: 10, scale: 0.985 }
                  }
                  transition={{ duration: 0.28, ease: EASE_PEACE }}
                  className="relative z-10 flex w-full max-w-4xl max-h-[86vh] flex-col overflow-hidden rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] shadow-2xl"
                >
                  {/* ---------- Calm 2-Row Sticky Header (stacks cleanly on mobile) ---------- */}
                  <div className="shrink-0 border-b border-[var(--border-subtle)] px-4 sm:px-7 pt-4 sm:pt-5 pb-3.5 sm:pb-4 space-y-3">
                    {/* Row 1: Title + Deck Menu + New Card + Close */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
                      <div className="flex items-start justify-between gap-3 min-w-0">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                            <h2
                              id="index-card-library-title"
                              className="font-serif-soft text-xl sm:text-2xl text-zinc-50 leading-tight"
                            >
                              Index Card Library
                            </h2>
                            <span className="text-xs text-zinc-500 whitespace-nowrap">
                              {stats.inDeck} of {stats.total} in deck
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={closeModal}
                          aria-label="Close Index Card Library"
                          className="sm:hidden flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.08] transition-colors cursor-pointer"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {/* Quiet Deck Options Popover (Fresh 10, +3 random, Shuffle, Sort, Reset) */}
                        <div ref={deckMenuRef} className="relative">
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenu((m) => (m === "deck" ? null : "deck"));
                              sfx.tick(500);
                            }}
                            aria-expanded={openMenu === "deck"}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-colors cursor-pointer ${
                              openMenu === "deck"
                                ? "border-[var(--border-strong)] bg-white/[0.1] text-zinc-50"
                                : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-300 hover:text-zinc-100 hover:bg-white/[0.06]"
                            }`}
                          >
                            <SlidersHorizontal className="h-3.5 w-3.5 opacity-80" />
                            <span>Deck</span>
                            <ChevronDown className="h-3 w-3 opacity-60" />
                          </button>

                          <AnimatePresence>
                            {openMenu === "deck" && (
                              <motion.div
                                initial={{ opacity: 0, y: 6, scale: 0.98 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: 4, scale: 0.98 }}
                                transition={{ duration: 0.16, ease: EASE_PEACE }}
                                className="absolute right-0 mt-2 w-60 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1.5 shadow-2xl z-30"
                              >
                                <div className="px-2.5 pt-1.5 pb-1 text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                                  Curate deck
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDealFreshDeck();
                                    setOpenMenu(null);
                                  }}
                                  className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs text-zinc-200 hover:bg-white/[0.06] transition-colors cursor-pointer"
                                >
                                  <Layers className="h-3.5 w-3.5 text-amber-300/80 shrink-0" />
                                  <div className="min-w-0">
                                    <div className="font-medium text-zinc-100">Deal a fresh 10</div>
                                    <div className="text-[11px] text-zinc-500">
                                      Balanced across all 6 skills
                                    </div>
                                  </div>
                                </button>

                                <button
                                  type="button"
                                  disabled={randomAddCount === 0}
                                  onClick={() => {
                                    onAddRandomCards(3, selectedDimension);
                                    setOpenMenu(null);
                                  }}
                                  className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs text-zinc-200 hover:bg-white/[0.06] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                  <Dices className="h-3.5 w-3.5 text-emerald-300/80 shrink-0" />
                                  <div className="min-w-0">
                                    <div className="font-medium text-zinc-100">
                                      {randomAddCount === 0
                                        ? "All cards already in deck"
                                        : selectedDimensionMeta
                                          ? `Add ${randomAddCount} random ${selectedDimensionMeta.shortLabel}`
                                          : `Add ${randomAddCount} random cards`}
                                    </div>
                                    <div className="text-[11px] text-zinc-500">
                                      Pull quietly from the shelf
                                    </div>
                                  </div>
                                </button>

                                <button
                                  type="button"
                                  disabled={stats.inDeck <= 1}
                                  onClick={() => {
                                    onShuffleDeck();
                                    setOpenMenu(null);
                                  }}
                                  className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs text-zinc-200 hover:bg-white/[0.06] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                  <Shuffle className="h-3.5 w-3.5 text-sky-300/80 shrink-0" />
                                  <span>Shuffle active deck</span>
                                </button>

                                {!isDefaultStarterDeck && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onResetDefaultDeck();
                                      setOpenMenu(null);
                                    }}
                                    className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition-colors cursor-pointer"
                                  >
                                    <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                                    <span>Reset to starter 10</span>
                                  </button>
                                )}

                                <div className="my-1.5 border-t border-[var(--border-subtle)]" />
                                <div className="px-2.5 pt-1 pb-1 text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                                  Sort library
                                </div>
                                {(Object.keys(SORT_LABELS) as SortMode[]).map((mode) => (
                                  <button
                                    key={mode}
                                    type="button"
                                    onClick={() => {
                                      setSortMode(mode);
                                      setOpenMenu(null);
                                      sfx.tick(490);
                                    }}
                                    className="w-full flex items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs text-zinc-300 hover:text-zinc-100 hover:bg-white/[0.06] transition-colors cursor-pointer"
                                  >
                                    <span>{SORT_LABELS[mode]}</span>
                                    {sortMode === mode && (
                                      <Check className="h-3.5 w-3.5 text-emerald-300" />
                                    )}
                                  </button>
                                ))}
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            if (editingTarget === "new") closeComposer(false);
                            else openNewComposer();
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>New card</span>
                        </button>

                        <button
                          type="button"
                          onClick={closeModal}
                          aria-label="Close Index Card Library"
                          className="hidden sm:flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.08] transition-colors cursor-pointer"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {/* Row 2: Single Calm Filter Bar (View Switch + Skill Picker + Quiet Search) */}
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                      {/* Segmented Deck View Switch */}
                      <div className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-white/[0.02] p-0.5 self-start sm:self-auto shrink-0">
                        {(
                          [
                            { id: "all", label: `All (${stats.total})` },
                            { id: "in_deck", label: `In deck (${stats.inDeck})` },
                            { id: "on_shelf", label: `Shelf (${stats.onShelf})` },
                          ] as Array<{ id: DeckFilter; label: string }>
                        ).map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => {
                              setDeckFilter(tab.id);
                              sfx.tick(490);
                            }}
                            className={`rounded-full px-3 py-1 text-xs transition-colors cursor-pointer ${
                              deckFilter === tab.id
                                ? "bg-white/[0.12] text-zinc-50 font-medium"
                                : "text-zinc-400 hover:text-zinc-200"
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>

                      {/* Skill Picker Dropdown (keeps all 6 skills serene & single-line) */}
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        <div ref={skillMenuRef} className="relative shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenu((m) => (m === "skill" ? null : "skill"));
                              sfx.tick(500);
                            }}
                            aria-expanded={openMenu === "skill"}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-colors cursor-pointer ${
                              selectedDimension !== "all"
                                ? "border-emerald-400/35 bg-emerald-500/12 text-emerald-100 font-medium"
                                : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-300 hover:text-zinc-100 hover:bg-white/[0.05]"
                            }`}
                          >
                            {selectedDimensionMeta ? (
                              <>
                                <DimensionIcon
                                  dimension={selectedDimensionMeta.id}
                                  className="h-3.5 w-3.5 opacity-85"
                                />
                                <span>{selectedDimensionMeta.shortLabel}</span>
                              </>
                            ) : (
                              <span>All skills</span>
                            )}
                            <ChevronDown className="h-3 w-3 opacity-60" />
                          </button>

                          <AnimatePresence>
                            {openMenu === "skill" && (
                              <motion.div
                                initial={{ opacity: 0, y: 6, scale: 0.98 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: 4, scale: 0.98 }}
                                transition={{ duration: 0.16, ease: EASE_PEACE }}
                                className="absolute left-0 mt-2 w-60 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1.5 shadow-2xl z-30"
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedDimension("all");
                                    setOpenMenu(null);
                                    sfx.tick(470);
                                  }}
                                  className="w-full flex items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs text-zinc-200 hover:bg-white/[0.06] transition-colors cursor-pointer"
                                >
                                  <span>All 6 skills</span>
                                  {selectedDimension === "all" && (
                                    <Check className="h-3.5 w-3.5 text-emerald-300" />
                                  )}
                                </button>
                                <div className="my-1 border-t border-[var(--border-subtle)]" />
                                {ASSESSMENT_DIMENSIONS.map((dim) => {
                                  const bucket = stats.byDimension[dim.id];
                                  const active = selectedDimension === dim.id;
                                  return (
                                    <button
                                      key={dim.id}
                                      type="button"
                                      onClick={() => {
                                        setSelectedDimension(dim.id);
                                        setOpenMenu(null);
                                        sfx.tick(505);
                                      }}
                                      className="w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs text-zinc-300 hover:text-zinc-100 hover:bg-white/[0.06] transition-colors cursor-pointer"
                                    >
                                      <span className="inline-flex items-center gap-2 min-w-0">
                                        <DimensionIcon
                                          dimension={dim.id}
                                          className="h-3.5 w-3.5 opacity-80 shrink-0"
                                        />
                                        <span className={active ? "text-zinc-50 font-medium" : ""}>
                                          {dim.shortLabel}
                                        </span>
                                      </span>
                                      <span className="text-[11px] text-zinc-500 tabular-nums">
                                        {bucket.inDeck}/{bucket.total}
                                      </span>
                                    </button>
                                  );
                                })}
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>

                        {/* Contextual one-click bulk add when exploring a specific skill */}
                        {selectedDimensionMeta && shelfCardsForDimension.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              onAddMultipleToDeck(
                                shelfCardsForDimension.map((c) => c.id),
                                selectedDimensionMeta.shortLabel
                              )
                            }
                            className="shrink-0 inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/10 hover:bg-emerald-500/18 px-2.5 py-1.5 text-[11px] text-emerald-200 transition-colors cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                            <span>Add all ({shelfCardsForDimension.length})</span>
                          </button>
                        )}

                        {/* Quiet Search Input */}
                        <div className="relative flex-1 min-w-[140px]">
                          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-500" />
                          <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Search cards..."
                            className="w-full rounded-full border border-[var(--border-subtle)] bg-white/[0.02] pl-8 pr-7 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[var(--border-strong)] focus:bg-white/[0.04] transition-colors"
                          />
                          {searchQuery && (
                            <button
                              type="button"
                              onClick={() => setSearchQuery("")}
                              aria-label="Clear search"
                              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-zinc-500 hover:text-zinc-200 transition-colors cursor-pointer"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* ---------- Spacious Scrollable Modal Body ---------- */}
                  <div
                    ref={modalBodyRef}
                    className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-7 py-5 sm:py-6 space-y-5"
                  >
                    {/* Inline Composer / Editor Drawer */}
                    <AnimatePresence initial={false}>
                      {editingTarget && (
                        <motion.div
                          key={`composer-${editingTarget}`}
                          initial={
                            prefersReducedMotion
                              ? { opacity: 0 }
                              : { opacity: 0, y: -6 }
                          }
                          animate={{ opacity: 1, y: 0 }}
                          exit={
                            prefersReducedMotion
                              ? { opacity: 0 }
                              : { opacity: 0, y: -6 }
                          }
                          transition={{ duration: 0.22, ease: EASE_PEACE }}
                          onKeyDown={handleComposerKeyDown}
                          className="rounded-2xl border border-emerald-400/35 bg-[var(--bg-surface)] p-5 space-y-4 shadow-lg"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-medium text-zinc-100">
                              {editingTarget === "new"
                                ? "Write a new index card"
                                : "Edit index card"}
                            </span>
                            <button
                              type="button"
                              onClick={() => closeComposer(false)}
                              aria-label="Close card editor"
                              className="rounded-full p-1 text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06] transition-colors cursor-pointer"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>

                          {editingTarget === "new" &&
                            !draftFront.trim() &&
                            !draftBack.trim() && (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500 mr-1">
                                  <Sparkles className="h-3 w-3 text-emerald-300/75" />
                                  Start from:
                                </span>
                                {CARD_STARTER_TEMPLATES.map((tpl) => (
                                  <button
                                    key={tpl.label}
                                    type="button"
                                    onClick={() => {
                                      setDraftDimension(tpl.dimension);
                                      setDraftTag(tpl.tag);
                                      setDraftFront(tpl.front);
                                      setDraftBack(tpl.back);
                                      sfx.tick(520);
                                      frontTextareaRef.current?.focus();
                                    }}
                                    className="rounded-full border border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.06] px-2.5 py-1 text-[11px] text-zinc-300 hover:text-zinc-100 transition-colors cursor-pointer"
                                  >
                                    {tpl.label}
                                  </button>
                                ))}
                              </div>
                            )}

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <label className="block space-y-1.5">
                              <span className="block text-[11px] uppercase tracking-[0.12em] text-zinc-400">
                                Front · Prompt
                              </span>
                              <textarea
                                ref={frontTextareaRef}
                                rows={3}
                                maxLength={600}
                                value={draftFront}
                                onChange={(e) => setDraftFront(e.target.value)}
                                placeholder="A moment, trigger, or question to pause on..."
                                className="w-full resize-none rounded-xl border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2.5 text-sm leading-relaxed text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[var(--border-strong)] focus:bg-white/[0.04] transition-colors"
                              />
                            </label>

                            <label className="block space-y-1.5">
                              <span className="block text-[11px] uppercase tracking-[0.12em] text-emerald-300/80">
                                Back · Grounded takeaway
                              </span>
                              <textarea
                                rows={3}
                                maxLength={900}
                                value={draftBack}
                                onChange={(e) => setDraftBack(e.target.value)}
                                placeholder="What helps you stay steady, kind, and clear..."
                                className="w-full resize-none rounded-xl border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2.5 text-sm leading-relaxed text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400/40 focus:bg-white/[0.04] transition-colors"
                              />
                            </label>
                          </div>

                          <div className="space-y-2">
                            <span className="block text-[11px] uppercase tracking-[0.12em] text-zinc-500">
                              Skill
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {ASSESSMENT_DIMENSIONS.map((dim) => (
                                <button
                                  key={dim.id}
                                  type="button"
                                  onClick={() => {
                                    setDraftDimension(dim.id);
                                    if (!draftTag.trim() || PRESET_TAG_SET.has(draftTag)) {
                                      setDraftTag(DIMENSION_DEFAULT_TAG[dim.id]);
                                    }
                                    sfx.tick(500);
                                  }}
                                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
                                    draftDimension === dim.id
                                      ? "border-emerald-400/40 bg-emerald-500/14 text-emerald-100 font-medium"
                                      : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-200"
                                  }`}
                                >
                                  <DimensionIcon dimension={dim.id} className="h-3 w-3" />
                                  <span>{dim.shortLabel}</span>
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[11px] uppercase tracking-[0.12em] text-zinc-500">
                              Label
                            </span>
                            <input
                              type="text"
                              maxLength={36}
                              value={draftTag}
                              onChange={(e) => setDraftTag(e.target.value)}
                              placeholder="Short label..."
                              aria-label="Card label"
                              className={`w-44 rounded-full border px-3 py-1 text-[11px] focus:outline-none transition-colors ${getTagToneClass(
                                draftTag
                              )}`}
                            />
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
                            <div>
                              {editingCardRecord?.isEdited && !editingCardRecord.isCustom && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onRestoreBuiltinCard(editingCardRecord.id);
                                    closeComposer(false);
                                  }}
                                  className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-100 transition-colors cursor-pointer"
                                >
                                  <RotateCcw className="h-3 w-3" />
                                  <span>Restore original</span>
                                </button>
                              )}
                            </div>

                            <div className="flex items-center gap-2 ml-auto">
                              <button
                                type="button"
                                onClick={() => closeComposer(editingTarget === "new")}
                                className="rounded-full border border-[var(--border-subtle)] px-3.5 py-1.5 text-xs text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05] transition-colors cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={handleSaveComposer}
                                disabled={!canSaveDraft}
                                className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-1.5 text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                <Check className="h-3.5 w-3.5" />
                                <span>
                                  {editingTarget === "new" ? "Add to deck" : "Save changes"}
                                </span>
                              </button>
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Spacious Index Card Grid */}
                    {filteredAndSortedCards.length === 0 ? (
                      <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.015] px-5 py-14 text-center space-y-2.5">
                        <p className="text-sm text-zinc-300">
                          {hasActiveFilters
                            ? "No cards match this view."
                            : "Your shelf is open."}
                        </p>
                        {hasActiveFilters ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSearchQuery("");
                              setSelectedDimension("all");
                              setDeckFilter("all");
                              sfx.tick(460);
                            }}
                            className="text-xs text-emerald-300 hover:text-emerald-200 transition-colors cursor-pointer"
                          >
                            Show all cards
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openNewComposer()}
                            className="text-xs text-emerald-300 hover:text-emerald-200 transition-colors cursor-pointer"
                          >
                            Write your first card
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {filteredAndSortedCards.map((card) => {
                          const isTopOfDeck = card.inDeck && card.id === activeCardId;
                          const cardStatus = statuses[card.id] ?? null;
                          const isBeingEdited = editingTarget === card.id;
                          const dimMeta = DIMENSION_META_MAP.get(card.dimension);

                          return (
                            <article
                              key={card.id}
                              className={`group rounded-2xl border bg-[var(--bg-surface)] p-5 flex flex-col justify-between gap-4 transition-colors ${
                                isBeingEdited
                                  ? "border-emerald-400/55 bg-emerald-500/[0.05]"
                                  : card.inDeck
                                    ? "border-emerald-400/22 hover:border-emerald-400/40"
                                    : "border-[var(--border-subtle)] opacity-85 hover:opacity-100 hover:border-[var(--border-strong)]"
                              }`}
                            >
                              <div className="space-y-3">
                                {/* Quiet Header: 1 soft skill label + 1 clear deck toggle */}
                                <div className="flex items-center justify-between gap-3">
                                  <div className="flex items-center gap-1.5 text-[11px] text-zinc-400 min-w-0 truncate">
                                    <DimensionIcon
                                      dimension={card.dimension}
                                      className="h-3.5 w-3.5 text-zinc-500 shrink-0"
                                    />
                                    <span className="truncate">
                                      {dimMeta?.shortLabel ?? card.dimension}
                                    </span>
                                    {card.isCustom && (
                                      <span className="text-zinc-600">· Yours</span>
                                    )}
                                    {cardStatus === "review_later" && (
                                      <span className="text-amber-300/80">· Later</span>
                                    )}
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => onToggleInDeck(card.id)}
                                    aria-pressed={card.inDeck}
                                    title={
                                      card.inDeck
                                        ? "In your active deck (click to put back on shelf)"
                                        : "Add card to your active practice deck"
                                    }
                                    className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                                      card.inDeck
                                        ? "border-emerald-400/30 bg-emerald-500/12 text-emerald-200 hover:border-zinc-500/40 hover:bg-white/[0.06] hover:text-zinc-200"
                                        : "border-[var(--border-subtle)] bg-white/[0.03] text-zinc-300 hover:border-[var(--border-strong)] hover:bg-white/[0.09] hover:text-zinc-50"
                                    }`}
                                  >
                                    {card.inDeck ? (
                                      <>
                                        <Check className="h-3 w-3" />
                                        <span>In deck</span>
                                      </>
                                    ) : (
                                      <>
                                        <Plus className="h-3 w-3" />
                                        <span>Add</span>
                                      </>
                                    )}
                                  </button>
                                </div>

                                {/* Spacious Card Content (click to jump straight into practicing) */}
                                <div
                                  role="button"
                                  tabIndex={0}
                                  onClick={() => handleJumpAndClose(card.id)}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter" || e.key === " ") {
                                      e.preventDefault();
                                      handleJumpAndClose(card.id);
                                    }
                                  }}
                                  className="space-y-2.5 text-left focus:outline-none cursor-pointer"
                                >
                                  <p className="font-serif-soft text-[16px] leading-snug text-zinc-100">
                                    {card.front}
                                  </p>
                                  <p className="text-[13px] leading-relaxed text-zinc-400">
                                    {card.back}
                                  </p>
                                </div>
                              </div>

                              {/* Whisper-quiet Footer (softly reveals on hover, always gentle on touch) */}
                              <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-zinc-500">
                                <button
                                  type="button"
                                  onClick={() => handleJumpAndClose(card.id)}
                                  className="inline-flex items-center gap-1 text-zinc-500 group-hover:text-zinc-200 transition-colors cursor-pointer"
                                >
                                  <ArrowUpRight className="h-3 w-3" />
                                  <span>
                                    {isTopOfDeck
                                      ? "Currently on deck"
                                      : card.inDeck
                                        ? "Practice"
                                        : "Add & practice"}
                                  </span>
                                </button>

                                <div className="flex items-center gap-1 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity duration-200">
                                  <button
                                    type="button"
                                    onClick={() => openEditComposer(card)}
                                    title="Edit card"
                                    aria-label="Edit card"
                                    className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition-colors cursor-pointer"
                                  >
                                    <Pencil className="h-3 w-3" />
                                    <span>Edit</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      openNewComposer({
                                        dimension: card.dimension,
                                        tag: card.tag,
                                        front: card.front,
                                        back: card.back,
                                      })
                                    }
                                    title="Duplicate as custom card"
                                    aria-label="Duplicate card"
                                    className="inline-flex items-center justify-center rounded-full p-1.5 text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.06] transition-colors cursor-pointer"
                                  >
                                    <Copy className="h-3 w-3" />
                                  </button>

                                  {card.isEdited && !card.isCustom && (
                                    <button
                                      type="button"
                                      onClick={() => onRestoreBuiltinCard(card.id)}
                                      title="Restore original wording"
                                      aria-label="Restore original wording"
                                      className="inline-flex items-center justify-center rounded-full p-1.5 text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.06] transition-colors cursor-pointer"
                                    >
                                      <RotateCcw className="h-3 w-3" />
                                    </button>
                                  )}

                                  {card.isCustom && (
                                    <button
                                      type="button"
                                      onClick={() => onDeleteCustomCard(card.id)}
                                      title="Delete custom card"
                                      aria-label="Delete custom card"
                                      className="inline-flex items-center justify-center rounded-full p-1.5 text-zinc-500 hover:text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* ---------- Quiet Modal Footer ---------- */}
                  <div className="shrink-0 flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] px-5 sm:px-7 py-3.5 text-xs text-zinc-500">
                    <span>
                      Keep as many or as few cards in your deck as feel supportive today.
                    </span>
                    <button
                      type="button"
                      onClick={closeModal}
                      className="rounded-full border border-[var(--border-strong)] bg-white/[0.04] hover:bg-white/[0.09] px-4 py-1.5 text-xs font-medium text-zinc-100 transition-colors cursor-pointer shrink-0"
                    >
                      Done
                    </button>
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </section>
  );
}
