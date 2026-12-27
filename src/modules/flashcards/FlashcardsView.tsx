"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from "framer-motion";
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
} from "lucide-react";
import { EASE_PEACE, TRANSITION_PAGE } from "@/lib/motion";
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

const FLIP_SPRING = {
  type: "spring" as const,
  stiffness: 185,
  damping: 25,
  mass: 0.92,
};

const TILT_SPRING = {
  stiffness: 210,
  damping: 26,
  mass: 0.6,
};

export function FlashcardsView() {
  const prefersReducedMotion = useReducedMotion();

  const [mounted, setMounted] = useState(false);
  const [statuses, setStatuses] = useState<Record<string, FlashcardReviewStatus>>({});
  const [reviewLaterOnly, setReviewLaterOnly] = useState(false);
  const [shuffled, setShuffled] = useState(false);
  const [order, setOrder] = useState<string[]>(DEFAULT_ORDER);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [flipCount, setFlipCount] = useState(0);
  const [slideDir, setSlideDir] = useState<1 | -1>(1);

  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  // Subtle physical 3D tilt on desktop hover (zero React re-renders via motion values)
  const rawTiltX = useMotionValue(0);
  const rawTiltY = useMotionValue(0);
  const tiltX = useSpring(rawTiltX, TILT_SPRING);
  const tiltY = useSpring(rawTiltY, TILT_SPRING);

  useEffect(() => {
    const saved = loadFlashcardsState();
    setStatuses(saved.statuses);
    setReviewLaterOnly(saved.reviewLaterOnly);
    setShuffled(saved.shuffled);
    if (saved.shuffled) {
      setOrder(shuffleIds(DEFAULT_ORDER));
    }
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    saveFlashcardsState({ statuses, shuffled, reviewLaterOnly });
  }, [mounted, statuses, shuffled, reviewLaterOnly]);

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

  // If the last "Review later" card gets unmarked, gently return to full deck
  useEffect(() => {
    if (reviewLaterOnly && counts.reviewLater === 0) {
      setReviewLaterOnly(false);
      setCurrentIndex(0);
    }
  }, [reviewLaterOnly, counts.reviewLater]);

  const visibleCards = useMemo(() => {
    const list: EmotionalMaturityCard[] = [];
    for (const id of order) {
      const card = CARD_BY_ID.get(id);
      if (!card) continue;
      if (!reviewLaterOnly || statuses[id] === "review_later") {
        list.push(card);
      }
    }
    return list;
  }, [order, reviewLaterOnly, statuses]);

  const safeIndex =
    visibleCards.length === 0
      ? 0
      : Math.min(currentIndex, visibleCards.length - 1);
  const activeCard = visibleCards[safeIndex] ?? null;
  const activeStatus = activeCard ? statuses[activeCard.id] ?? null : null;

  const resetTilt = useCallback(() => {
    rawTiltX.set(0);
    rawTiltY.set(0);
  }, [rawTiltX, rawTiltY]);

  const handleCardPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (prefersReducedMotion || e.pointerType !== "mouse") return;
      // Hold tilt steady while targeting on-card controls so the button never shifts under the cursor
      if ((e.target as Element | null)?.closest?.("[data-card-action]")) {
        return;
      }
      const rect = e.currentTarget.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = (e.clientX - rect.left) / rect.width - 0.5; // -0.5..0.5
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      rawTiltX.set(-ny * 6.5);
      rawTiltY.set(nx * 7.5);
    },
    [prefersReducedMotion, rawTiltX, rawTiltY]
  );

  const goPrev = useCallback(() => {
    if (visibleCards.length <= 1) return;
    resetTilt();
    setSlideDir(-1);
    setFlipped(false);
    setFlipCount(0);
    setCurrentIndex((prev) =>
      prev <= 0 ? visibleCards.length - 1 : prev - 1
    );
    sfx.tick(470);
  }, [visibleCards.length, resetTilt]);

  const goNext = useCallback(() => {
    if (visibleCards.length <= 1) return;
    resetTilt();
    setSlideDir(1);
    setFlipped(false);
    setFlipCount(0);
    setCurrentIndex((prev) =>
      prev >= visibleCards.length - 1 ? 0 : prev + 1
    );
    sfx.tick(540);
  }, [visibleCards.length, resetTilt]);

  const toggleFlip = useCallback(() => {
    if (!activeCard) return;
    resetTilt();
    setFlipCount((c) => c + 1);
    setFlipped((prev) => {
      sfx.tick(prev ? 490 : 590);
      return !prev;
    });
  }, [activeCard, resetTilt]);

  const handleToggleShuffle = () => {
    const nextShuffled = !shuffled;
    setShuffled(nextShuffled);
    setFlipped(false);
    setFlipCount(0);
    setCurrentIndex(0);
    setOrder(nextShuffled ? shuffleIds(DEFAULT_ORDER) : DEFAULT_ORDER);
    sfx.tick(nextShuffled ? 580 : 480);
  };

  // Single quiet on-card cycle: Unmarked -> Got it -> Review later -> Unmarked
  const handleCycleCardStatus = (e: React.MouseEvent | React.KeyboardEvent) => {
    e.stopPropagation();
    if (!activeCard) return;
    const cardId = activeCard.id;
    const curr = statuses[cardId];
    const next: FlashcardReviewStatus | undefined =
      curr === undefined
        ? "got_it"
        : curr === "got_it"
          ? "review_later"
          : undefined;

    setStatuses((prev) => {
      const copy = { ...prev };
      if (!next) delete copy[cardId];
      else copy[cardId] = next;
      return copy;
    });

    if (next === "got_it") {
      sfx.chime();
    } else if (next === "review_later") {
      sfx.tick(560);
    } else {
      sfx.tick(450);
    }

    if (reviewLaterOnly && next !== "review_later") {
      setFlipped(false);
      setFlipCount(0);
    }
  };

  const handleResetMarks = () => {
    const previous = { ...statuses };
    setStatuses({});
    setReviewLaterOnly(false);
    setFlipped(false);
    setFlipCount(0);
    setCurrentIndex(0);
    sfx.tick(450);
    showCalmToast({
      message: "Cleared card marks",
      tone: "calm",
      undo: {
        onUndo: () => {
          setStatuses(previous);
        },
      },
    });
  };

  // Gentle desktop keyboard navigation (Space flip, Left/Right arrows)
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

  const renderStatusButton = (isInteractive = true) => {
    const label =
      activeStatus === "got_it"
        ? "Got it (tap to mark review later)"
        : activeStatus === "review_later"
          ? "Review later (tap to clear)"
          : "Mark as got it";

    return (
      <button
        type="button"
        data-card-action="status"
        tabIndex={isInteractive ? 0 : -1}
        aria-hidden={!isInteractive || undefined}
        onPointerDown={(e) => {
          e.stopPropagation();
        }}
        onTouchStart={(e) => {
          e.stopPropagation();
        }}
        onClick={handleCycleCardStatus}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            handleCycleCardStatus(e);
          }
        }}
        title={label}
        aria-label={label}
        className={`relative z-20 inline-flex items-center justify-center gap-1.5 min-h-[30px] min-w-[30px] rounded-full border px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
          !isInteractive ? "pointer-events-none" : "pointer-events-auto"
        } ${
          activeStatus === "got_it"
            ? "border-emerald-400/35 bg-emerald-500/14 text-emerald-200 font-medium"
            : activeStatus === "review_later"
              ? "border-amber-400/35 bg-amber-500/14 text-amber-200 font-medium"
              : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-500 hover:text-zinc-200 hover:border-[var(--border-strong)] hover:bg-white/[0.06]"
        }`}
      >
        {activeStatus === "review_later" ? (
          <>
            <Bookmark className="h-3 w-3" />
            <span>Later</span>
          </>
        ) : activeStatus === "got_it" ? (
          <>
            <Check className="h-3 w-3" />
            <span>Got it</span>
          </>
        ) : (
          <Check className="h-3.5 w-3.5 opacity-70" />
        )}
      </button>
    );
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={TRANSITION_PAGE}
      className="max-w-2xl mx-auto space-y-7 sm:space-y-8"
    >
      {/* ==================== SERENE HEADER WITH COMPACT CONTROLS ==================== */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5 sm:pb-6">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.15em] text-zinc-500">
            <Layers className="h-3.5 w-3.5 text-emerald-300/85" />
            Practice Deck
          </div>
          <h1 className="font-serif-soft text-3xl sm:text-4xl text-zinc-50 leading-tight">
            Emotional Maturity
          </h1>
          <p className="text-sm text-zinc-400 leading-relaxed max-w-md">
            Tap a card to turn it over. Move at your own pace - no streaks, no timer.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 self-start sm:self-auto shrink-0">
          {counts.reviewLater > 0 && (
            <button
              type="button"
              onClick={() => {
                setReviewLaterOnly((v) => !v);
                setFlipped(false);
                setFlipCount(0);
                setCurrentIndex(0);
                sfx.tick(520);
              }}
              aria-pressed={reviewLaterOnly}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-colors cursor-pointer ${
                reviewLaterOnly
                  ? "border-amber-400/40 bg-amber-500/14 text-amber-200 font-medium"
                  : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05]"
              }`}
            >
              <Bookmark className="h-3 w-3" />
              <span>Later ({counts.reviewLater})</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleToggleShuffle}
            aria-pressed={shuffled}
            title={shuffled ? "Shuffle is on (click for original order)" : "Shuffle deck"}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-colors cursor-pointer ${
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
              title="Clear all card marks"
              aria-label="Clear all card marks"
              className="inline-flex items-center justify-center rounded-full border border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.06] p-1.5 text-zinc-500 hover:text-zinc-200 transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </header>

      {/* ==================== TACTILE 3D CARD DECK STAGE ==================== */}
      {activeCard && (
        <div className="space-y-7">
          <div
            className="relative pb-4"
            style={{ perspective: "1400px" }}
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
            {/* Subtle Physical Deck Stack Layers Underneath */}
            {visibleCards.length > 2 && (
              <div
                aria-hidden
                className="pointer-events-none absolute inset-x-7 top-4 bottom-0 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/45 opacity-45"
              />
            )}
            {visibleCards.length > 1 && (
              <div
                aria-hidden
                className="pointer-events-none absolute inset-x-3.5 top-2 bottom-2 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/75 shadow-lg opacity-75"
              />
            )}

            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={activeCard.id}
                initial={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, x: slideDir * 24, rotateZ: slideDir * 1.2 }
                }
                animate={{ opacity: 1, x: 0, rotateZ: 0 }}
                exit={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, x: slideDir * -24, rotateZ: slideDir * -1.2 }
                }
                transition={{ duration: 0.32, ease: EASE_PEACE }}
                style={{ transformStyle: "preserve-3d" }}
              >
                <motion.div
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    if ((e.target as Element | null)?.closest?.("[data-card-action]")) {
                      return;
                    }
                    toggleFlip();
                  }}
                  onPointerMove={handleCardPointerMove}
                  onPointerLeave={resetTilt}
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
                  style={
                    prefersReducedMotion
                      ? undefined
                      : {
                          rotateX: tiltX,
                          rotateY: tiltY,
                          transformStyle: "preserve-3d",
                        }
                  }
                  className="relative w-full min-h-[320px] sm:min-h-[360px] cursor-pointer select-none focus:outline-none group"
                >
                  {prefersReducedMotion ? (
                    <div
                      className={`mirror-card rounded-3xl p-6 sm:p-9 min-h-[320px] sm:min-h-[360px] flex flex-col justify-between gap-6 transition-colors duration-300 shadow-[0_22px_50px_-18px_rgba(0,0,0,0.62)] ${
                        flipped
                          ? "border-emerald-400/35 bg-emerald-500/[0.04]"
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
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                            {flipped ? "Takeaway" : "Prompt"}
                          </span>
                          {renderStatusButton()}
                        </div>
                      </div>
                      <p className="font-serif-soft text-xl sm:text-[1.65rem] leading-relaxed text-zinc-50 text-center px-1 sm:px-4">
                        {flipped ? activeCard.back : activeCard.front}
                      </p>
                      <div className="flex items-center justify-center text-xs text-zinc-500">
                        {flipped ? "Tap to see prompt again" : "Tap to turn over"}
                      </div>
                    </div>
                  ) : (
                    /* Physical 3D Linen Card with Smooth Lift & Turn */
                    <motion.div
                      initial={false}
                      animate={{
                        rotateY: flipped ? 180 : 0,
                        y:
                          flipCount === 0
                            ? 0
                            : flipped
                              ? [0, -10, -0.01]
                              : [0, -10, 0],
                      }}
                      transition={{
                        rotateY: FLIP_SPRING,
                        y: { duration: 0.46, ease: EASE_PEACE },
                      }}
                      style={{ transformStyle: "preserve-3d" }}
                      className="relative w-full min-h-[320px] sm:min-h-[360px]"
                    >
                      {/* FRONT FACE */}
                      <div
                        aria-hidden={flipped}
                        style={{
                          backfaceVisibility: "hidden",
                          WebkitBackfaceVisibility: "hidden",
                          transform: "rotateY(0deg) translateZ(2px)",
                          boxShadow:
                            "inset 0 1px 0 rgba(255,255,255,0.08), inset 0 -1px 0 rgba(0,0,0,0.16), 0 20px 44px -18px rgba(0,0,0,0.46), 0 3px 10px -3px rgba(0,0,0,0.22)",
                        }}
                        className={`absolute inset-0 rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 sm:p-9 flex flex-col justify-between gap-6 group-hover:border-white/20 transition-colors ${
                          flipped ? "pointer-events-none z-0" : "pointer-events-auto z-10"
                        }`}
                      >
                        {/* Subtle physical paper sheen (isolated overflow wrapper so 3D hit-testing stays crisp) */}
                        <div
                          aria-hidden
                          className="pointer-events-none absolute inset-0 rounded-3xl overflow-hidden"
                        >
                          <div
                            style={{
                              background:
                                "linear-gradient(155deg, rgba(255,255,255,0.045) 0%, rgba(255,255,255,0) 48%, rgba(0,0,0,0.12) 100%)",
                            }}
                            className="h-full w-full"
                          />
                        </div>

                        <div className="relative z-10 flex items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-medium ${getTagToneClass(
                              activeCard.tag
                            )}`}
                          >
                            {activeCard.tag}
                          </span>
                          <div className="flex items-center gap-2.5">
                            <span className="hidden sm:inline text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                              Prompt
                            </span>
                            {renderStatusButton(!flipped)}
                          </div>
                        </div>

                        <p className="relative z-10 font-serif-soft text-xl sm:text-[1.68rem] leading-relaxed text-zinc-50 text-center px-1 sm:px-5">
                          {activeCard.front}
                        </p>

                        <div className="relative z-10 flex items-center justify-center text-xs text-zinc-500">
                          Tap to turn over
                        </div>
                      </div>

                      {/* BACK FACE */}
                      <div
                        aria-hidden={!flipped}
                        style={{
                          backfaceVisibility: "hidden",
                          WebkitBackfaceVisibility: "hidden",
                          transform: "rotateY(180deg) translateZ(2px)",
                          boxShadow:
                            "inset 0 1px 0 rgba(168,177,157,0.22), inset 0 -1px 0 rgba(0,0,0,0.18), 0 20px 44px -18px rgba(0,0,0,0.46), 0 3px 10px -3px rgba(0,0,0,0.22)",
                        }}
                        className={`absolute inset-0 rounded-3xl border border-emerald-400/35 bg-[var(--bg-surface)] p-6 sm:p-9 flex flex-col justify-between gap-6 ${
                          flipped ? "pointer-events-auto z-10" : "pointer-events-none z-0"
                        }`}
                      >
                        <div
                          aria-hidden
                          className="pointer-events-none absolute inset-0 rounded-3xl overflow-hidden"
                        >
                          <div
                            style={{
                              background:
                                "radial-gradient(ellipse at 50% 0%, rgba(153,167,141,0.16) 0%, rgba(153,167,141,0.04) 45%, rgba(0,0,0,0.12) 100%)",
                            }}
                            className="h-full w-full"
                          />
                        </div>

                        <div className="relative z-10 flex items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-medium ${getTagToneClass(
                              activeCard.tag
                            )}`}
                          >
                            {activeCard.tag}
                          </span>
                          <div className="flex items-center gap-2.5">
                            <span className="hidden sm:inline text-[10px] uppercase tracking-[0.14em] text-emerald-300/85">
                              Takeaway
                            </span>
                            {renderStatusButton(flipped)}
                          </div>
                        </div>

                        <p className="relative z-10 font-serif-soft text-xl sm:text-[1.62rem] leading-relaxed text-zinc-50 text-center px-1 sm:px-5">
                          {activeCard.back}
                        </p>

                        <div className="relative z-10 flex items-center justify-center text-xs text-zinc-500">
                          Tap to see prompt again
                        </div>
                      </div>
                    </motion.div>
                  )}
                </motion.div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Previous / Counter / Next Bar */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={goPrev}
                disabled={visibleCards.length <= 1}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.03] hover:bg-white/[0.08] px-4 py-2 text-xs sm:text-sm text-zinc-200 transition-colors cursor-pointer disabled:opacity-35"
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
                className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer disabled:opacity-35"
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
        <span>
          {counts.gotIt > 0
            ? `${counts.gotIt} of ${counts.all} marked settled · Saved privately on this device.`
            : "Saved privately on this device."}
        </span>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/practice"
            onClick={() => sfx.tick(500)}
            className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-zinc-100 transition-colors"
          >
            <Dumbbell className="h-3.5 w-3.5" />
            Try Scenarios
          </Link>
          <span aria-hidden className="text-zinc-700">·</span>
          <Link
            href="/patterns"
            onClick={() => sfx.tick(500)}
            className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-zinc-100 transition-colors"
          >
            <Feather className="h-3.5 w-3.5" />
            Your Patterns
          </Link>
        </div>
      </footer>
    </motion.div>
  );
}
