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

const STACK_SLOTS = [
  { y: 0, scale: 1, zIndex: 30, contentOpacity: 1 },
  { y: 12, scale: 0.96, zIndex: 20, contentOpacity: 0.42 },
  { y: 24, scale: 0.92, zIndex: 10, contentOpacity: 0.16 },
] as const;

const CARD_STACK_VARIANTS = {
  exit: ({ dir, reduced }: { dir: 1 | -1; reduced: boolean }) =>
    reduced
      ? { opacity: 0, transition: { duration: 0.2 } }
      : dir === 1
        ? {
            // Current front card sweeps out left, drops behind the stack, and tucks into the back
            x: ["0%", "-52%", "-48%", "0%"],
            y: [0, -14, -8, 26],
            scale: [1, 0.95, 0.93, 0.89],
            rotateZ: [0, -6, -4.5, 0],
            opacity: [1, 0.96, 0.88, 0],
            zIndex: [35, 35, 2, 2],
            transition: {
              duration: 0.62,
              times: [0, 0.42, 0.48, 1],
              ease: EASE_PEACE,
            },
          }
        : {
            // Back card quietly recedes deeper into the deck on Previous
            y: 32,
            scale: 0.88,
            opacity: 0,
            zIndex: 1,
            transition: { duration: 0.34, ease: EASE_PEACE },
          },
};

interface DeckNavEvent {
  seq: number;
  dir: 1 | -1;
  fromId: string;
  toId: string;
}

export function FlashcardsView() {
  const prefersReducedMotion = useReducedMotion();

  const [mounted, setMounted] = useState(false);
  const [statuses, setStatuses] = useState<Record<string, FlashcardReviewStatus>>({});
  const [reviewLaterOnly, setReviewLaterOnly] = useState(false);
  const [shuffled, setShuffled] = useState(false);
  const [order, setOrder] = useState<string[]>(DEFAULT_ORDER);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [flippedCardId, setFlippedCardId] = useState<string | null>(null);
  const [flipCount, setFlipCount] = useState(0);
  const [slideDir, setSlideDir] = useState<1 | -1>(1);
  const [navEvent, setNavEvent] = useState<DeckNavEvent | null>(null);

  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const navSeqRef = useRef(0);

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
      setNavEvent(null);
      setFlippedCardId(null);
      setFlipCount(0);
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

  // Build the real visible stack (up to 3 physical cards: front + next 2 underneath)
  const stackItems = useMemo(() => {
    const n = visibleCards.length;
    if (n === 0) return [];
    const count = Math.min(3, n);
    const items: Array<{ card: EmotionalMaturityCard; slot: 0 | 1 | 2 }> = [];
    for (let s = 0; s < count; s++) {
      items.push({
        card: visibleCards[(safeIndex + s) % n],
        slot: s as 0 | 1 | 2,
      });
    }
    return items;
  }, [visibleCards, safeIndex]);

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
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      rawTiltX.set(-ny * 6.5);
      rawTiltY.set(nx * 7.5);
    },
    [prefersReducedMotion, rawTiltX, rawTiltY]
  );

  const goPrev = useCallback(() => {
    const n = visibleCards.length;
    if (n <= 1 || !activeCard) return;
    resetTilt();
    const nextIdx = safeIndex <= 0 ? n - 1 : safeIndex - 1;
    const nextCard = visibleCards[nextIdx];
    navSeqRef.current += 1;
    setSlideDir(-1);
    setNavEvent({
      seq: navSeqRef.current,
      dir: -1,
      fromId: activeCard.id,
      toId: nextCard.id,
    });
    // Ensure the arriving front card always starts on its prompt face
    setFlippedCardId((prev) => (prev === nextCard.id || n <= 3 ? null : prev));
    setFlipCount(0);
    setCurrentIndex(nextIdx);
    sfx.tick(470);
  }, [visibleCards, safeIndex, activeCard, resetTilt]);

  const goNext = useCallback(() => {
    const n = visibleCards.length;
    if (n <= 1 || !activeCard) return;
    resetTilt();
    const nextIdx = safeIndex >= n - 1 ? 0 : safeIndex + 1;
    const nextCard = visibleCards[nextIdx];
    navSeqRef.current += 1;
    setSlideDir(1);
    setNavEvent({
      seq: navSeqRef.current,
      dir: 1,
      fromId: activeCard.id,
      toId: nextCard.id,
    });
    // Keep exiting card calmly on its face when N >= 4 so it doesn't twitch mid-flight,
    // while ensuring the newly arriving card always starts on its front face.
    setFlippedCardId((prev) => (prev === nextCard.id || n <= 3 ? null : prev));
    setFlipCount(0);
    setCurrentIndex(nextIdx);
    sfx.tick(540);
  }, [visibleCards, safeIndex, activeCard, resetTilt]);

  const toggleFlip = useCallback(() => {
    if (!activeCard) return;
    resetTilt();
    setFlipCount((c) => c + 1);
    setFlippedCardId((prev) => {
      const nextFlipped = prev !== activeCard.id;
      sfx.tick(nextFlipped ? 590 : 490);
      return nextFlipped ? activeCard.id : null;
    });
  }, [activeCard, resetTilt]);

  const handleToggleShuffle = () => {
    const nextShuffled = !shuffled;
    setShuffled(nextShuffled);
    setNavEvent(null);
    setFlippedCardId(null);
    setFlipCount(0);
    setCurrentIndex(0);
    setOrder(nextShuffled ? shuffleIds(DEFAULT_ORDER) : DEFAULT_ORDER);
    sfx.tick(nextShuffled ? 580 : 480);
  };

  // Single quiet on-card cycle: Unmarked -> Got it -> Review later -> Unmarked
  const handleCycleCardStatus = (
    cardId: string,
    e: React.MouseEvent | React.KeyboardEvent
  ) => {
    e.stopPropagation();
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
      setFlippedCardId(null);
      setFlipCount(0);
      setNavEvent(null);
    }
  };

  const handleResetMarks = () => {
    const previous = { ...statuses };
    setStatuses({});
    setReviewLaterOnly(false);
    setNavEvent(null);
    setFlippedCardId(null);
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

  const renderStatusButton = (
    cardId: string,
    cardStatus: FlashcardReviewStatus | null,
    isInteractive: boolean
  ) => {
    const label =
      cardStatus === "got_it"
        ? "Got it (tap to mark review later)"
        : cardStatus === "review_later"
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
        onClick={(e) => handleCycleCardStatus(cardId, e)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            handleCycleCardStatus(cardId, e);
          }
        }}
        title={label}
        aria-label={label}
        className={`relative z-20 inline-flex items-center justify-center gap-1.5 min-h-[30px] min-w-[30px] rounded-full border px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
          !isInteractive ? "pointer-events-none" : "pointer-events-auto"
        } ${
          cardStatus === "got_it"
            ? "border-emerald-400/35 bg-emerald-500/14 text-emerald-200 font-medium"
            : cardStatus === "review_later"
              ? "border-amber-400/35 bg-amber-500/14 text-amber-200 font-medium"
              : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-500 hover:text-zinc-200 hover:border-[var(--border-strong)] hover:bg-white/[0.06]"
        }`}
      >
        {cardStatus === "review_later" ? (
          <>
            <Bookmark className="h-3 w-3" />
            <span>Later</span>
          </>
        ) : cardStatus === "got_it" ? (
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
                setNavEvent(null);
                setFlippedCardId(null);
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

      {/* ==================== PHYSICAL CYCLING CARD STACK ==================== */}
      {activeCard && (
        <div className="space-y-8">
          <div
            className="relative isolate min-h-[344px] sm:min-h-[384px]"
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
            <AnimatePresence
              initial={false}
              custom={{ dir: slideDir, reduced: Boolean(prefersReducedMotion) }}
            >
              {stackItems.map(({ card, slot }) => {
                const isFront = slot === 0;
                const slotStyle = STACK_SLOTS[slot];
                const cardStatus = statuses[card.id] ?? null;
                const isCardFlipped = flippedCardId === card.id;

                // Pull card out from behind stack onto front on "Previous"
                const isPullingFromBack =
                  !prefersReducedMotion &&
                  isFront &&
                  navEvent?.dir === -1 &&
                  navEvent.toId === card.id;

                // Small deck (N <= 3): front card visibly arcs to the back slot on "Next"
                const isTuckingIntoVisibleBack =
                  !prefersReducedMotion &&
                  !isFront &&
                  navEvent?.dir === 1 &&
                  navEvent.fromId === card.id;

                const slotInitial = prefersReducedMotion
                  ? { opacity: 0 }
                  : isFront
                    ? {
                        x: "0%",
                        y: 26,
                        scale: 0.89,
                        rotateZ: 0,
                        opacity: 0,
                        zIndex: 2,
                      }
                    : {
                        x: "0%",
                        y: 30,
                        scale: 0.88,
                        rotateZ: 0,
                        opacity: 0,
                        zIndex: 4,
                      };

                const slotAnimate = prefersReducedMotion
                  ? {
                      y: slotStyle.y,
                      scale: slotStyle.scale,
                      opacity: 1,
                      zIndex: slotStyle.zIndex,
                    }
                  : isPullingFromBack
                    ? {
                        x: ["0%", "-48%", "-52%", "0%"],
                        y: [26, -8, -14, 0],
                        scale: [0.89, 0.93, 0.95, 1],
                        rotateZ: [0, -4.5, -6, 0],
                        opacity: [0.25, 0.92, 0.98, 1],
                        zIndex: [2, 2, 35, 30],
                      }
                    : isTuckingIntoVisibleBack
                      ? {
                          x: ["0%", "-52%", "-48%", "0%"],
                          y: [0, -14, -8, slotStyle.y],
                          scale: [1, 0.95, 0.93, slotStyle.scale],
                          rotateZ: [0, -6, -4.5, 0],
                          opacity: [1, 0.96, 0.94, 1],
                          zIndex: [35, 35, slotStyle.zIndex, slotStyle.zIndex],
                        }
                      : {
                          x: "0%",
                          y: slotStyle.y,
                          scale: slotStyle.scale,
                          rotateZ: 0,
                          opacity: 1,
                          zIndex: slotStyle.zIndex,
                        };

                const slotTransition = prefersReducedMotion
                  ? { duration: 0.24, ease: EASE_PEACE }
                  : isPullingFromBack || isTuckingIntoVisibleBack
                    ? {
                        duration: 0.62,
                        times: [0, 0.42, 0.48, 1],
                        ease: EASE_PEACE,
                      }
                    : {
                        duration: 0.46,
                        ease: EASE_PEACE,
                      };

                return (
                  <motion.div
                    key={card.id}
                    custom={{ dir: slideDir, reduced: Boolean(prefersReducedMotion) }}
                    variants={CARD_STACK_VARIANTS}
                    initial={slotInitial}
                    animate={slotAnimate}
                    exit="exit"
                    transition={slotTransition}
                    style={{
                      transformOrigin: "50% 60%",
                    }}
                    className={`absolute inset-x-0 top-0 ${
                      isFront ? "pointer-events-auto" : "pointer-events-none"
                    }`}
                  >
                    {/* Isolated 3D perspective stage per card so stack z-index stays 100% deterministic */}
                    <div
                      style={
                        prefersReducedMotion
                          ? undefined
                          : { perspective: "1400px" }
                      }
                      className="w-full"
                    >
                      <motion.div
                        role={isFront ? "button" : undefined}
                        tabIndex={isFront ? 0 : -1}
                        aria-hidden={!isFront || undefined}
                        onClick={
                          isFront
                            ? (e) => {
                                if (
                                  (e.target as Element | null)?.closest?.(
                                    "[data-card-action]"
                                  )
                                ) {
                                  return;
                                }
                                toggleFlip();
                              }
                            : undefined
                        }
                        onPointerMove={isFront ? handleCardPointerMove : undefined}
                        onPointerLeave={isFront ? resetTilt : undefined}
                        onKeyDown={
                          isFront
                            ? (e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  toggleFlip();
                                }
                              }
                            : undefined
                        }
                        aria-pressed={isFront ? isCardFlipped : undefined}
                        aria-label={
                          isFront
                            ? isCardFlipped
                              ? `Back of card: ${card.back}. Activate to flip to front.`
                              : `Front of card: ${card.front}. Activate to flip to takeaway.`
                            : undefined
                        }
                        style={
                          prefersReducedMotion || !isFront
                            ? undefined
                            : {
                                rotateX: tiltX,
                                rotateY: tiltY,
                                transformStyle: "preserve-3d",
                              }
                        }
                        className={`relative w-full min-h-[320px] sm:min-h-[360px] select-none focus:outline-none group ${
                          isFront ? "cursor-pointer" : ""
                        }`}
                      >
                        {prefersReducedMotion ? (
                          <div
                            className={`mirror-card rounded-3xl p-6 sm:p-9 min-h-[320px] sm:min-h-[360px] flex flex-col justify-between gap-6 transition-colors duration-300 shadow-[0_20px_44px_-18px_rgba(0,0,0,0.46)] ${
                              isCardFlipped
                                ? "border-emerald-400/35 bg-[var(--bg-surface)]"
                                : "border-[var(--border-strong)] bg-[var(--bg-surface)]"
                            }`}
                          >
                            <div
                              style={{ opacity: slotStyle.contentOpacity }}
                              className="flex flex-1 flex-col justify-between gap-6 transition-opacity duration-300"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-medium ${getTagToneClass(
                                    card.tag
                                  )}`}
                                >
                                  {card.tag}
                                </span>
                                <div className="flex items-center gap-2">
                                  <span className="text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                                    {isCardFlipped ? "Takeaway" : "Prompt"}
                                  </span>
                                  {renderStatusButton(card.id, cardStatus, isFront)}
                                </div>
                              </div>
                              <p className="font-serif-soft text-xl sm:text-[1.65rem] leading-relaxed text-zinc-50 text-center px-1 sm:px-4">
                                {isCardFlipped ? card.back : card.front}
                              </p>
                              <div className="flex items-center justify-center text-xs text-zinc-500">
                                {isCardFlipped
                                  ? "Tap to see prompt again"
                                  : "Tap to turn over"}
                              </div>
                            </div>
                          </div>
                        ) : (
                          /* Physical 3D Linen Card with Smooth Lift & Turn */
                          <motion.div
                            initial={false}
                            animate={{
                              rotateY: isCardFlipped ? 180 : 0,
                              y:
                                !isFront || flipCount === 0
                                  ? 0
                                  : isCardFlipped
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
                              aria-hidden={!isFront || isCardFlipped}
                              style={{
                                backfaceVisibility: "hidden",
                                WebkitBackfaceVisibility: "hidden",
                                transform: "rotateY(0deg) translateZ(2px)",
                                boxShadow: isFront
                                  ? "inset 0 1px 0 rgba(255,255,255,0.08), inset 0 -1px 0 rgba(0,0,0,0.16), 0 22px 46px -18px rgba(0,0,0,0.52), 0 3px 10px -3px rgba(0,0,0,0.24)"
                                  : "inset 0 1px 0 rgba(255,255,255,0.05), 0 14px 30px -16px rgba(0,0,0,0.42)",
                              }}
                              className={`absolute inset-0 rounded-3xl border bg-[var(--bg-surface)] p-6 sm:p-9 flex flex-col justify-between gap-6 transition-colors duration-300 ${
                                isFront
                                  ? "border-[var(--border-strong)] group-hover:border-white/20"
                                  : "border-[var(--border-subtle)]"
                              } ${
                                !isFront || isCardFlipped
                                  ? "pointer-events-none z-0"
                                  : "pointer-events-auto z-10"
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

                              <div
                                style={{ opacity: slotStyle.contentOpacity }}
                                className="relative z-10 flex flex-1 flex-col justify-between gap-6 transition-opacity duration-300"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span
                                    className={`inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-medium ${getTagToneClass(
                                      card.tag
                                    )}`}
                                  >
                                    {card.tag}
                                  </span>
                                  <div className="flex items-center gap-2.5">
                                    <span className="hidden sm:inline text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                                      Prompt
                                    </span>
                                    {renderStatusButton(
                                      card.id,
                                      cardStatus,
                                      isFront && !isCardFlipped
                                    )}
                                  </div>
                                </div>

                                <p className="font-serif-soft text-xl sm:text-[1.68rem] leading-relaxed text-zinc-50 text-center px-1 sm:px-5">
                                  {card.front}
                                </p>

                                <div className="flex items-center justify-center text-xs text-zinc-500">
                                  Tap to turn over
                                </div>
                              </div>
                            </div>

                            {/* BACK FACE */}
                            <div
                              aria-hidden={!isFront || !isCardFlipped}
                              style={{
                                backfaceVisibility: "hidden",
                                WebkitBackfaceVisibility: "hidden",
                                transform: "rotateY(180deg) translateZ(2px)",
                                boxShadow:
                                  "inset 0 1px 0 rgba(168,177,157,0.22), inset 0 -1px 0 rgba(0,0,0,0.18), 0 22px 46px -18px rgba(0,0,0,0.52), 0 3px 10px -3px rgba(0,0,0,0.24)",
                              }}
                              className={`absolute inset-0 rounded-3xl border border-emerald-400/35 bg-[var(--bg-surface)] p-6 sm:p-9 flex flex-col justify-between gap-6 ${
                                isFront && isCardFlipped
                                  ? "pointer-events-auto z-10"
                                  : "pointer-events-none z-0"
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

                              <div
                                style={{ opacity: slotStyle.contentOpacity }}
                                className="relative z-10 flex flex-1 flex-col justify-between gap-6 transition-opacity duration-300"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span
                                    className={`inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-medium ${getTagToneClass(
                                      card.tag
                                    )}`}
                                  >
                                    {card.tag}
                                  </span>
                                  <div className="flex items-center gap-2.5">
                                    <span className="hidden sm:inline text-[10px] uppercase tracking-[0.14em] text-emerald-300/85">
                                      Takeaway
                                    </span>
                                    {renderStatusButton(
                                      card.id,
                                      cardStatus,
                                      isFront && isCardFlipped
                                    )}
                                  </div>
                                </div>

                                <p className="font-serif-soft text-xl sm:text-[1.62rem] leading-relaxed text-zinc-50 text-center px-1 sm:px-5">
                                  {card.back}
                                </p>

                                <div className="flex items-center justify-center text-xs text-zinc-500">
                                  Tap to see prompt again
                                </div>
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </motion.div>
                    </div>
                  </motion.div>
                );
              })}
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
