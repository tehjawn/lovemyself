"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowUpDown,
  ArrowUpRight,
  BookCopy,
  Bookmark,
  Check,
  Copy,
  Dices,
  Layers,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Shuffle,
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

type DeckFilter = "all" | "in_deck" | "on_shelf" | "review_later" | "got_it" | "custom";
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
  onCycleCardStatus,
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

  // Composer / Editor state: null = closed, "new" = creating, cardId = editing existing
  const [editingTarget, setEditingTarget] = useState<string | null>(null);
  const [draftDimension, setDraftDimension] = useState<DimensionId>("autonomy");
  const [draftTag, setDraftTag] = useState<string>("Boundaries & Space");
  const [draftFront, setDraftFront] = useState("");
  const [draftBack, setDraftBack] = useState("");

  const modalBodyRef = useRef<HTMLDivElement | null>(null);
  const frontTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    onOpenChange?.(isOpen);
  }, [isOpen, onOpenChange]);

  // Lock background scroll & support Escape cleanly
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (editingTarget) {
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
  }, [isOpen, editingTarget]);

  const activeDeckPosition = useMemo(() => {
    const map = new Map<string, number>();
    activeDeckIds.forEach((id, idx) => map.set(id, idx));
    return map;
  }, [activeDeckIds]);

  const stats = useMemo(() => {
    let inDeck = 0;
    let onShelf = 0;
    let custom = 0;
    let gotIt = 0;
    let reviewLater = 0;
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
      if (c.isCustom) custom++;
      const st = statuses[c.id];
      if (st === "got_it") gotIt++;
      else if (st === "review_later") reviewLater++;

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
      custom,
      gotIt,
      reviewLater,
      byDimension,
    };
  }, [cards, statuses]);

  // Check if current active deck differs from the default starter 10
  const isDefaultStarterDeck = useMemo(() => {
    if (activeDeckIds.length !== DEFAULT_ACTIVE_DECK_IDS.length) return false;
    const set = new Set(activeDeckIds);
    return DEFAULT_ACTIVE_DECK_IDS.every((id) => set.has(id));
  }, [activeDeckIds]);

  // Shelf cards matching the currently selected dimension (for "+ Add 3 random" and "+ Add all")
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
    setIsOpen(false);
    setEditingTarget(null);
    sfx.tick(440);
  };

  const openNewComposer = (seed?: CardDraftPayload) => {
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

  // Support external triggers (e.g. empty-deck "Write a card" or "Open Library")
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
      if (deckFilter === "got_it" && statuses[card.id] !== "got_it") return false;
      if (deckFilter === "review_later" && statuses[card.id] !== "review_later") {
        return false;
      }
      if (deckFilter === "custom" && !card.isCustom) return false;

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
        const dimDiff =
          (DIMENSION_META_MAP.get(a.dimension)?.order ?? 99) -
          (DIMENSION_META_MAP.get(b.dimension)?.order ?? 99);
        return dimDiff;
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

  const summaryPill =
    stats.custom > 0
      ? `${stats.inDeck} in deck · ${stats.total} in library (${stats.custom} yours)`
      : `${stats.inDeck} in deck · ${stats.total} in library`;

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
        className="group w-full rounded-2xl border border-[var(--border-subtle)] bg-white/[0.015] hover:bg-white/[0.04] hover:border-[var(--border-strong)] px-4 sm:px-5 py-3.5 sm:py-4 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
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
              <span className="rounded-full border border-[var(--border-subtle)] bg-white/[0.03] px-2 py-0.5 text-[11px] text-zinc-400">
                {stats.inDeck} in deck · {stats.total} total
              </span>
            </div>
            <p className="text-xs text-zinc-500 truncate mt-0.5">
              Choose which cards are in your deck, deal a fresh set, or write your own.
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] group-hover:bg-white/[0.07] px-2.5 py-1 text-[11px] text-zinc-400 group-hover:text-zinc-100 transition-colors shrink-0">
          <span>Curate</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </span>
      </button>

      {/* ==================== ROBUST FLOATING LIBRARY MODAL ==================== */}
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

                {/* Centered Floating Modal Container */}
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
                  className="relative z-10 flex w-full max-w-4xl max-h-[88vh] flex-col overflow-hidden rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] shadow-2xl"
                >
                  {/* ---------- Sticky Modal Header ---------- */}
                  <div className="shrink-0 border-b border-[var(--border-subtle)] px-5 sm:px-7 pt-5 pb-4 space-y-3.5">
                    {/* Title + New Card + Close */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-emerald-400/25 bg-emerald-500/10 text-emerald-300">
                          <BookCopy className="h-4.5 w-4.5" />
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2
                              id="index-card-library-title"
                              className="font-serif-soft text-xl sm:text-2xl text-zinc-50 leading-tight"
                            >
                              Index Card Library
                            </h2>
                            <span className="rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] text-emerald-200/90">
                              {summaryPill}
                            </span>
                          </div>
                          <p className="text-xs text-zinc-400">
                            Toggle any card into your active practice deck, deal a fresh balanced 10, or write your own.
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            if (editingTarget === "new") closeComposer(false);
                            else openNewComposer();
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-3.5 sm:px-4 py-2 text-xs font-medium transition-colors cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>New card</span>
                        </button>
                        <button
                          type="button"
                          onClick={closeModal}
                          aria-label="Close Index Card Library"
                          className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-white/[0.03] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.08] transition-colors cursor-pointer"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {/* Deck Builder Strip + Sort */}
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] px-3 py-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onAddRandomCards(3, selectedDimension)}
                          disabled={randomAddCount === 0}
                          title={
                            selectedDimensionMeta
                              ? `Add up to 3 random ${selectedDimensionMeta.shortLabel} cards from the shelf`
                              : "Add up to 3 random shelf cards to your active deck"
                          }
                          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.03] hover:bg-white/[0.08] hover:border-[var(--border-strong)] px-2.5 py-1 text-[11px] text-zinc-200 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <Dices className="h-3 w-3 text-emerald-300/85" />
                          <span>
                            {randomAddCount === 0
                              ? "All in deck"
                              : selectedDimensionMeta
                                ? `+ ${randomAddCount} random ${selectedDimensionMeta.shortLabel}`
                                : `+ ${randomAddCount} random`}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={onDealFreshDeck}
                          title="Replace active deck with a fresh balanced set of 10 cards across all 6 skills"
                          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.03] hover:bg-white/[0.08] hover:border-[var(--border-strong)] px-2.5 py-1 text-[11px] text-zinc-200 transition-colors cursor-pointer"
                        >
                          <Layers className="h-3 w-3 text-amber-300/85" />
                          <span>Fresh 10</span>
                        </button>

                        <button
                          type="button"
                          onClick={onShuffleDeck}
                          disabled={stats.inDeck <= 1}
                          title="Shuffle the order of your active deck"
                          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.03] hover:bg-white/[0.08] hover:border-[var(--border-strong)] px-2.5 py-1 text-[11px] text-zinc-200 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <Shuffle className="h-3 w-3 text-sky-300/85" />
                          <span>Shuffle deck</span>
                        </button>

                        {!isDefaultStarterDeck && (
                          <button
                            type="button"
                            onClick={onResetDefaultDeck}
                            title="Reset active deck to the original 10 starter cards"
                            className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] text-zinc-500 hover:text-zinc-200 transition-colors cursor-pointer"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Starter 10</span>
                          </button>
                        )}
                      </div>

                      <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-400">
                        <ArrowUpDown className="h-3 w-3 text-zinc-500" />
                        <span className="sr-only">Sort cards</span>
                        <select
                          value={sortMode}
                          onChange={(e) => {
                            setSortMode(e.target.value as SortMode);
                            sfx.tick(490);
                          }}
                          className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] text-zinc-200 focus:outline-none focus:border-[var(--border-strong)] cursor-pointer"
                        >
                          <option value="deck_first">Sort: In deck first</option>
                          <option value="dimension">Sort: By skill</option>
                          <option value="needs_review">Sort: Needs review</option>
                          <option value="newest">Sort: Newest first</option>
                        </select>
                      </label>
                    </div>

                    {/* Search + Membership Filter Row */}
                    <div className="flex flex-col md:flex-row md:items-center gap-2.5">
                      <div className="relative flex-1 min-w-0">
                        <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-500" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search prompts, takeaways, or skills..."
                          className="w-full rounded-full border border-[var(--border-subtle)] bg-white/[0.025] pl-9 pr-8 py-2 text-xs sm:text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[var(--border-strong)] focus:bg-white/[0.045] transition-colors"
                        />
                        {searchQuery && (
                          <button
                            type="button"
                            onClick={() => setSearchQuery("")}
                            aria-label="Clear search"
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-zinc-500 hover:text-zinc-200 transition-colors cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {(
                          [
                            { id: "all", label: `All (${stats.total})` },
                            { id: "in_deck", label: `In deck (${stats.inDeck})` },
                            { id: "on_shelf", label: `On shelf (${stats.onShelf})` },
                            ...(stats.reviewLater > 0
                              ? [{ id: "review_later", label: `Later (${stats.reviewLater})` }]
                              : []),
                            ...(stats.gotIt > 0
                              ? [{ id: "got_it", label: `Got it (${stats.gotIt})` }]
                              : []),
                            ...(stats.custom > 0
                              ? [{ id: "custom", label: `Yours (${stats.custom})` }]
                              : []),
                          ] as Array<{ id: DeckFilter; label: string }>
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setDeckFilter(opt.id);
                              sfx.tick(490);
                            }}
                            className={`rounded-full border px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
                              deckFilter === opt.id
                                ? "border-[var(--border-strong)] bg-white/[0.12] text-zinc-50 font-medium"
                                : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.05]"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* 6 Emotional Maturity Skill Dimension Filter Strip */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDimension("all");
                          sfx.tick(470);
                        }}
                        className={`rounded-full border px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
                          selectedDimension === "all"
                            ? "border-[var(--border-strong)] bg-white/[0.1] text-zinc-100 font-medium"
                            : "border-[var(--border-subtle)] bg-white/[0.015] text-zinc-500 hover:text-zinc-200"
                        }`}
                      >
                        All 6 skills
                      </button>
                      {ASSESSMENT_DIMENSIONS.map((dim) => {
                        const bucket = stats.byDimension[dim.id];
                        const isActive = selectedDimension === dim.id;
                        return (
                          <button
                            key={dim.id}
                            type="button"
                            onClick={() => {
                              setSelectedDimension(isActive ? "all" : dim.id);
                              sfx.tick(505);
                            }}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
                              isActive
                                ? "border-emerald-400/40 bg-emerald-500/14 text-emerald-100 font-medium"
                                : "border-[var(--border-subtle)] bg-white/[0.015] text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04]"
                            }`}
                          >
                            <DimensionIcon
                              dimension={dim.id}
                              className="h-3 w-3 opacity-80"
                            />
                            <span>{dim.shortLabel}</span>
                            <span className="text-[10px] opacity-65 tabular-nums">
                              {bucket.inDeck}/{bucket.total}
                            </span>
                          </button>
                        );
                      })}

                      {selectedDimensionMeta && shelfCardsForDimension.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            onAddMultipleToDeck(
                              shelfCardsForDimension.map((c) => c.id),
                              selectedDimensionMeta.shortLabel
                            )
                          }
                          className="ml-auto inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/10 hover:bg-emerald-500/18 px-2.5 py-1 text-[11px] text-emerald-200 transition-colors cursor-pointer"
                        >
                          <Plus className="h-3 w-3" />
                          <span>
                            Add all {selectedDimensionMeta.shortLabel} (
                            {shelfCardsForDimension.length})
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* ---------- Scrollable Modal Body ---------- */}
                  <div
                    ref={modalBodyRef}
                    className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-7 py-5 space-y-5"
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
                          className="rounded-2xl border border-emerald-400/35 bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4 shadow-lg"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-medium text-zinc-100">
                                {editingTarget === "new"
                                  ? "Write a new index card"
                                  : "Edit index card"}
                              </span>
                              {editingCardRecord && !editingCardRecord.isCustom && (
                                <span className="rounded-full border border-[var(--border-subtle)] bg-white/[0.03] px-2 py-0.5 text-[10px] text-zinc-400">
                                  Library card
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => closeComposer(false)}
                              aria-label="Close card editor"
                              className="rounded-full p-1 text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06] transition-colors cursor-pointer"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>

                          {/* Gentle starter templates */}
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

                          {/* Front & Back inputs */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <label className="block space-y-1.5">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="uppercase tracking-[0.12em] text-zinc-400">
                                  Front · Prompt or situation
                                </span>
                                <span className="text-zinc-600 tabular-nums">
                                  {draftFront.length}/600
                                </span>
                              </div>
                              <textarea
                                ref={frontTextareaRef}
                                rows={3}
                                maxLength={600}
                                value={draftFront}
                                onChange={(e) => setDraftFront(e.target.value)}
                                placeholder="A moment, trigger, or question you want to pause on..."
                                className="w-full resize-none rounded-xl border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2.5 text-sm leading-relaxed text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[var(--border-strong)] focus:bg-white/[0.04] transition-colors"
                              />
                            </label>

                            <label className="block space-y-1.5">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="uppercase tracking-[0.12em] text-emerald-300/80">
                                  Back · Grounded takeaway
                                </span>
                                <span className="text-zinc-600 tabular-nums">
                                  {draftBack.length}/900
                                </span>
                              </div>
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

                          {/* Skill Dimension Picker */}
                          <div className="space-y-2">
                            <span className="block text-[11px] uppercase tracking-[0.12em] text-zinc-500">
                              Skill dimension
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

                          {/* Tag Picker + Custom Theme Input */}
                          <div className="space-y-2">
                            <span className="block text-[11px] uppercase tracking-[0.12em] text-zinc-500">
                              Card label
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {PRESET_CARD_TAGS.map((tag) => (
                                <button
                                  key={tag}
                                  type="button"
                                  onClick={() => {
                                    setDraftTag(tag);
                                    sfx.tick(500);
                                  }}
                                  className={`rounded-full border px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
                                    draftTag === tag
                                      ? getTagToneClass(tag) + " font-medium"
                                      : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-200"
                                  }`}
                                >
                                  {tag}
                                </button>
                              ))}
                              <input
                                type="text"
                                maxLength={36}
                                value={draftTag}
                                onChange={(e) => setDraftTag(e.target.value)}
                                placeholder="Custom label..."
                                aria-label="Card label"
                                className="w-32 sm:w-36 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] px-3 py-1 text-[11px] text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[var(--border-strong)] transition-colors"
                              />
                            </div>
                          </div>

                          {/* Editor Footer */}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
                            <div className="flex items-center gap-3">
                              <span className="hidden sm:inline text-[11px] text-zinc-500">
                                Cmd/Ctrl + Enter to save
                              </span>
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

                    {/* Card Grid */}
                    {filteredAndSortedCards.length === 0 ? (
                      <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.015] px-5 py-12 text-center space-y-2.5">
                        <p className="text-sm text-zinc-300">
                          {hasActiveFilters
                            ? "No index cards match these filters."
                            : "No cards in this view yet."}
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
                            Reset filters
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
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        {filteredAndSortedCards.map((card) => {
                          const isTopOfDeck = card.inDeck && card.id === activeCardId;
                          const cardStatus = statuses[card.id] ?? null;
                          const isBeingEdited = editingTarget === card.id;
                          const dimMeta = DIMENSION_META_MAP.get(card.dimension);

                          return (
                            <article
                              key={card.id}
                              className={`rounded-2xl border bg-[var(--bg-surface)] p-4 flex flex-col justify-between gap-3 transition-colors ${
                                isBeingEdited
                                  ? "border-emerald-400/55 bg-emerald-500/[0.05]"
                                  : card.inDeck
                                    ? "border-emerald-400/28 hover:border-emerald-400/45"
                                    : "border-[var(--border-subtle)] opacity-90 hover:opacity-100 hover:border-[var(--border-strong)]"
                              }`}
                            >
                              {/* Top bar: Skill + Tag on left, Status + Deck Toggle on right */}
                              <div className="space-y-2.5">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                    <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white/[0.03] px-2 py-0.5 text-[10px] text-zinc-300">
                                      <DimensionIcon
                                        dimension={card.dimension}
                                        className="h-2.5 w-2.5 opacity-80"
                                      />
                                      <span>{dimMeta?.shortLabel ?? card.dimension}</span>
                                    </span>
                                    <span
                                      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${getTagToneClass(
                                        card.tag
                                      )}`}
                                    >
                                      {card.tag}
                                    </span>
                                    {card.isCustom && (
                                      <span className="text-[10px] text-zinc-500">Yours</span>
                                    )}
                                    {card.isEdited && !card.isCustom && (
                                      <span className="text-[10px] text-zinc-500">Edited</span>
                                    )}
                                  </div>

                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {card.inDeck && onCycleCardStatus && (
                                      <button
                                        type="button"
                                        onClick={(e) => onCycleCardStatus(card.id, e)}
                                        title={
                                          cardStatus === "got_it"
                                            ? "Got it (click to mark review later)"
                                            : cardStatus === "review_later"
                                              ? "Review later (click to clear)"
                                              : "Mark as got it"
                                        }
                                        className={`inline-flex h-6 items-center gap-1 rounded-full border px-2 text-[10px] transition-colors cursor-pointer ${
                                          cardStatus === "got_it"
                                            ? "border-emerald-400/35 bg-emerald-500/12 text-emerald-200"
                                            : cardStatus === "review_later"
                                              ? "border-amber-400/35 bg-amber-500/12 text-amber-200"
                                              : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06]"
                                        }`}
                                      >
                                        {cardStatus === "review_later" ? (
                                          <>
                                            <Bookmark className="h-2.5 w-2.5" />
                                            <span>Later</span>
                                          </>
                                        ) : cardStatus === "got_it" ? (
                                          <>
                                            <Check className="h-2.5 w-2.5" />
                                            <span>Got it</span>
                                          </>
                                        ) : (
                                          <Check className="h-3 w-3 opacity-65" />
                                        )}
                                      </button>
                                    )}

                                    <button
                                      type="button"
                                      onClick={() => onToggleInDeck(card.id)}
                                      aria-pressed={card.inDeck}
                                      title={
                                        card.inDeck
                                          ? "In your active deck (click to move back to shelf)"
                                          : "Add card to your active practice deck"
                                      }
                                      className={`inline-flex h-6 items-center gap-1 rounded-full border px-2.5 text-[10px] font-medium transition-colors cursor-pointer ${
                                        card.inDeck
                                          ? "border-emerald-400/35 bg-emerald-500/14 text-emerald-200 hover:border-rose-400/35 hover:bg-rose-500/10 hover:text-rose-200"
                                          : "border-[var(--border-strong)] bg-white/[0.05] text-zinc-100 hover:bg-white/[0.12]"
                                      }`}
                                    >
                                      {card.inDeck ? (
                                        <>
                                          <Check className="h-2.5 w-2.5" />
                                          <span>In deck</span>
                                        </>
                                      ) : (
                                        <>
                                          <Plus className="h-2.5 w-2.5" />
                                          <span>Add</span>
                                        </>
                                      )}
                                    </button>
                                  </div>
                                </div>

                                {/* Clickable card body jumps straight to card on deck (auto-adding if on shelf) */}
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
                                  <p className="font-serif-soft text-[15.5px] leading-snug text-zinc-100">
                                    {card.front}
                                  </p>

                                  <div className="border-t border-[var(--border-subtle)]/75 pt-2.5">
                                    <p className="text-xs leading-relaxed text-zinc-400">
                                      {card.back}
                                    </p>
                                  </div>
                                </div>
                              </div>

                              {/* Card Footer Actions */}
                              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]/60">
                                <button
                                  type="button"
                                  onClick={() => handleJumpAndClose(card.id)}
                                  className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-zinc-100 transition-colors cursor-pointer"
                                >
                                  <ArrowUpRight className="h-3 w-3" />
                                  <span>
                                    {isTopOfDeck
                                      ? "Viewing now"
                                      : card.inDeck
                                        ? "Practice now"
                                        : "Add & practice"}
                                  </span>
                                </button>

                                <div className="flex items-center gap-0.5">
                                  <button
                                    type="button"
                                    onClick={() => openEditComposer(card)}
                                    title="Edit card"
                                    aria-label="Edit card"
                                    className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition-colors cursor-pointer"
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
                                    title="Duplicate as a custom card"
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

                  {/* ---------- Sticky Modal Footer ---------- */}
                  <div className="shrink-0 flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] px-5 sm:px-7 py-3.5 text-xs text-zinc-500">
                    <span className="truncate">
                      Showing {filteredAndSortedCards.length} of {stats.total} cards ·{" "}
                      {stats.inDeck} in active deck
                    </span>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="hidden sm:inline text-[11px] text-zinc-600">
                        Esc to close
                      </span>
                      <button
                        type="button"
                        onClick={closeModal}
                        className="rounded-full border border-[var(--border-strong)] bg-white/[0.04] hover:bg-white/[0.09] px-4 py-1.5 text-xs font-medium text-zinc-100 transition-colors cursor-pointer"
                      >
                        Done
                      </button>
                    </div>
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
