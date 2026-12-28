"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  animate,
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  BookCopy,
  Bookmark,
  Check,
  Dumbbell,
  Feather,
  Layers,
  Plus,
  RotateCcw,
  Shuffle,
} from "lucide-react";
import { EASE_PEACE, TRANSITION_PAGE } from "@/lib/motion";
import { GlossaryTerm } from "@/components/TermTooltip";
import { sfx } from "@/lib/sfx";
import { CLOUD_SYNCED_EVENT, recordSyncTombstone } from "@/lib/syncEvents";
import { showCalmToast } from "@/lib/toastStore";
import { ASSESSMENT_DIMENSIONS } from "@/modules/assessment/questions";
import type { DimensionId } from "@/modules/assessment/types";
import { DEFAULT_ACTIVE_DECK_IDS, getTagToneClass } from "./deck";
import { IndexCardLibrary } from "./IndexCardLibrary";
import {
  buildBalancedRandomDeck,
  createCustomCardId,
  loadFlashcardsState,
  resolveLibraryCards,
  saveFlashcardsState,
  type CustomFlashcard,
  type FlashcardOverride,
  type FlashcardReviewStatus,
  type ResolvedFlashcard,
} from "./storage";

function shuffleIds(ids: string[], avoidTopId?: string | null): string[] {
  const next = [...ids];
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  if (avoidTopId && next.length > 1 && next[0] === avoidTopId) {
    const swapIdx = 1 + Math.floor(Math.random() * (next.length - 1));
    [next[0], next[swapIdx]] = [next[swapIdx], next[0]];
  }
  return next;
}

const DEFAULT_STARTER_DECK_ORDER = [...DEFAULT_ACTIVE_DECK_IDS];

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
  exit: ({
    dir,
    reduced,
    shuffling,
    fromDrag,
  }: {
    dir: 1 | -1;
    reduced: boolean;
    shuffling?: boolean;
    fromDrag?: boolean;
  }) =>
    reduced
      ? { opacity: 0, transition: { duration: 0.2 } }
      : fromDrag
        ? {
            // Card already glided off-screen and faded to 0 during momentum release - unmount cleanly with zero flash
            opacity: 0,
            transition: { duration: 0.01 },
          }
        : shuffling
          ? {
              // Card weaves smoothly back into the middle of the deck during a riffle shuffle
              x: "0%",
              y: 16,
              scale: 0.94,
              rotateZ: 0,
              opacity: 0,
              zIndex: 14,
              transition: { duration: 0.34, ease: EASE_PEACE },
            }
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
  fromDrag?: boolean;
}

interface TuckingState {
  dir: 1 | -1;
  phase: "sweep" | "tuck";
  fromId: string;
  targetIdx: number;
  targetId: string;
}

export function FlashcardsView() {
  const prefersReducedMotion = useReducedMotion();

  const [mounted, setMounted] = useState(false);
  const [statuses, setStatuses] = useState<Record<string, FlashcardReviewStatus>>({});
  const [reviewLaterOnly, setReviewLaterOnly] = useState(false);
  const [shuffled, setShuffled] = useState(false);
  const [customCards, setCustomCards] = useState<CustomFlashcard[]>([]);
  const [overrides, setOverrides] = useState<Record<string, FlashcardOverride>>({});
  const [activeDeckIds, setActiveDeckIds] = useState<string[]>(DEFAULT_STARTER_DECK_ORDER);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [flippedCardId, setFlippedCardId] = useState<string | null>(null);
  const [flipCount, setFlipCount] = useState(0);
  const [slideDir, setSlideDir] = useState<1 | -1>(1);
  const [navEvent, setNavEvent] = useState<DeckNavEvent | null>(null);
  const [tucking, setTucking] = useState<TuckingState | null>(null);
  const [shufflePhase, setShufflePhase] = useState<"idle" | "fan" | "gather">("idle");
  const [shuffleSeq, setShuffleSeq] = useState(0);
  const [libraryModalOpen, setLibraryModalOpen] = useState(false);
  const [externalEditCardId, setExternalEditCardId] = useState<string | null>(null);

  const deckStageRef = useRef<HTMLDivElement | null>(null);
  const swipedRecentlyRef = useRef(false);
  const tuckingRef = useRef<TuckingState | null>(null);
  tuckingRef.current = tucking;
  const tuckTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const gestureRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastTime: number;
    vx: number;
    dragging: boolean;
    crossedDetent: boolean;
  } | null>(null);
  const navSeqRef = useRef(0);
  const skipNextSaveSyncRef = useRef(false);
  const shuffleTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clearTuckTimers = useCallback(() => {
    tuckTimersRef.current.forEach((t) => clearTimeout(t));
    tuckTimersRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      shuffleTimersRef.current.forEach((t) => clearTimeout(t));
      shuffleTimersRef.current = [];
      clearTuckTimers();
    };
  }, [clearTuckTimers]);

  // Subtle physical 3D tilt on desktop hover (zero React re-renders via motion values)
  const rawTiltX = useMotionValue(0);
  const rawTiltY = useMotionValue(0);
  const tiltX = useSpring(rawTiltX, TILT_SPRING);
  const tiltY = useSpring(rawTiltY, TILT_SPRING);

  // Real-time 60fps direct-manipulation 2D drag & directional cues
  const dragX = useMotionValue(0);
  const dragY = useMotionValue(0);
  const dragScale = useMotionValue(1);
  const dragOpacity = useMotionValue(1);
  const dragRotate = useTransform(dragX, [-240, 0, 240], [-11, 0, 11]);
  const nextCueOpacity = useTransform(dragX, [-80, -24, 0], [0.95, 0.45, 0]);
  const prevCueOpacity = useTransform(dragX, [0, 24, 80], [0, 0.45, 0.95]);

  const hydrateFromStorage = useCallback((isSyncReload = false) => {
    const saved = loadFlashcardsState();
    if (isSyncReload) {
      skipNextSaveSyncRef.current = true;
    }
    setStatuses(saved.statuses);
    setReviewLaterOnly(saved.reviewLaterOnly);
    setShuffled(saved.shuffled);
    setCustomCards(saved.customCards);
    setOverrides(saved.overrides);
    setActiveDeckIds(saved.activeDeckIds);
  }, []);

  useEffect(() => {
    hydrateFromStorage(false);
    setMounted(true);

    const onSynced = () => hydrateFromStorage(true);
    window.addEventListener(CLOUD_SYNCED_EVENT, onSynced);
    return () => window.removeEventListener(CLOUD_SYNCED_EVENT, onSynced);
  }, [hydrateFromStorage]);

  useEffect(() => {
    if (!mounted) return;
    const silentSync = skipNextSaveSyncRef.current;
    skipNextSaveSyncRef.current = false;
    saveFlashcardsState(
      {
        statuses,
        shuffled,
        reviewLaterOnly,
        customCards,
        overrides,
        activeDeckIds,
        hiddenIds: [],
      },
      { silentSync }
    );
  }, [mounted, statuses, shuffled, reviewLaterOnly, customCards, overrides, activeDeckIds]);

  const libraryCards = useMemo(
    () =>
      resolveLibraryCards({
        statuses,
        shuffled,
        reviewLaterOnly,
        customCards,
        overrides,
        activeDeckIds,
        hiddenIds: [],
      }),
    [statuses, shuffled, reviewLaterOnly, customCards, overrides, activeDeckIds]
  );

  const libraryCardMap = useMemo(() => {
    const map = new Map<string, ResolvedFlashcard>();
    for (const c of libraryCards) {
      map.set(c.id, c);
    }
    return map;
  }, [libraryCards]);

  const activeLibraryCards = useMemo(() => {
    const list: ResolvedFlashcard[] = [];
    for (const id of activeDeckIds) {
      const card = libraryCardMap.get(id);
      if (card) list.push(card);
    }
    return list;
  }, [activeDeckIds, libraryCardMap]);

  const counts = useMemo(() => {
    let gotIt = 0;
    let reviewLater = 0;
    for (const c of activeLibraryCards) {
      const st = statuses[c.id];
      if (st === "got_it") gotIt++;
      else if (st === "review_later") reviewLater++;
    }
    return {
      all: activeLibraryCards.length,
      gotIt,
      reviewLater,
    };
  }, [activeLibraryCards, statuses]);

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
    if (!reviewLaterOnly) return activeLibraryCards;
    return activeLibraryCards.filter((card) => statuses[card.id] === "review_later");
  }, [activeLibraryCards, reviewLaterOnly, statuses]);

  const safeIndex =
    visibleCards.length === 0
      ? 0
      : Math.min(currentIndex, visibleCards.length - 1);
  const activeCard = visibleCards[safeIndex] ?? null;

  // Build the real visible stack (up to 3 physical cards + incoming prev card when tucking backward)
  const stackItems = useMemo(() => {
    const n = visibleCards.length;
    if (n === 0) return [];
    const count = Math.min(3, n);
    const items: Array<{ card: ResolvedFlashcard; slot: 0 | 1 | 2; isIncomingPrev?: boolean }> = [];
    for (let s = 0; s < count; s++) {
      items.push({
        card: visibleCards[(safeIndex + s) % n],
        slot: s as 0 | 1 | 2,
      });
    }
    if (tucking && tucking.dir === -1) {
      const targetCard = visibleCards[tucking.targetIdx];
      if (targetCard && !items.some((item) => item.card.id === targetCard.id)) {
        items.push({ card: targetCard, slot: 1, isIncomingPrev: true });
      }
    }
    return items;
  }, [visibleCards, safeIndex, tucking]);

  const resetTilt = useCallback(() => {
    rawTiltX.set(0);
    rawTiltY.set(0);
  }, [rawTiltX, rawTiltY]);

  const handleCardPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (prefersReducedMotion || e.pointerType !== "mouse" || gestureRef.current?.dragging) {
        return;
      }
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

  // Unified 2-beat physical card-to-bottom transition:
  // Beat 1 ("sweep"): top card stays strictly ON TOP (zIndex 40) while clearing the edge of the deck.
  // Beat 2 ("tuck"): top card drops BEHIND the stack (zIndex 5) and tucks to the bottom; ONLY then does the next card rise to top.
  const triggerCardTransition = useCallback(
    (dir: 1 | -1, fromDrag = false, sweepSide?: -1 | 1) => {
      const n = visibleCards.length;
      if (n <= 1 || !activeCard) return;

      // If a previous tuck is still finishing (e.g. rapid taps), settle it immediately first
      let baseIdx = safeIndex;
      let baseCard = activeCard;
      if (tuckingRef.current) {
        clearTuckTimers();
        dragX.stop();
        dragY.stop();
        dragScale.stop();
        dragOpacity.stop();
        baseIdx = tuckingRef.current.targetIdx;
        baseCard = visibleCards[baseIdx] ?? activeCard;
        setCurrentIndex(baseIdx);
        setTucking(null);
        dragX.set(0);
        dragY.set(0);
        dragScale.set(1);
        dragOpacity.set(1);
      }

      const targetIdx =
        dir === 1
          ? baseIdx >= n - 1
            ? 0
            : baseIdx + 1
          : baseIdx <= 0
            ? n - 1
            : baseIdx - 1;
      const targetCard = visibleCards[targetIdx];
      if (!targetCard) return;

      resetTilt();
      sfx.tick(dir === 1 ? 540 : 470);

      if (prefersReducedMotion) {
        navSeqRef.current += 1;
        setSlideDir(dir);
        setNavEvent({
          seq: navSeqRef.current,
          dir,
          fromId: baseCard.id,
          toId: targetCard.id,
          fromDrag: true,
        });
        setFlippedCardId((prev) => (prev === targetCard.id || n <= 3 ? null : prev));
        setFlipCount(0);
        setCurrentIndex(targetIdx);
        dragX.set(0);
        dragY.set(0);
        dragScale.set(1);
        dragOpacity.set(1);
        return;
      }

      // Beat 1: Sweep current card clear of the stack along the drag side (or left on Next / right on Prev)
      const resolvedSide = sweepSide ?? (dir === 1 ? -1 : 1);
      const sweepTargetX = resolvedSide * 255;
      const sweepDur = fromDrag ? 0.16 : 0.21;
      setTucking({
        dir,
        phase: "sweep",
        fromId: baseCard.id,
        targetIdx,
        targetId: targetCard.id,
      });

      animate(dragX, sweepTargetX, { duration: sweepDur, ease: [0.22, 1, 0.36, 1] });
      animate(dragY, -14, { duration: sweepDur, ease: "easeOut" });
      animate(dragScale, 0.94, { duration: sweepDur, ease: "easeOut" });
      animate(dragOpacity, 0.96, { duration: sweepDur, ease: "easeOut" });

      // Beat 2: Drop outgoing card BEHIND the deck and tuck smoothly underneath to the bottom;
      // only once it is behind the deck does the incoming card rise into the front slot.
      const tTuck = setTimeout(() => {
        const tuckDur = 0.28;
        setTucking((curr) =>
          curr && curr.fromId === baseCard.id ? { ...curr, phase: "tuck" } : curr
        );
        animate(dragX, 0, { duration: tuckDur, ease: EASE_PEACE });
        animate(dragY, 26, { duration: tuckDur, ease: EASE_PEACE });
        animate(dragScale, 0.89, { duration: tuckDur, ease: EASE_PEACE });
        animate(dragOpacity, 0, { duration: tuckDur, ease: EASE_PEACE });
      }, Math.round(sweepDur * 1000));

      // Beat 3: Once the outgoing card is tucked at bottom AND the incoming card has risen cleanly to top, commit index seamlessly
      const tCommit = setTimeout(() => {
        navSeqRef.current += 1;
        setSlideDir(dir);
        setNavEvent({
          seq: navSeqRef.current,
          dir,
          fromId: baseCard.id,
          toId: targetCard.id,
          fromDrag: true,
        });
        setFlippedCardId((prev) => (prev === targetCard.id || n <= 3 ? null : prev));
        setFlipCount(0);
        setCurrentIndex(targetIdx);
        setTucking(null);
        dragX.set(0);
        dragY.set(0);
        dragScale.set(1);
        dragOpacity.set(1);
      }, Math.round((sweepDur + 0.3) * 1000));

      tuckTimersRef.current = [tTuck, tCommit];
    },
    [
      activeCard,
      clearTuckTimers,
      dragOpacity,
      dragScale,
      dragX,
      dragY,
      prefersReducedMotion,
      resetTilt,
      safeIndex,
      visibleCards,
    ]
  );

  const goPrev = useCallback(
    (fromDrag = false) => {
      triggerCardTransition(-1, fromDrag);
    },
    [triggerCardTransition]
  );

  const goNext = useCallback(
    (fromDrag = false) => {
      triggerCardTransition(1, fromDrag);
    },
    [triggerCardTransition]
  );

  // Free 2D touch-and-drag physics: card follows your finger smoothly in all directions until release,
  // then decides between elastic snap-back (short drag) or tuck-to-bottom next/prev (longer drag or quick flick).
  const handleFrontPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 || shufflePhase !== "idle" || tuckingRef.current) return;
      if ((e.target as Element | null)?.closest?.("[data-card-action]")) return;
      dragX.stop();
      dragY.stop();
      dragScale.stop();
      dragOpacity.stop();
      dragOpacity.set(1);
      gestureRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastTime: performance.now(),
        vx: 0,
        dragging: false,
        crossedDetent: false,
      };
      if (!prefersReducedMotion) {
        animate(dragScale, 0.99, { duration: 0.1, ease: "easeOut" });
      }
    },
    [dragOpacity, dragScale, dragX, dragY, prefersReducedMotion, shufflePhase]
  );

  const handleFrontPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const g = gestureRef.current;
      if (!g || g.pointerId !== e.pointerId) return;

      const dx = e.clientX - g.startX;
      const dy = e.clientY - g.startY;

      if (!g.dragging) {
        if (Math.hypot(dx, dy) < 4) return;
        g.dragging = true;
        resetTilt();
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore if capture unavailable
        }
        if (!prefersReducedMotion) {
          animate(dragScale, 1.016, { duration: 0.14, ease: "easeOut" });
        }
      }

      // Compute smoothed horizontal velocity (px/s) for distinct flick vs slow-drag physics
      const now = performance.now();
      const dt = Math.max(1, now - g.lastTime);
      const instantVx = ((e.clientX - g.lastX) / dt) * 1000;
      g.vx = g.vx * 0.35 + instantVx * 0.65;
      g.lastX = e.clientX;
      g.lastTime = now;

      const canNavigate = visibleCards.length > 1;
      const moveX = canNavigate ? dx : dx * 0.35;
      const moveY = dy * 0.72;
      dragX.set(moveX);
      dragY.set(moveY);

      // Gentle tactile detent tick when crossing the 60px commit distance
      if (canNavigate) {
        const pastCommit = Math.abs(moveX) >= 60;
        if (pastCommit && !g.crossedDetent) {
          g.crossedDetent = true;
          sfx.tick(610);
        } else if (!pastCommit && Math.abs(moveX) < 48 && g.crossedDetent) {
          g.crossedDetent = false;
          sfx.tick(450);
        }
      }
    },
    [dragScale, dragX, dragY, prefersReducedMotion, resetTilt, visibleCards.length]
  );

  const finishFrontGesture = useCallback(
    (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
      const g = gestureRef.current;
      if (!g || g.pointerId !== e.pointerId) return;
      gestureRef.current = null;

      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      }

      if (!g.dragging) {
        animate(dragScale, 1, { type: "spring", stiffness: 380, damping: 28 });
        dragX.set(0);
        dragY.set(0);
        return;
      }

      // Suppress the trailing click event so dragging never accidentally flips the card
      swipedRecentlyRef.current = true;
      setTimeout(() => {
        swipedRecentlyRef.current = false;
      }, 240);

      const dx = dragX.get();
      const dy = dragY.get();
      const vx = g.vx;
      const canNavigate = !cancelled && visibleCards.length > 1;
      const isQuickFlick = Math.abs(vx) >= 320 && Math.abs(dx) >= 20;
      const isLongerDrag = Math.abs(dx) >= 60 || Math.hypot(dx, dy) >= 85;

      if (canNavigate && (isQuickFlick || isLongerDrag)) {
        // Peeling the top card off to either side naturally reveals the next card and tucks this one to the bottom
        const sweepSide: -1 | 1 = isQuickFlick
          ? vx < 0
            ? -1
            : 1
          : dx <= 0
            ? -1
            : 1;
        triggerCardTransition(1, true, sweepSide);
      } else {
        // Short drag: elastic linen spring-back cleanly onto the stack
        animate(dragScale, 1, {
          type: "spring",
          stiffness: 340,
          damping: 26,
          mass: 0.85,
        });
        animate(dragX, 0, {
          type: "spring",
          stiffness: 340,
          damping: 26,
          mass: 0.85,
        });
        animate(dragY, 0, {
          type: "spring",
          stiffness: 340,
          damping: 26,
          mass: 0.85,
        });
      }
    },
    [dragScale, dragX, dragY, triggerCardTransition, visibleCards.length]
  );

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
    const currentIds = activeLibraryCards.map((c) => c.id);
    if (currentIds.length <= 1 || shufflePhase !== "idle") return;

    const currentTopId = activeCard?.id ?? null;
    resetTilt();
    setNavEvent(null);
    setFlippedCardId(null);
    setFlipCount(0);
    setShuffled(true);
    setShuffleSeq((s) => s + 1);
    sfx.cardShuffle();

    if (prefersReducedMotion) {
      setCurrentIndex(0);
      setActiveDeckIds(shuffleIds(currentIds, currentTopId));
      return;
    }

    // Clear any leftover timers defensively
    shuffleTimersRef.current.forEach((t) => clearTimeout(t));
    shuffleTimersRef.current = [];

    // Beat 1: Physically split / fan the stack into two halves
    setShufflePhase("fan");

    // Beat 2: Weave in the fresh shuffled order and gather neatly back to center
    const tGather = setTimeout(() => {
      setActiveDeckIds(shuffleIds(currentIds, currentTopId));
      setCurrentIndex(0);
      setShufflePhase("gather");
    }, 240);

    // Beat 3: Settle into idle resting state
    const tIdle = setTimeout(() => {
      setShufflePhase("idle");
    }, 640);

    shuffleTimersRef.current = [tGather, tIdle];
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

  // ==================== LIBRARY & DECK CURATION ACTIONS ====================

  const handleJumpToCard = useCallback(
    (cardId: string) => {
      const wasInDeck = activeDeckIds.includes(cardId);
      const nextDeckIds = wasInDeck ? activeDeckIds : [cardId, ...activeDeckIds];
      if (!wasInDeck) {
        setActiveDeckIds(nextDeckIds);
      }

      const needsUnfilter = reviewLaterOnly && statuses[cardId] !== "review_later";
      if (needsUnfilter) {
        setReviewLaterOnly(false);
      }

      const targetOrder = needsUnfilter
        ? nextDeckIds
        : nextDeckIds.filter((id) => !reviewLaterOnly || statuses[id] === "review_later");
      const idx = targetOrder.indexOf(cardId);
      setCurrentIndex(idx >= 0 ? idx : 0);
      setNavEvent(null);
      setFlippedCardId(null);
      setFlipCount(0);
      resetTilt();
      sfx.tick(530);
      deckStageRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    },
    [activeDeckIds, reviewLaterOnly, statuses, resetTilt]
  );

  const handleToggleInDeck = useCallback(
    (cardId: string) => {
      const isCurrentlyInDeck = activeDeckIds.includes(cardId);
      if (isCurrentlyInDeck) {
        const previousDeck = [...activeDeckIds];
        setActiveDeckIds((prev) => prev.filter((id) => id !== cardId));
        setNavEvent(null);
        if (flippedCardId === cardId) setFlippedCardId(null);
        sfx.tick(450);
        showCalmToast({
          message: "Moved card back to library shelf",
          tone: "calm",
          undo: {
            onUndo: () => {
              setActiveDeckIds(previousDeck);
            },
          },
        });
      } else {
        setActiveDeckIds((prev) => [...prev, cardId]);
        sfx.tick(550);
        showCalmToast({
          message: "Added card to active deck",
          tone: "sage",
        });
      }
    },
    [activeDeckIds, flippedCardId]
  );

  const handleAddMultipleToDeck = useCallback(
    (cardIds: string[], label?: string) => {
      const existing = new Set(activeDeckIds);
      const toAdd = cardIds.filter((id) => !existing.has(id));
      if (toAdd.length === 0) return;

      const previousDeck = [...activeDeckIds];
      setActiveDeckIds((prev) => [...prev, ...toAdd]);
      sfx.chime();
      showCalmToast({
        message: label
          ? `Added ${toAdd.length} ${label} card${toAdd.length === 1 ? "" : "s"} to deck`
          : `Added ${toAdd.length} card${toAdd.length === 1 ? "" : "s"} to deck`,
        tone: "sage",
        undo: {
          onUndo: () => {
            setActiveDeckIds(previousDeck);
          },
        },
      });
    },
    [activeDeckIds]
  );

  const handleAddRandomCards = useCallback(
    (count: number, dimensionFilter: DimensionId | "all") => {
      const pool = libraryCards.filter(
        (c) =>
          !c.inDeck && (dimensionFilter === "all" || c.dimension === dimensionFilter)
      );
      if (pool.length === 0) return;

      const pickedIds = shuffleIds(pool.map((c) => c.id)).slice(0, count);
      const dimLabel =
        dimensionFilter !== "all"
          ? ASSESSMENT_DIMENSIONS.find((d) => d.id === dimensionFilter)?.shortLabel
          : undefined;
      const previousDeck = [...activeDeckIds];

      setActiveDeckIds((prev) => [...prev, ...pickedIds]);
      sfx.chime();
      showCalmToast({
        message: dimLabel
          ? `Added ${pickedIds.length} random ${dimLabel} card${pickedIds.length === 1 ? "" : "s"}`
          : `Added ${pickedIds.length} random card${pickedIds.length === 1 ? "" : "s"} to deck`,
        tone: "sage",
        undo: {
          onUndo: () => {
            setActiveDeckIds(previousDeck);
          },
        },
      });
    },
    [libraryCards, activeDeckIds]
  );

  const handleDealFreshDeck = useCallback(() => {
    if (libraryCards.length === 0) return;
    const previousDeck = [...activeDeckIds];
    const freshIds = buildBalancedRandomDeck(libraryCards, 10);
    setActiveDeckIds(freshIds);
    setReviewLaterOnly(false);
    setShuffled(true);
    setCurrentIndex(0);
    setNavEvent(null);
    setFlippedCardId(null);
    setFlipCount(0);
    sfx.cardShuffle();
    showCalmToast({
      message: `Dealt a fresh ${freshIds.length}-card deck across all 6 skills`,
      tone: "sage",
      undo: {
        onUndo: () => {
          setActiveDeckIds(previousDeck);
          setCurrentIndex(0);
        },
      },
    });
  }, [libraryCards, activeDeckIds]);

  const handleShuffleDeckFromLibrary = useCallback(() => {
    if (activeDeckIds.length <= 1) return;
    const currentTopId = activeCard?.id ?? null;
    setActiveDeckIds(shuffleIds(activeDeckIds, currentTopId));
    setShuffled(true);
    setCurrentIndex(0);
    setNavEvent(null);
    setFlippedCardId(null);
    setFlipCount(0);
    sfx.cardShuffle();
    showCalmToast({
      message: "Shuffled your active deck",
      tone: "calm",
    });
  }, [activeDeckIds, activeCard?.id]);

  const handleResetDefaultDeck = useCallback(() => {
    const previousDeck = [...activeDeckIds];
    setActiveDeckIds([...DEFAULT_ACTIVE_DECK_IDS]);
    setReviewLaterOnly(false);
    setShuffled(false);
    setCurrentIndex(0);
    setNavEvent(null);
    setFlippedCardId(null);
    setFlipCount(0);
    sfx.tick(500);
    showCalmToast({
      message: "Reset to the 10 starter cards",
      tone: "calm",
      undo: {
        onUndo: () => {
          setActiveDeckIds(previousDeck);
          setCurrentIndex(0);
        },
      },
    });
  }, [activeDeckIds]);

  const handleCreateCard = useCallback(
    (input: { dimension: DimensionId; tag: string; front: string; back: string }) => {
      const now = new Date().toISOString();
      const newCard: CustomFlashcard = {
        id: createCustomCardId(),
        dimension: input.dimension,
        tag: input.tag,
        front: input.front,
        back: input.back,
        isCustom: true,
        createdAt: now,
        updatedAt: now,
      };
      setCustomCards((prev) => [newCard, ...prev]);
      setActiveDeckIds((prev) => [newCard.id, ...prev.filter((id) => id !== newCard.id)]);
      if (reviewLaterOnly) setReviewLaterOnly(false);
      setCurrentIndex(0);
      setNavEvent(null);
      setFlippedCardId(null);
      setFlipCount(0);
      sfx.chime();
      showCalmToast({
        message: "Added index card to your deck",
        tone: "sage",
      });
    },
    [reviewLaterOnly]
  );

  const handleUpdateCard = useCallback(
    (
      cardId: string,
      input: { dimension: DimensionId; tag: string; front: string; back: string }
    ) => {
      const now = new Date().toISOString();
      const isCustom = customCards.some((c) => c.id === cardId);
      if (isCustom) {
        setCustomCards((prev) =>
          prev.map((c) =>
            c.id === cardId
              ? {
                  ...c,
                  dimension: input.dimension,
                  tag: input.tag,
                  front: input.front,
                  back: input.back,
                  updatedAt: now,
                }
              : c
          )
        );
      } else {
        setOverrides((prev) => ({
          ...prev,
          [cardId]: {
            dimension: input.dimension,
            tag: input.tag,
            front: input.front,
            back: input.back,
            updatedAt: now,
          },
        }));
      }
      sfx.chime();
      showCalmToast({
        message: "Saved card changes",
        tone: "sage",
      });
    },
    [customCards]
  );

  const handleDeleteCustomCard = useCallback(
    (cardId: string) => {
      const removed = customCards.find((c) => c.id === cardId);
      if (!removed) return;
      const previousStatus = statuses[cardId];
      const wasInDeck = activeDeckIds.includes(cardId);

      setCustomCards((prev) => prev.filter((c) => c.id !== cardId));
      setActiveDeckIds((prev) => prev.filter((id) => id !== cardId));
      setStatuses((prev) => {
        if (!(cardId in prev)) return prev;
        const copy = { ...prev };
        delete copy[cardId];
        return copy;
      });
      setNavEvent(null);
      if (flippedCardId === cardId) setFlippedCardId(null);
      recordSyncTombstone("flashcards", cardId);
      sfx.tick(440);

      showCalmToast({
        message: "Removed custom card",
        tone: "calm",
        undo: {
          onUndo: () => {
            setCustomCards((prev) =>
              prev.some((c) => c.id === removed.id) ? prev : [removed, ...prev]
            );
            if (wasInDeck) {
              setActiveDeckIds((prev) =>
                prev.includes(removed.id) ? prev : [removed.id, ...prev]
              );
            }
            if (previousStatus) {
              setStatuses((prev) => ({ ...prev, [removed.id]: previousStatus }));
            }
          },
        },
      });
    },
    [customCards, statuses, activeDeckIds, flippedCardId]
  );

  const handleRestoreBuiltinCard = useCallback(
    (cardId: string) => {
      const previousOverride = overrides[cardId];
      if (!previousOverride) return;
      setOverrides((prev) => {
        const copy = { ...prev };
        delete copy[cardId];
        return copy;
      });
      sfx.tick(490);
      showCalmToast({
        message: "Restored original wording",
        tone: "calm",
        undo: {
          onUndo: () => {
            setOverrides((prev) => ({ ...prev, [cardId]: previousOverride }));
          },
        },
      });
    },
    [overrides]
  );

  // Gentle desktop keyboard navigation (Space flip, Left/Right arrows)
  useEffect(() => {
    if (libraryModalOpen) return;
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
  }, [libraryModalOpen, goPrev, goNext, toggleFlip]);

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
      className="max-w-2xl mx-auto space-y-4 sm:space-y-8"
    >
      {/* ==================== SERENE HEADER (Desktop) & INLINE UTILITY BAR (Mobile) ==================== */}
      <header className="flex items-center sm:items-end justify-between gap-2 sm:gap-4 sm:border-b sm:border-[var(--border-subtle)] pb-1 sm:pb-6">
        {/* Desktop Title Block */}
        <div className="hidden sm:block space-y-1.5 min-w-0">
          <div className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.15em] text-zinc-500">
            <Layers className="h-3.5 w-3.5 text-emerald-300/85" />
            Practice Deck
          </div>
          <h1 className="font-serif-soft text-4xl text-zinc-50 leading-tight truncate">
            Emotional Maturity
          </h1>
          <p className="text-sm text-zinc-400 leading-relaxed max-w-md">
            Tap a card to turn it over. Practice everyday{" "}
            <GlossaryTerm id="emotional_maturity">emotional maturity</GlossaryTerm> habits
            at your own pace - no streaks, no timer.
          </p>
        </div>

        {/* Mobile Inline Library Button (Left side, aligned with Shuffle on Right) */}
        <button
          type="button"
          onClick={() => setExternalEditCardId("__open__")}
          className="sm:hidden inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.03] hover:bg-white/[0.07] px-3 py-1.5 text-xs text-zinc-200 transition-colors cursor-pointer shrink-0"
        >
          <BookCopy className="h-3.5 w-3.5 text-emerald-300/85" />
          <span>Library</span>
          <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
            {counts.all}/{libraryCards.length}
          </span>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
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
            disabled={activeLibraryCards.length <= 1 || shufflePhase !== "idle"}
            title="Shuffle deck"
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-colors cursor-pointer disabled:opacity-55 ${
              shufflePhase !== "idle"
                ? "border-emerald-400/45 bg-emerald-500/16 text-emerald-100 font-medium"
                : shuffled
                  ? "border-emerald-400/35 bg-emerald-500/12 text-emerald-200 font-medium hover:bg-emerald-500/18"
                  : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05]"
            }`}
          >
            <motion.span
              key={shuffleSeq}
              initial={shuffleSeq > 0 && !prefersReducedMotion ? { x: -2, rotate: -14 } : false}
              animate={{ x: 0, rotate: 0 }}
              transition={{ duration: 0.36, ease: EASE_PEACE }}
              className="inline-flex"
            >
              <Shuffle className="h-3.5 w-3.5" />
            </motion.span>
            <span>{shufflePhase !== "idle" ? "Shuffling..." : "Shuffle"}</span>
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
      <div ref={deckStageRef} className="overflow-visible px-2 -mx-2 pt-2 -mt-2">
        {!activeCard ? (
          <div className="mirror-card rounded-3xl p-8 sm:p-10 text-center space-y-4">
            <p className="font-serif-soft text-2xl text-zinc-100">
              Your active deck is resting empty.
            </p>
            <p className="text-sm text-zinc-400 max-w-sm mx-auto">
              Deal a balanced set from the {libraryCards.length}-card library, pick cards by skill, or write your own.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleDealFreshDeck}
                className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer"
              >
                <Layers className="h-3.5 w-3.5" />
                <span>Deal fresh 10</span>
              </button>
              <button
                type="button"
                onClick={() => setExternalEditCardId("__open__")}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.03] hover:bg-white/[0.07] px-4 py-2 text-xs sm:text-sm text-zinc-200 transition-colors cursor-pointer"
              >
                <span>Open Library</span>
              </button>
              <button
                type="button"
                onClick={() => setExternalEditCardId("__new__")}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.06] px-4 py-2 text-xs sm:text-sm text-zinc-300 transition-colors cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Write a card</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-6 sm:space-y-8">
            <div className="relative isolate min-h-[374px] sm:min-h-[384px]">
              {/* Phantom 4th card silhouette during riffle shuffle so the deck feels full */}
              <AnimatePresence>
                {shufflePhase !== "idle" && !prefersReducedMotion && (
                  <motion.div
                    aria-hidden
                    initial={{ x: "0%", y: 24, scale: 0.91, rotateZ: 0, opacity: 0 }}
                    animate={
                      shufflePhase === "fan"
                        ? { x: "9%", y: 24, scale: 0.91, rotateZ: 3.4, opacity: 0.55 }
                        : { x: "0%", y: 24, scale: 0.91, rotateZ: 0, opacity: 0 }
                    }
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.32, ease: EASE_PEACE }}
                    className="pointer-events-none absolute inset-x-0 top-0 z-[5] min-h-[344px] sm:min-h-[348px] rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70"
                  />
                )}
              </AnimatePresence>

              <AnimatePresence
                initial={false}
                custom={{
                  dir: slideDir,
                  reduced: Boolean(prefersReducedMotion),
                  shuffling: shufflePhase !== "idle",
                  fromDrag: Boolean(navEvent?.fromDrag),
                }}
              >
                {stackItems.map(({ card, slot, isIncomingPrev }) => {
                  const isFront = slot === 0 && !isIncomingPrev;
                  const slotStyle = STACK_SLOTS[slot];
                  const cardStatus = statuses[card.id] ?? null;
                  const isCardFlipped = flippedCardId === card.id;
                  const isFanning = !prefersReducedMotion && shufflePhase === "fan";
                  const isGathering = !prefersReducedMotion && shufflePhase === "gather";

                  // Explicit z-index & promotion choreography during 2-beat tuck-to-bottom:
                  // - "sweep": outgoing front card stays strictly ON TOP (zIndex 40); next card waits behind (zIndex 20)
                  // - "tuck": outgoing card drops BEHIND the deck (zIndex 5) and tucks to bottom; ONLY now does target card rise to top (zIndex 30)
                  const isTuckOutgoing = Boolean(tucking && tucking.fromId === card.id);
                  const isTuckIncoming = Boolean(tucking && tucking.targetId === card.id);
                  const isTuckSteppingUp = Boolean(
                    tucking && tucking.phase === "tuck" && tucking.dir === 1 && slot === 2
                  );

                  const resolvedContentOpacity =
                    isTuckIncoming && tucking?.phase === "tuck"
                      ? 1
                      : isTuckSteppingUp
                        ? 0.42
                        : slotStyle.contentOpacity;

                  const slotInitial = prefersReducedMotion
                    ? { opacity: 0 }
                    : isIncomingPrev
                      ? {
                          x: "0%",
                          y: 18,
                          scale: 0.94,
                          rotateZ: 0,
                          opacity: 0.45,
                          zIndex: 18,
                        }
                      : isGathering
                        ? isFront
                          ? {
                              x: "11%",
                              y: -6,
                              scale: 0.96,
                              rotateZ: 4.2,
                              opacity: 0.65,
                              zIndex: 32,
                            }
                          : {
                              x: slot === 1 ? "-10%" : "8%",
                              y: slotStyle.y + 4,
                              scale: slotStyle.scale - 0.02,
                              rotateZ: slot === 1 ? -3.8 : 3.0,
                              opacity: 0.4,
                              zIndex: slotStyle.zIndex,
                            }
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

                  const fanPose =
                    slot === 0
                      ? {
                          x: "-12%",
                          y: -8,
                          scale: 0.97,
                          rotateZ: -4.6,
                          opacity: 1,
                          zIndex: 30,
                        }
                      : slot === 1
                        ? {
                            x: "12%",
                            y: 4,
                            scale: 0.96,
                            rotateZ: 4.6,
                            opacity: 1,
                            zIndex: 22,
                          }
                        : {
                            x: "-6%",
                            y: 18,
                            scale: 0.93,
                            rotateZ: -2.4,
                            opacity: 1,
                            zIndex: 12,
                          };

                  const slotAnimate = prefersReducedMotion
                    ? {
                        y: slotStyle.y,
                        scale: slotStyle.scale,
                        opacity: 1,
                        zIndex: slotStyle.zIndex,
                      }
                    : isFanning
                      ? fanPose
                      : isTuckOutgoing
                        ? {
                            x: "0%",
                            y: 0,
                            scale: 1,
                            rotateZ: 0,
                            opacity: 1,
                            zIndex: tucking?.phase === "tuck" ? 5 : 40,
                          }
                        : isTuckIncoming && tucking?.phase === "tuck"
                          ? {
                              x: "0%",
                              y: 0,
                              scale: 1,
                              rotateZ: 0,
                              opacity: 1,
                              zIndex: 30,
                            }
                          : isTuckSteppingUp
                            ? {
                                x: "0%",
                                y: 12,
                                scale: 0.96,
                                rotateZ: 0,
                                opacity: 1,
                                zIndex: 20,
                              }
                            : {
                                x: "0%",
                                y: slotStyle.y,
                                scale: slotStyle.scale,
                                rotateZ: 0,
                                opacity: 1,
                                zIndex: isFront ? 35 : slotStyle.zIndex,
                              };

                  const slotTransition = prefersReducedMotion
                    ? { duration: 0.24, ease: EASE_PEACE }
                    : isFanning
                      ? {
                          duration: 0.23,
                          ease: EASE_PEACE,
                        }
                      : isGathering
                        ? {
                            duration: 0.38,
                            delay: slot * 0.035,
                            ease: EASE_PEACE,
                          }
                        : isTuckOutgoing
                          ? { duration: 0.01 }
                          : isTuckIncoming && tucking?.phase === "tuck"
                            ? {
                                duration: 0.24,
                                delay: 0.08,
                                ease: EASE_PEACE,
                              }
                            : isTuckSteppingUp
                              ? {
                                  duration: 0.24,
                                  delay: 0.1,
                                  ease: EASE_PEACE,
                                }
                              : navEvent?.fromDrag && isFront
                                ? { duration: 0.01 }
                                : {
                                    duration: 0.32,
                                    ease: EASE_PEACE,
                                  };

                  return (
                    <motion.div
                      key={card.id}
                      custom={{
                        dir: slideDir,
                        reduced: Boolean(prefersReducedMotion),
                        shuffling: shufflePhase !== "idle",
                        fromDrag: Boolean(navEvent?.fromDrag),
                      }}
                      variants={CARD_STACK_VARIANTS}
                      initial={slotInitial}
                      animate={slotAnimate}
                      exit="exit"
                      transition={slotTransition}
                      style={{
                        transformOrigin: "50% 60%",
                      }}
                      className={`absolute inset-x-0 top-0 ${
                        isFront && !tucking ? "pointer-events-auto" : "pointer-events-none"
                      }`}
                    >
                      {/* Direct-manipulation 2D physics wrapper: front card tracks finger smoothly in all directions */}
                      <motion.div
                        style={
                          prefersReducedMotion || !isFront
                            ? undefined
                            : {
                                x: dragX,
                                y: dragY,
                                rotate: dragRotate,
                                scale: dragScale,
                                opacity: dragOpacity,
                                transformOrigin: "50% 75%",
                              }
                        }
                        onPointerDown={isFront ? handleFrontPointerDown : undefined}
                        onPointerMove={isFront ? handleFrontPointerMove : undefined}
                        onPointerUp={
                          isFront ? (e) => finishFrontGesture(e, false) : undefined
                        }
                        onPointerCancel={
                          isFront ? (e) => finishFrontGesture(e, true) : undefined
                        }
                        className={`w-full ${isFront ? "touch-none" : ""}`}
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
                                    if (swipedRecentlyRef.current) return;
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
                            className={`relative w-full h-[350px] sm:h-[360px] select-none focus:outline-none group ${
                              isFront ? "cursor-grab active:cursor-grabbing" : ""
                            }`}
                          >
                            {prefersReducedMotion ? (
                              <div
                                className={`mirror-card rounded-3xl p-6 sm:p-9 h-[350px] sm:h-[360px] flex flex-col justify-between gap-4 sm:gap-6 overflow-hidden transition-colors duration-300 shadow-[0_20px_44px_-18px_rgba(0,0,0,0.46)] ${
                                  isCardFlipped
                                    ? "border-emerald-400/35 bg-[var(--bg-card-solid)]"
                                    : "border-[var(--border-strong)] bg-[var(--bg-card-solid)]"
                                }`}
                              >
                                <div
                                  style={{ opacity: slotStyle.contentOpacity }}
                                  className="flex flex-1 min-h-0 flex-col justify-between gap-4 sm:gap-6 transition-opacity duration-300"
                                >
                                  <div className="flex items-center justify-between gap-2 shrink-0">
                                    <span
                                      className={`inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-medium ${getTagToneClass(
                                        card.tag
                                      )}`}
                                    >
                                      {card.tag}
                                    </span>
                                    <div className="flex items-center gap-2">
                                      <span className="hidden sm:inline text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                                        {isCardFlipped ? "Takeaway" : "Prompt"}
                                      </span>
                                      {renderStatusButton(card.id, cardStatus, isFront)}
                                    </div>
                                  </div>
                                  <div className="flex-1 min-h-0 flex items-center justify-center overflow-hidden touch-none px-1 sm:px-4">
                                    <p
                                      className={`font-serif-soft text-zinc-50 text-center ${
                                        (isCardFlipped ? card.back : card.front).length > 160
                                          ? "text-[1.06rem] sm:text-[1.32rem] leading-snug"
                                          : "text-[1.28rem] sm:text-[1.65rem] leading-relaxed"
                                      }`}
                                    >
                                      {isCardFlipped ? card.back : card.front}
                                    </p>
                                  </div>
                                  <div className="flex items-center justify-center text-xs text-zinc-500 shrink-0">
                                    {isCardFlipped
                                      ? "Tap to see prompt again"
                                      : "Tap to flip · Drag to move"}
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
                                className="relative w-full h-[350px] sm:h-[360px]"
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
                                  className={`absolute inset-0 rounded-3xl border bg-[var(--bg-card-solid)] p-6 sm:p-9 flex flex-col justify-between gap-4 sm:gap-6 overflow-hidden touch-none transition-colors duration-300 ${
                                    isFront
                                      ? "border-[var(--border-strong)] group-hover:border-white/20"
                                      : "border-[var(--border-subtle)]"
                                  } ${
                                    !isFront || isCardFlipped
                                      ? "pointer-events-none z-0"
                                      : "pointer-events-auto z-10"
                                  }`}
                                >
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

                                  {/* Subtle live directional whisper badges while dragging */}
                                  {isFront && !tucking && visibleCards.length > 1 && (
                                    <>
                                      <motion.div
                                        aria-hidden
                                        style={{ opacity: nextCueOpacity }}
                                        className="pointer-events-none absolute bottom-5 right-5 z-20 inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-medium text-emerald-200"
                                      >
                                        <span>Next</span>
                                        <ArrowRight className="h-3 w-3" />
                                      </motion.div>
                                      <motion.div
                                        aria-hidden
                                        style={{ opacity: prevCueOpacity }}
                                        className="pointer-events-none absolute bottom-5 left-5 z-20 inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-medium text-emerald-200"
                                      >
                                        <span>Next</span>
                                        <ArrowRight className="h-3 w-3" />
                                      </motion.div>
                                    </>
                                  )}

                                  <motion.div
                                    animate={{ opacity: resolvedContentOpacity }}
                                    transition={{ duration: 0.22, ease: EASE_PEACE }}
                                    className="relative z-10 flex flex-1 min-h-0 flex-col justify-between gap-4 sm:gap-6"
                                  >
                                    <div className="flex items-center justify-between gap-2 shrink-0">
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

                                    <div className="flex-1 min-h-0 flex items-center justify-center overflow-hidden touch-none px-1 sm:px-5">
                                      <p
                                        className={`font-serif-soft text-zinc-50 text-center ${
                                          card.front.length > 160
                                            ? "text-[1.06rem] sm:text-[1.32rem] leading-snug"
                                            : "text-[1.28rem] sm:text-[1.68rem] leading-relaxed"
                                        }`}
                                      >
                                        {card.front}
                                      </p>
                                    </div>

                                    <div className="flex items-center justify-center text-xs text-zinc-500 shrink-0">
                                      <span className="sm:hidden">Tap to flip · Drag to move</span>
                                      <span className="hidden sm:inline">Tap to turn over</span>
                                    </div>
                                  </motion.div>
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
                                  className={`absolute inset-0 rounded-3xl border border-emerald-400/35 bg-[var(--bg-card-solid)] p-6 sm:p-9 flex flex-col justify-between gap-4 sm:gap-6 overflow-hidden touch-none ${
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

                                  {isFront && !tucking && visibleCards.length > 1 && (
                                    <>
                                      <motion.div
                                        aria-hidden
                                        style={{ opacity: nextCueOpacity }}
                                        className="pointer-events-none absolute bottom-5 right-5 z-20 inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-medium text-emerald-200"
                                      >
                                        <span>Next</span>
                                        <ArrowRight className="h-3 w-3" />
                                      </motion.div>
                                      <motion.div
                                        aria-hidden
                                        style={{ opacity: prevCueOpacity }}
                                        className="pointer-events-none absolute bottom-5 left-5 z-20 inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-medium text-emerald-200"
                                      >
                                        <span>Next</span>
                                        <ArrowRight className="h-3 w-3" />
                                      </motion.div>
                                    </>
                                  )}

                                  <motion.div
                                    animate={{ opacity: resolvedContentOpacity }}
                                    transition={{ duration: 0.22, ease: EASE_PEACE }}
                                    className="relative z-10 flex flex-1 min-h-0 flex-col justify-between gap-4 sm:gap-6"
                                  >
                                    <div className="flex items-center justify-between gap-2 shrink-0">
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

                                    <div className="flex-1 min-h-0 flex items-center justify-center overflow-hidden touch-none px-1 sm:px-5">
                                      <p
                                        className={`font-serif-soft text-zinc-50 text-center ${
                                          card.back.length > 160
                                            ? "text-[1.06rem] sm:text-[1.32rem] leading-snug"
                                            : "text-[1.28rem] sm:text-[1.62rem] leading-relaxed"
                                        }`}
                                      >
                                        {card.back}
                                      </p>
                                    </div>

                                    <div className="flex items-center justify-center text-xs text-zinc-500 shrink-0">
                                      Tap to see prompt again
                                    </div>
                                  </motion.div>
                                </div>
                              </motion.div>
                            )}
                          </motion.div>
                        </div>
                      </motion.div>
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
                  onClick={() => goPrev(false)}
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
                  onClick={() => goNext(false)}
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
      </div>

      {/* ==================== INDEX CARD LIBRARY FLOATING MODAL ==================== */}
      <IndexCardLibrary
        cards={libraryCards}
        activeDeckIds={activeDeckIds}
        activeCardId={activeCard?.id ?? null}
        statuses={statuses}
        externalEditCardId={externalEditCardId}
        onClearExternalEdit={() => setExternalEditCardId(null)}
        onOpenChange={setLibraryModalOpen}
        onJumpToCard={handleJumpToCard}
        onToggleInDeck={handleToggleInDeck}
        onAddMultipleToDeck={handleAddMultipleToDeck}
        onAddRandomCards={handleAddRandomCards}
        onDealFreshDeck={handleDealFreshDeck}
        onShuffleDeck={handleShuffleDeckFromLibrary}
        onResetDefaultDeck={handleResetDefaultDeck}
        onCycleCardStatus={handleCycleCardStatus}
        onCreateCard={handleCreateCard}
        onUpdateCard={handleUpdateCard}
        onDeleteCustomCard={handleDeleteCustomCard}
        onRestoreBuiltinCard={handleRestoreBuiltinCard}
      />

      {/* ==================== QUIET DELIBERATE PRACTICE LINKS (Desktop) ==================== */}
      <footer className="hidden sm:flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-5 text-xs text-zinc-500">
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
