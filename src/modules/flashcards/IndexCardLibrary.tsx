"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowUpRight,
  BookCopy,
  Bookmark,
  Check,
  ChevronDown,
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
import { EASE_PEACE } from "@/lib/motion";
import { sfx } from "@/lib/sfx";
import { safeSetLocalStorage } from "@/lib/storageHealth";
import {
  CARD_STARTER_TEMPLATES,
  PRESET_CARD_TAGS,
  getTagToneClass,
} from "./deck";
import type { FlashcardReviewStatus, ResolvedFlashcard } from "./storage";

const NEW_CARD_DRAFT_KEY = "lovemyself_flashcard_new_draft_v1";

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
  onJumpToCard: (cardId: string) => void;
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
  onJumpToCard,
  onCreateCard,
  onUpdateCard,
  onDeleteCustomCard,
  onRestoreBuiltinCard,
  onToggleHideBuiltinCard,
}: IndexCardLibraryProps) {
  const prefersReducedMotion = useReducedMotion();

  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTag, setSelectedTag] = useState<string>("all");
  const [showHiddenView, setShowHiddenView] = useState(false);

  // Composer / Editor state: null = closed, "new" = creating, cardId = editing existing
  const [editingTarget, setEditingTarget] = useState<string | null>(null);
  const [draftTag, setDraftTag] = useState<string>("Personal");
  const [draftFront, setDraftFront] = useState("");
  const [draftBack, setDraftBack] = useState("");

  const composerRef = useRef<HTMLDivElement | null>(null);
  const frontTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const activeCards = useMemo(() => cards.filter((c) => !c.isHidden), [cards]);
  const hiddenCards = useMemo(() => cards.filter((c) => c.isHidden), [cards]);
  const customCount = useMemo(
    () => cards.filter((c) => c.isCustom).length,
    [cards]
  );

  // Return to main view if last hidden card gets unhidden
  useEffect(() => {
    if (showHiddenView && hiddenCards.length === 0) {
      setShowHiddenView(false);
    }
  }, [showHiddenView, hiddenCards.length]);

  // All tags currently represented across active cards
  const availableTags = useMemo(() => {
    const set = new Set<string>();
    for (const c of activeCards) {
      if (c.tag.trim()) set.add(c.tag.trim());
    }
    return Array.from(set);
  }, [activeCards]);

  // Keep selectedTag valid if a custom tag disappears
  useEffect(() => {
    if (selectedTag !== "all" && !availableTags.includes(selectedTag)) {
      setSelectedTag("all");
    }
  }, [selectedTag, availableTags]);

  // Save in-progress "new card" draft locally so refreshes never lose writing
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

  const openNewComposer = () => {
    setIsOpen(true);
    setShowHiddenView(false);
    setEditingTarget("new");

    // Restore any unfinished local draft if present
    let restored: CardDraftPayload | null = null;
    if (typeof window !== "undefined") {
      try {
        const raw = window.localStorage.getItem(NEW_CARD_DRAFT_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<CardDraftPayload>;
          if (parsed && (parsed.front || parsed.back)) {
            restored = {
              tag: typeof parsed.tag === "string" && parsed.tag.trim() ? parsed.tag : "Personal",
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
    sfx.tick(540);
    window.setTimeout(() => {
      composerRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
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
      composerRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      frontTextareaRef.current?.focus();
    }, 90);
  };

  // Support external edit trigger (e.g. clicking an edit shortcut or empty-state CTA)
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
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeComposer(false);
    }
  };

  const editingCardRecord = useMemo(
    () =>
      editingTarget && editingTarget !== "new"
        ? cards.find((c) => c.id === editingTarget) ?? null
        : null,
    [cards, editingTarget]
  );

  const filteredCards = useMemo(() => {
    const source = showHiddenView ? hiddenCards : activeCards;
    const q = searchQuery.trim().toLowerCase();
    return source.filter((card) => {
      if (!showHiddenView && selectedTag !== "all" && card.tag !== selectedTag) {
        return false;
      }
      if (!q) return true;
      return (
        card.front.toLowerCase().includes(q) ||
        card.back.toLowerCase().includes(q) ||
        card.tag.toLowerCase().includes(q)
      );
    });
  }, [showHiddenView, hiddenCards, activeCards, selectedTag, searchQuery]);

  const summaryPill =
    customCount > 0
      ? `${activeCards.length} cards · ${customCount} yours`
      : `${activeCards.length} cards`;

  return (
    <section aria-label="Index Card Library" className="pt-1">
      {/* ==================== QUIET DISCLOSURE BAR ==================== */}
      <button
        type="button"
        onClick={() => {
          setIsOpen((v) => !v);
          sfx.tick(isOpen ? 460 : 520);
        }}
        aria-expanded={isOpen}
        className={`w-full rounded-2xl border px-4 sm:px-5 py-3.5 sm:py-4 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
          isOpen
            ? "border-[var(--border-strong)] bg-white/[0.03]"
            : "border-[var(--border-subtle)] bg-white/[0.015] hover:bg-white/[0.035] hover:border-[var(--border-strong)]"
        }`}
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
              {isOpen
                ? "Click any card to bring it to the front, edit wording, or write your own."
                : "Browse all cards, tweak wording, or write your own."}
            </p>
          </div>
        </div>

        <ChevronDown
          className={`h-4 w-4 shrink-0 text-zinc-400 transition-transform duration-300 ${
            isOpen ? "rotate-180 text-zinc-200" : ""
          }`}
        />
      </button>

      {/* ==================== EXPANDED LIBRARY DRAWER ==================== */}
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            key="library-panel"
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, height: "auto" }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={{ duration: 0.36, ease: EASE_PEACE }}
            className="overflow-hidden"
          >
            <div className="pt-4 space-y-4">
              {/* Compact Search + New Card Action Row */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-500" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search prompts, takeaways, or tags..."
                    className="w-full rounded-full border border-[var(--border-subtle)] bg-white/[0.02] pl-9 pr-8 py-2 text-xs sm:text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[var(--border-strong)] focus:bg-white/[0.04] transition-colors"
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

                <button
                  type="button"
                  onClick={() => {
                    if (editingTarget === "new") closeComposer(false);
                    else openNewComposer();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>New card</span>
                </button>
              </div>

              {/* Quiet Tag Filter Strip */}
              {(availableTags.length > 1 || hiddenCards.length > 0) && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setShowHiddenView(false);
                      setSelectedTag("all");
                      sfx.tick(480);
                    }}
                    className={`rounded-full border px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
                      !showHiddenView && selectedTag === "all"
                        ? "border-[var(--border-strong)] bg-white/[0.1] text-zinc-100 font-medium"
                        : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04]"
                    }`}
                  >
                    All ({activeCards.length})
                  </button>

                  {availableTags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => {
                        setShowHiddenView(false);
                        setSelectedTag(tag);
                        sfx.tick(500);
                      }}
                      className={`rounded-full border px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
                        !showHiddenView && selectedTag === tag
                          ? getTagToneClass(tag) + " font-medium"
                          : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04]"
                      }`}
                    >
                      {tag}
                    </button>
                  ))}

                  {hiddenCards.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowHiddenView((v) => !v);
                        sfx.tick(480);
                      }}
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
                        showHiddenView
                          ? "border-[var(--border-strong)] bg-white/[0.1] text-zinc-100 font-medium"
                          : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-500 hover:text-zinc-200"
                      }`}
                    >
                      <EyeOff className="h-3 w-3" />
                      <span>Hidden ({hiddenCards.length})</span>
                    </button>
                  )}
                </div>
              )}

              {/* ==================== INLINE INDEX CARD COMPOSER / EDITOR ==================== */}
              <AnimatePresence initial={false}>
                {editingTarget && (
                  <motion.div
                    ref={composerRef}
                    key={`composer-${editingTarget}`}
                    initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                    transition={{ duration: 0.24, ease: EASE_PEACE }}
                    onKeyDown={handleComposerKeyDown}
                    className="rounded-2xl border border-emerald-400/30 bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4 shadow-[0_14px_34px_-18px_rgba(0,0,0,0.45)]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-zinc-100">
                          {editingTarget === "new" ? "Write a new index card" : "Edit index card"}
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
                    {editingTarget === "new" && !draftFront.trim() && !draftBack.trim() && (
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
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block space-y-1.5">
                        <span className="block text-[11px] uppercase tracking-[0.12em] text-zinc-400">
                          Front · Prompt or situation
                        </span>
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
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border-subtle)]">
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
                          <span>{editingTarget === "new" ? "Add to deck" : "Save changes"}</span>
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* ==================== INDEX CARD GRID ==================== */}
              {filteredCards.length === 0 ? (
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.015] px-5 py-8 text-center space-y-2">
                  <p className="text-sm text-zinc-300">
                    {searchQuery.trim()
                      ? "No index cards match that search."
                      : "No cards in this view yet."}
                  </p>
                  {searchQuery.trim() ? (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className="text-xs text-emerald-300 hover:text-emerald-200 transition-colors cursor-pointer"
                    >
                      Clear search
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={openNewComposer}
                      className="text-xs text-emerald-300 hover:text-emerald-200 transition-colors cursor-pointer"
                    >
                      Write your first card
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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
                        {/* Clickable index card body (jumps straight to card on the active deck) */}
                        <div
                          role={!card.isHidden ? "button" : undefined}
                          tabIndex={!card.isHidden ? 0 : undefined}
                          onClick={
                            !card.isHidden
                              ? () => onJumpToCard(card.id)
                              : undefined
                          }
                          onKeyDown={
                            !card.isHidden
                              ? (e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    onJumpToCard(card.id);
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
                              {cardStatus === "got_it" && (
                                <span
                                  title="Got it"
                                  className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-300"
                                >
                                  <Check className="h-3 w-3" />
                                </span>
                              )}
                              {cardStatus === "review_later" && (
                                <span
                                  title="Review later"
                                  className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-amber-500/12 text-amber-300"
                                >
                                  <Bookmark className="h-3 w-3" />
                                </span>
                              )}
                            </div>
                          </div>

                          <p className="font-serif-soft text-[15px] leading-snug text-zinc-100 line-clamp-3">
                            {card.front}
                          </p>

                          <div className="border-t border-[var(--border-subtle)]/75 pt-2">
                            <p className="text-xs leading-relaxed text-zinc-400 line-clamp-2">
                              {card.back}
                            </p>
                          </div>
                        </div>

                        {/* Quiet card footer actions */}
                        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[var(--border-subtle)]/60">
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
                              onClick={() => onJumpToCard(card.id)}
                              className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-zinc-100 transition-colors cursor-pointer"
                            >
                              <ArrowUpRight className="h-3 w-3" />
                              <span>{isOnDeck ? "Viewing now" : "Bring to front"}</span>
                            </button>
                          )}

                          <div className="flex items-center gap-1">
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
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
