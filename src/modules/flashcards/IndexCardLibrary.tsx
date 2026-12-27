"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowUpRight,
  BookCopy,
  Bookmark,
  Check,
  Copy,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { EASE_PEACE, TRANSITION_BACKDROP } from "@/lib/motion";
import { sfx } from "@/lib/sfx";
import { safeSetLocalStorage } from "@/lib/storageHealth";
import {
  CARD_STARTER_TEMPLATES,
  PRESET_CARD_TAGS,
  getTagToneClass,
} from "./deck";
import type { FlashcardReviewStatus, ResolvedFlashcard } from "./storage";

const NEW_CARD_DRAFT_KEY = "lovemyself_flashcard_new_draft_v1";

type StatusFilter = "all" | "unmarked" | "review_later" | "got_it" | "custom" | "hidden";

interface CardDraftPayload {
  tag: string;
  front: string;
  back: string;
}

export interface IndexCardLibraryProps {
  cards: ResolvedFlashcard[];
  activeCardId: string | null;
  statuses: Record<string, FlashcardReviewStatus>;
  externalEditCardId?: string | null;
  onClearExternalEdit?: () => void;
  onOpenChange?: (open: boolean) => void;
  onJumpToCard: (cardId: string) => void;
  onCycleCardStatus?: (
    cardId: string,
    e: React.MouseEvent | React.KeyboardEvent
  ) => void;
  onCreateCard: (input: { tag: string; front: string; back: string }) => void;
  onUpdateCard: (
    cardId: string,
    input: { tag: string; front: string; back: string }
  ) => void;
  onDeleteCustomCard: (cardId: string) => void;
  onRestoreBuiltinCard: (cardId: string) => void;
  onToggleHideBuiltinCard: (cardId: string) => void;
}

export function IndexCardLibrary({
  cards,
  activeCardId,
  statuses,
  externalEditCardId,
  onClearExternalEdit,
  onOpenChange,
  onJumpToCard,
  onCycleCardStatus,
  onCreateCard,
  onUpdateCard,
  onDeleteCustomCard,
  onRestoreBuiltinCard,
  onToggleHideBuiltinCard,
}: IndexCardLibraryProps) {
  const prefersReducedMotion = useReducedMotion();

  const [isOpen, setIsOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTag, setSelectedTag] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  // Composer / Editor state: null = closed, "new" = creating, cardId = editing existing
  const [editingTarget, setEditingTarget] = useState<string | null>(null);
  const [draftTag, setDraftTag] = useState<string>("Boundaries");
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

  // Lock background page scroll & support Escape to close modal cleanly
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

  const activeCards = useMemo(() => cards.filter((c) => !c.isHidden), [cards]);
  const hiddenCards = useMemo(() => cards.filter((c) => c.isHidden), [cards]);

  const stats = useMemo(() => {
    let custom = 0;
    let gotIt = 0;
    let reviewLater = 0;
    let unmarked = 0;
    for (const c of activeCards) {
      if (c.isCustom) custom++;
      const st = statuses[c.id];
      if (st === "got_it") gotIt++;
      else if (st === "review_later") reviewLater++;
      else unmarked++;
    }
    return {
      active: activeCards.length,
      hidden: hiddenCards.length,
      custom,
      gotIt,
      reviewLater,
      unmarked,
    };
  }, [activeCards, hiddenCards.length, statuses]);

  // Return to main view if last hidden card gets unhidden
  useEffect(() => {
    if (statusFilter === "hidden" && hiddenCards.length === 0) {
      setStatusFilter("all");
    }
  }, [statusFilter, hiddenCards.length]);

  const availableTags = useMemo(() => {
    const set = new Set<string>();
    for (const c of activeCards) {
      if (c.tag.trim()) set.add(c.tag.trim());
    }
    return Array.from(set);
  }, [activeCards]);

  useEffect(() => {
    if (selectedTag !== "all" && !availableTags.includes(selectedTag)) {
      setSelectedTag("all");
    }
  }, [selectedTag, availableTags]);

  // Persist unfinished "new card" draft locally so refreshes never lose writing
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
      tag: draftTag,
      front: draftFront,
      back: draftBack,
    };
    safeSetLocalStorage(NEW_CARD_DRAFT_KEY, JSON.stringify(payload));
  }, [editingTarget, draftTag, draftFront, draftBack]);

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
    if (statusFilter === "hidden") setStatusFilter("all");
    setEditingTarget("new");

    if (seed) {
      setDraftTag(seed.tag || "Personal");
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
              restored = {
                tag:
                  typeof parsed.tag === "string" && parsed.tag.trim()
                    ? parsed.tag
                    : "Personal",
                front: typeof parsed.front === "string" ? parsed.front : "",
                back: typeof parsed.back === "string" ? parsed.back : "",
              };
            }
          }
        } catch {
          // ignore
        }
      }
      setDraftTag(restored?.tag || "Boundaries");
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
    setDraftTag(card.tag);
    setDraftFront(card.front);
    setDraftBack(card.back);
    sfx.tick(520);
    window.setTimeout(() => {
      modalBodyRef.current?.scrollTo({ top: 0, behavior: "smooth" });
      frontTextareaRef.current?.focus();
    }, 90);
  };

  // Support external edit trigger (e.g. empty-state "Write a card" CTA)
  useEffect(() => {
    if (!externalEditCardId) return;
    if (externalEditCardId === "__new__") {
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
      tag: draftTag.trim().slice(0, 36) || "Personal",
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

  const filteredCards = useMemo(() => {
    const source = statusFilter === "hidden" ? hiddenCards : activeCards;
    const q = searchQuery.trim().toLowerCase();

    return source.filter((card) => {
      if (statusFilter === "got_it" && statuses[card.id] !== "got_it") return false;
      if (statusFilter === "review_later" && statuses[card.id] !== "review_later") {
        return false;
      }
      if (statusFilter === "unmarked" && statuses[card.id] !== undefined) return false;
      if (statusFilter === "custom" && !card.isCustom) return false;

      if (statusFilter !== "hidden" && selectedTag !== "all" && card.tag !== selectedTag) {
        return false;
      }
      if (!q) return true;
      return (
        card.front.toLowerCase().includes(q) ||
        card.back.toLowerCase().includes(q) ||
        card.tag.toLowerCase().includes(q)
      );
    });
  }, [statusFilter, hiddenCards, activeCards, statuses, selectedTag, searchQuery]);

  const summaryPill =
    stats.custom > 0
      ? `${stats.active} cards · ${stats.custom} yours`
      : `${stats.active} cards`;

  const hasActiveFilters =
    Boolean(searchQuery.trim()) || selectedTag !== "all" || statusFilter !== "all";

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
                {summaryPill}
              </span>
            </div>
            <p className="text-xs text-zinc-500 truncate mt-0.5">
              Browse all cards, search &amp; filter, tweak wording, or write your own.
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] group-hover:bg-white/[0.07] px-2.5 py-1 text-[11px] text-zinc-400 group-hover:text-zinc-100 transition-colors shrink-0">
          <span>Open</span>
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
                  <div className="shrink-0 border-b border-[var(--border-subtle)] px-5 sm:px-7 pt-5 pb-4 space-y-4">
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
                            <span className="rounded-full border border-[var(--border-subtle)] bg-white/[0.03] px-2.5 py-0.5 text-[11px] text-zinc-400">
                              {summaryPill}
                            </span>
                          </div>
                          <p className="text-xs text-zinc-400">
                            Click any card to bring it straight to the front of your deck, tweak wording, or write personal cards.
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

                    {/* Search + Status Filter Row */}
                    <div className="flex flex-col md:flex-row md:items-center gap-2.5">
                      <div className="relative flex-1 min-w-0">
                        <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-500" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search prompts, takeaways, or tags..."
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
                            { id: "all", label: `All (${stats.active})` },
                            ...(stats.reviewLater > 0
                              ? [{ id: "review_later", label: `Later (${stats.reviewLater})` }]
                              : []),
                            ...(stats.gotIt > 0
                              ? [{ id: "got_it", label: `Got it (${stats.gotIt})` }]
                              : []),
                            ...(stats.unmarked > 0 && (stats.gotIt > 0 || stats.reviewLater > 0)
                              ? [{ id: "unmarked", label: `Unmarked (${stats.unmarked})` }]
                              : []),
                            ...(stats.custom > 0
                              ? [{ id: "custom", label: `Yours (${stats.custom})` }]
                              : []),
                            ...(stats.hidden > 0
                              ? [{ id: "hidden", label: `Hidden (${stats.hidden})` }]
                              : []),
                          ] as Array<{ id: StatusFilter; label: string }>
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setStatusFilter(opt.id);
                              sfx.tick(490);
                            }}
                            className={`rounded-full border px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
                              statusFilter === opt.id
                                ? "border-[var(--border-strong)] bg-white/[0.12] text-zinc-50 font-medium"
                                : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.05]"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Tag Filter Strip */}
                    {statusFilter !== "hidden" && availableTags.length > 1 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedTag("all");
                            sfx.tick(470);
                          }}
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] transition-colors cursor-pointer ${
                            selectedTag === "all"
                              ? "border-[var(--border-strong)] bg-white/[0.09] text-zinc-100 font-medium"
                              : "border-[var(--border-subtle)] bg-white/[0.015] text-zinc-500 hover:text-zinc-200"
                          }`}
                        >
                          All themes
                        </button>
                        {availableTags.map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => {
                              setSelectedTag(tag);
                              sfx.tick(500);
                            }}
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] transition-colors cursor-pointer ${
                              selectedTag === tag
                                ? getTagToneClass(tag) + " font-medium"
                                : "border-[var(--border-subtle)] bg-white/[0.015] text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04]"
                            }`}
                          >
                            {tag}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* ---------- Scrollable Modal Body ---------- */}
                  <div
                    ref={modalBodyRef}
                    className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-7 py-5 space-y-5"
                  >
                    {/* Inline Composer / Editor Drawer inside Modal */}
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
                                  Starter card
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

                          {/* Gentle starter templates when creating a new card */}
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

                          {/* Tag Picker + Custom Theme Input */}
                          <div className="space-y-2">
                            <span className="block text-[11px] uppercase tracking-[0.12em] text-zinc-500">
                              Theme tag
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
                                placeholder="Custom tag..."
                                aria-label="Theme tag"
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
                    {filteredCards.length === 0 ? (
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
                              setSelectedTag("all");
                              setStatusFilter("all");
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
                        {filteredCards.map((card) => {
                          const isOnDeck = !card.isHidden && card.id === activeCardId;
                          const cardStatus = statuses[card.id] ?? null;
                          const isBeingEdited = editingTarget === card.id;

                          return (
                            <article
                              key={card.id}
                              className={`rounded-2xl border bg-[var(--bg-surface)] p-4 flex flex-col justify-between gap-3 transition-colors ${
                                isBeingEdited
                                  ? "border-emerald-400/50 bg-emerald-500/[0.04]"
                                  : isOnDeck
                                    ? "border-emerald-400/35"
                                    : "border-[var(--border-subtle)] hover:border-[var(--border-strong)]"
                              }`}
                            >
                              {/* Clickable card body jumps straight to card on the deck & closes modal */}
                              <div
                                role={!card.isHidden ? "button" : undefined}
                                tabIndex={!card.isHidden ? 0 : undefined}
                                onClick={
                                  !card.isHidden
                                    ? () => handleJumpAndClose(card.id)
                                    : undefined
                                }
                                onKeyDown={
                                  !card.isHidden
                                    ? (e) => {
                                        if (e.key === "Enter" || e.key === " ") {
                                          e.preventDefault();
                                          handleJumpAndClose(card.id);
                                        }
                                      }
                                    : undefined
                                }
                                className={`space-y-2.5 text-left focus:outline-none ${
                                  !card.isHidden ? "cursor-pointer" : ""
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                    <span
                                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-medium ${getTagToneClass(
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
                                    {isOnDeck && (
                                      <span className="rounded-full bg-emerald-500/12 border border-emerald-400/25 px-2 py-0.5 text-[10px] text-emerald-200">
                                        On deck
                                      </span>
                                    )}
                                    {!card.isHidden && onCycleCardStatus && (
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
                                  </div>
                                </div>

                                <p className="font-serif-soft text-[15.5px] leading-snug text-zinc-100">
                                  {card.front}
                                </p>

                                <div className="border-t border-[var(--border-subtle)]/75 pt-2.5">
                                  <p className="text-xs leading-relaxed text-zinc-400">
                                    {card.back}
                                  </p>
                                </div>
                              </div>

                              {/* Card Footer Actions */}
                              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]/60">
                                {card.isHidden ? (
                                  <button
                                    type="button"
                                    onClick={() => onToggleHideBuiltinCard(card.id)}
                                    className="inline-flex items-center gap-1 text-[11px] text-emerald-300 hover:text-emerald-200 transition-colors cursor-pointer"
                                  >
                                    <Eye className="h-3 w-3" />
                                    <span>Restore to deck</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleJumpAndClose(card.id)}
                                    className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-zinc-100 transition-colors cursor-pointer"
                                  >
                                    <ArrowUpRight className="h-3 w-3" />
                                    <span>{isOnDeck ? "Viewing now" : "Practice card"}</span>
                                  </button>
                                )}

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
                                      title="Restore original starter text"
                                      aria-label="Restore original starter text"
                                      className="inline-flex items-center justify-center rounded-full p-1.5 text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.06] transition-colors cursor-pointer"
                                    >
                                      <RotateCcw className="h-3 w-3" />
                                    </button>
                                  )}

                                  {card.isCustom ? (
                                    <button
                                      type="button"
                                      onClick={() => onDeleteCustomCard(card.id)}
                                      title="Delete custom card"
                                      aria-label="Delete custom card"
                                      className="inline-flex items-center justify-center rounded-full p-1.5 text-zinc-500 hover:text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </button>
                                  ) : !card.isHidden ? (
                                    <button
                                      type="button"
                                      onClick={() => onToggleHideBuiltinCard(card.id)}
                                      title="Hide from active deck"
                                      aria-label="Hide from active deck"
                                      className="inline-flex items-center justify-center rounded-full p-1.5 text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06] transition-colors cursor-pointer"
                                    >
                                      <EyeOff className="h-3 w-3" />
                                    </button>
                                  ) : null}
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
                      Showing {filteredCards.length} of{" "}
                      {statusFilter === "hidden" ? stats.hidden : stats.active} cards · Saved locally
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
