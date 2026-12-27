"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  Dumbbell,
  Feather,
  Layers,
  RotateCcw,
  Shuffle,
  Sparkles,
} from "lucide-react";
import { EASE_PEACE, SPRING_PILL, TRANSITION_PAGE } from "@/lib/motion";
import { sfx } from "@/lib/sfx";
import { showCalmToast } from "@/lib/toastStore";
import {
  EMOTIONAL_MATURITY_DECK,
  getTagToneClass,
  type EmotionalMaturityCard,
} from "./deck";
import {
  loadFlashcardsState,
  saveFlashcardsState,
  type FlashcardFilter,
  type FlashcardReviewStatus,
} from "./storage";

function shuffleIds(ids: string[]): string[] {
  const next = [...ids];
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

const CARD_BY_ID = new Map<string, EmotionalMaturityCard>(
  EMOTIONAL_MATURITY_DECK.map((c) => [c.id, c])
);
const DEFAULT_ORDER = EMOTIONAL_MATURITY_DECK.map((c) => c.id);

export function FlashcardsView() {
  const prefersReducedMotion = useReducedMotion();

  const [mounted, setMounted] = useState(false);
  const [statuses, setStatuses] = useState<Record<string, FlashcardReviewStatus>>({});
  const [filter, setFilter] = useState<FlashcardFilter>("all");
  const [shuffled, setShuffled] = useState(false);
  const [order, setOrder] = useState<string[]>(DEFAULT_ORDER);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [slideDir, setSlideDir] = useState<1 | -1>(1);

  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const saved = loadFlashcardsState();
    setStatuses(saved.statuses);
    setFilter(saved.filter);
    setShuffled(saved.shuffled);
    if (saved.shuffled) {
      setOrder(shuffleIds(DEFAULT_ORDER));
    }
    setMounted(true);
  }, []);

  // Persist quietly whenever review state, filter, or shuffle preference changes
  useEffect(() => {
    if (!mounted) return;
    saveFlashcardsState({ statuses, shuffled, filter });
  }, [mounted, statuses, shuffled, filter]);

  const counts = useMemo(() => {
    let gotIt = 0;
    let reviewLater = 0;
    for (const c of EMOTIONAL_MATURITY_DECK) {
      const st = statuses[c.id];
      if (st === "got_it") gotIt++;
      else if (st === "review_later") reviewLater++;
    }
    return {
      all: EMOTIONAL_MATURITY_DECK.length,
      gotIt,
      reviewLater,
    };
  }, [statuses]);

  const visibleCards = useMemo(() => {
    const list: EmotionalMaturityCard[] = [];
    for (const id of order) {
      const card = CARD_BY_ID.get(id);
      if (!card) continue;
      if (filter === "all") {
        list.push(card);
      } else if (statuses[id] === filter) {
        list.push(card);
      }
    }
    return list;
  }, [order, filter, statuses]);

  // Keep index cleanly bounded when filter list shrinks
  const safeIndex =
    visibleCards.length === 0
      ? 0
      : Math.min(currentIndex, visibleCards.length - 1);
  const activeCard = visibleCards[safeIndex] ?? null;
  const activeStatus = activeCard ? statuses[activeCard.id] ?? null : null;

  const goPrev = useCallback(() => {
    if (visibleCards.length <= 1) return;
    setSlideDir(-1);
    setFlipped(false);
    setCurrentIndex((prev) =>
      prev <= 0 ? visibleCards.length - 1 : prev - 1
    );
    sfx.tick(470);
  }, [visibleCards.length]);

  const goNext = useCallback(() => {
    if (visibleCards.length <= 1) return;
    setSlideDir(1);
    setFlipped(false);
    setCurrentIndex((prev) =>
      prev >= visibleCards.length - 1 ? 0 : prev + 1
    );
    sfx.tick(540);
  }, [visibleCards.length]);

  const toggleFlip = useCallback(() => {
    if (!activeCard) return;
    setFlipped((prev) => {
      sfx.tick(prev ? 490 : 590);
      return !prev;
    });
  }, [activeCard]);

  const handleToggleShuffle = () => {
    const nextShuffled = !shuffled;
    setShuffled(nextShuffled);
    setFlipped(false);
    setCurrentIndex(0);
    setOrder(nextShuffled ? shuffleIds(DEFAULT_ORDER) : DEFAULT_ORDER);
    sfx.tick(nextShuffled ? 580 : 480);
  };

  const handleFilterChange = (next: FlashcardFilter) => {
    if (next === filter) return;
    setFilter(next);
    setFlipped(false);
    setCurrentIndex(0);
    sfx.tick(520);
  };

  const handleSetStatus = (target: FlashcardReviewStatus) => {
    if (!activeCard) return;
    const cardId = activeCard.id;
    const prevStatus = statuses[cardId];
    const nextStatus = prevStatus === target ? undefined : target;

    setStatuses((curr) => {
      const copy = { ...curr };
      if (!nextStatus) delete copy[cardId];
      else copy[cardId] = nextStatus;
      return copy;
    });

    if (nextStatus === "got_it") {
      sfx.chime();
    } else if (nextStatus === "review_later") {
      sfx.tick(560);
    } else {
      sfx.tick(450);
    }

    // If user is currently inside a filtered view and moves a card out of it, reset flip cleanly
    if (filter !== "all" && nextStatus !== filter) {
      setFlipped(false);
    }
  };

  const handleResetMarks = () => {
    const previous = { ...statuses };
    setStatuses({});
    setFilter("all");
    setFlipped(false);
    setCurrentIndex(0);
    sfx.tick(450);
    showCalmToast({
      message: "Cleared card review marks",
      tone: "calm",
      undo: {
        onUndo: () => {
          setStatuses(previous);
        },
      },
    });
  };

  // Gentle desktop keyboard navigation (Space/Enter flip, Left/Right arrows)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        goPrev();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        goNext();
      } else if (e.key === " ") {
        e.preventDefault();
        toggleFlip();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [goPrev, goNext, toggleFlip]);

  const progressPct =
    visibleCards.length > 0 ? ((safeIndex + 1) / visibleCards.length) * 100 : 0;

  const hasAnyMarks = counts.gotIt > 0 || counts.reviewLater > 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={TRANSITION_PAGE}
      className="max-w-2xl mx-auto space-y-6 sm:space-y-8"
    >
      {/* ==================== HEADER ==================== */}
      <header className="space-y-2 border-b border-[var(--border-subtle)] pb-5 sm:pb-6">
        <div className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.15em] text-zinc-500">
          <Layers className="h-3.5 w-3.5 text-emerald-300/85" />
          Practice Deck
        </div>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1">
            <h1 className="font-serif-soft text-3xl sm:text-4xl text-zinc-50 leading-tight">
              Emotional Maturity
            </h1>
            <p className="text-sm text-zinc-400 leading-relaxed max-w-lg">
              Tap a card to turn it over. Move at your own pace - no streaks, no timer.
            </p>
          </div>
        </div>
      </header>

      {/* ==================== FILTER & SHUFFLE CONTROLS ==================== */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div
          role="tablist"
          aria-label="Filter cards"
          className="inline-flex max-w-full overflow-x-auto no-scrollbar items-center rounded-full border border-[var(--border-subtle)] bg-white/[0.025] p-1"
        >
          {(
            [
              { id: "all" as const, label: "All", count: counts.all },
              {
                id: "review_later" as const,
                label: "Review later",
                count: counts.reviewLater,
              },
              { id: "got_it" as const, label: "Got it", count: counts.gotIt },
            ] as const
          ).map((item) => {
            const active = filter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleFilterChange(item.id)}
                className={`relative shrink-0 inline-flex items-center gap-1.5 rounded-full px-3 sm:px-3.5 py-1.5 text-xs transition-colors cursor-pointer ${
                  active
                    ? "text-zinc-950 font-medium"
                    : "text-zinc-400 hover:text-zinc-100"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="flashcardFilterPill"
                    transition={SPRING_PILL}
                    className="absolute inset-0 rounded-full bg-zinc-100"
                  />
                )}
                <span className="relative z-10 whitespace-nowrap">{item.label}</span>
                <span
                  className={`relative z-10 text-[11px] tabular-nums ${
                    active ? "text-zinc-600" : "text-zinc-500"
                  }`}
                >
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleToggleShuffle}
            aria-pressed={shuffled}
            title={shuffled ? "Shuffle is on (click for original order)" : "Shuffle deck"}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition cursor-pointer ${
              shuffled
                ? "border-emerald-400/35 bg-emerald-500/12 text-emerald-200 font-medium"
                : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05]"
            }`}
          >
            <Shuffle className="h-3.5 w-3.5" />
            <span>Shuffle</span>
          </button>

          {hasAnyMarks && (
            <button
              type="button"
              onClick={handleResetMarks}
              title="Clear all review marks"
              aria-label="Clear all review marks"
              className="inline-flex items-center justify-center rounded-full border border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.06] p-1.5 text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* ==================== CARD STAGE ==================== */}
      {!activeCard ? (
        <div className="mirror-card rounded-3xl p-8 sm:p-10 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white/[0.04] text-zinc-400">
            <Sparkles className="h-5 w-5" />
          </div>
          <div className="space-y-1.5">
            <h2 className="font-serif-soft text-xl text-zinc-100">
              {filter === "review_later"
                ? "Nothing set aside for later right now."
                : "No cards marked 'Got it' yet."}
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 max-w-sm mx-auto leading-relaxed">
              {filter === "review_later"
                ? "Whenever a card feels worth revisiting, tap 'Review later' and it will wait quietly here."
                : "Flip through the deck at your own pace and mark any takeaways that feel steady."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleFilterChange("all")}
            className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2 text-xs font-medium transition cursor-pointer"
          >
            Show all {counts.all} cards
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Interactive Flip Card */}
          <div
            className="relative"
            style={{ perspective: "1200px" }}
            onTouchStart={(e) => {
              const t = e.touches[0];
              if (t) touchStartRef.current = { x: t.clientX, y: t.clientY };
            }}
            onTouchEnd={(e) => {
              const start = touchStartRef.current;
              touchStartRef.current = null;
              const t = e.changedTouches[0];
              if (!start || !t) return;
              const dx = t.clientX - start.x;
              const dy = Math.abs(t.clientY - start.y);
              if (Math.abs(dx) >= 56 && dy < Math.abs(dx) * 0.75) {
                if (dx < 0) goNext();
                else goPrev();
              }
            }}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={activeCard.id}
                initial={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, x: slideDir * 18 }
                }
                animate={{ opacity: 1, x: 0 }}
                exit={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, x: slideDir * -18 }
                }
                transition={{ duration: 0.3, ease: EASE_PEACE }}
              >
                <div
                  role="button"
                  tabIndex={0}
                  onClick={toggleFlip}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      toggleFlip();
                    }
                  }}
                  aria-pressed={flipped}
                  aria-label={
                    flipped
                      ? `Back of card: ${activeCard.back}. Activate to flip to front.`
                      : `Front of card: ${activeCard.front}. Activate to flip to takeaway.`
                  }
                  className="relative w-full min-h-[300px] sm:min-h-[340px] cursor-pointer select-none focus:outline-none group"
                >
                  {prefersReducedMotion ? (
                    /* Reduced-motion gentle opacity card */
                    <div
                      className={`mirror-card rounded-3xl p-6 sm:p-9 min-h-[300px] sm:min-h-[340px] flex flex-col justify-between gap-6 transition-colors duration-300 ${
                        flipped
                          ? "border-emerald-400/30 bg-emerald-500/[0.04]"
                          : "hover:border-[var(--border-strong)]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-medium ${getTagToneClass(
                            activeCard.tag
                          )}`}
                        >
                          {activeCard.tag}
                        </span>
                        <span className="text-[11px] uppercase tracking-[0.14em] text-zinc-500">
                          {flipped ? "Grounded takeaway" : "Prompt"}
                        </span>
                      </div>
                      <p className="font-serif-soft text-xl sm:text-[1.65rem] leading-relaxed text-zinc-50 text-center px-1 sm:px-4">
                        {flipped ? activeCard.back : activeCard.front}
                      </p>
                      <div className="flex items-center justify-center text-xs text-zinc-500">
                        {flipped ? "Tap to see prompt again" : "Tap to reveal takeaway"}
                      </div>
                    </div>
                  ) : (
                    /* Calm 3D Linen Card Flip */
                    <motion.div
                      animate={{ rotateY: flipped ? 180 : 0 }}
                      transition={{ duration: 0.56, ease: EASE_PEACE }}
                      style={{ transformStyle: "preserve-3d" }}
                      className="relative w-full min-h-[300px] sm:min-h-[340px]"
                    >
                      {/* FRONT FACE */}
                      <div
                        style={{ backfaceVisibility: "hidden" }}
                        className="absolute inset-0 mirror-card rounded-3xl p-6 sm:p-9 flex flex-col justify-between gap-6 group-hover:border-[var(--border-strong)] transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-medium ${getTagToneClass(
                              activeCard.tag
                            )}`}
                          >
                            {activeCard.tag}
                          </span>
                          <span className="text-[11px] uppercase tracking-[0.14em] text-zinc-500">
                            Prompt
                          </span>
                        </div>

                        <p className="font-serif-soft text-xl sm:text-[1.65rem] leading-relaxed text-zinc-50 text-center px-1 sm:px-4">
                          {activeCard.front}
                        </p>

                        <div className="flex items-center justify-center gap-1.5 text-xs text-zinc-500">
                          <span>Tap to turn over</span>
                        </div>
                      </div>

                      {/* BACK FACE */}
                      <div
                        style={{
                          backfaceVisibility: "hidden",
                          transform: "rotateY(180deg)",
                        }}
                        className="absolute inset-0 mirror-card rounded-3xl border-emerald-400/30 p-6 sm:p-9 flex flex-col justify-between gap-6 overflow-hidden"
                      >
                        <div
                          aria-hidden
                          style={{
                            background:
                              "radial-gradient(circle at 50% 0%, rgba(153,167,141,0.14) 0%, rgba(153,167,141,0) 68%)",
                          }}
                          className="pointer-events-none absolute inset-0"
                        />

                        <div className="relative z-10 flex items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-medium ${getTagToneClass(
                              activeCard.tag
                            )}`}
                          >
                            {activeCard.tag}
                          </span>
                          <span className="text-[11px] uppercase tracking-[0.14em] text-emerald-300/85">
                            Grounded takeaway
                          </span>
                        </div>

                        <p className="relative z-10 font-serif-soft text-xl sm:text-[1.6rem] leading-relaxed text-zinc-50 text-center px-1 sm:px-4">
                          {activeCard.back}
                        </p>

                        <div className="relative z-10 flex items-center justify-center gap-1.5 text-xs text-zinc-500">
                          <span>Tap to see prompt again</span>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Gentle "Review later" / "Got it" Self-Mark Pills */}
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => handleSetStatus("review_later")}
              aria-pressed={activeStatus === "review_later"}
              className={`inline-flex flex-1 sm:flex-initial sm:min-w-[148px] items-center justify-center gap-2 rounded-full border px-4 py-2.5 text-xs sm:text-sm font-medium transition cursor-pointer ${
                activeStatus === "review_later"
                  ? "border-amber-400/45 bg-amber-500/14 text-amber-100"
                  : "border-[var(--border-subtle)] bg-white/[0.025] text-zinc-300 hover:border-[var(--border-strong)] hover:bg-white/[0.06]"
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" />
              <span>Review later</span>
            </button>

            <button
              type="button"
              onClick={() => handleSetStatus("got_it")}
              aria-pressed={activeStatus === "got_it"}
              className={`inline-flex flex-1 sm:flex-initial sm:min-w-[148px] items-center justify-center gap-2 rounded-full border px-4 py-2.5 text-xs sm:text-sm font-medium transition cursor-pointer ${
                activeStatus === "got_it"
                  ? "border-emerald-400/45 bg-emerald-500/14 text-emerald-100"
                  : "border-[var(--border-subtle)] bg-white/[0.025] text-zinc-300 hover:border-[var(--border-strong)] hover:bg-white/[0.06]"
              }`}
            >
              <Check className="h-3.5 w-3.5" />
              <span>Got it</span>
            </button>
          </div>

          {/* Previous / Counter / Next Bar */}
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={goPrev}
                disabled={visibleCards.length <= 1}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.03] hover:bg-white/[0.08] px-4 py-2 text-xs sm:text-sm text-zinc-200 transition cursor-pointer disabled:opacity-35"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Previous</span>
              </button>

              <div className="text-center space-y-0.5">
                <div className="font-mono text-xs sm:text-sm text-zinc-300 tabular-nums">
                  {safeIndex + 1} / {visibleCards.length}
                </div>
                <div className="hidden sm:block text-[11px] text-zinc-500">
                  Space to flip · Arrows to move
                </div>
              </div>

              <button
                type="button"
                onClick={goNext}
                disabled={visibleCards.length <= 1}
                className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-2 text-xs sm:text-sm font-medium transition cursor-pointer disabled:opacity-35"
              >
                <span>Next</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Whisper-thin progress hairline */}
            <div className="h-[2px] w-full overflow-hidden rounded-full bg-white/[0.08]">
              <div
                style={{ width: `${progressPct}%` }}
                className="h-full bg-emerald-400/75 transition-[width] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
              />
            </div>
          </div>
        </div>
      )}

      {/* ==================== QUIET DELIBERATE PRACTICE LINKS ==================== */}
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-5 text-xs text-zinc-500">
        <span>Saved privately on this device.</span>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/practice"
            onClick={() => sfx.tick(500)}
            className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-zinc-100 transition"
          >
            <Dumbbell className="h-3.5 w-3.5" />
            Try Scenarios
          </Link>
          <span aria-hidden className="text-zinc-700">·</span>
          <Link
            href="/patterns"
            onClick={() => sfx.tick(500)}
            className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-zinc-100 transition"
          >
            <Feather className="h-3.5 w-3.5" />
            Your Patterns
          </Link>
        </div>
      </footer>
    </motion.div>
  );
}
