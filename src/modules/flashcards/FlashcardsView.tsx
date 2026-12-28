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
  }: {
    dir: 1 | -1;
    reduced: boolean;
    shuffling?: boolean;
  }) =>
    reduced
      ? { opacity: 0, transition: { duration: 0.2 } }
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
  const [shufflePhase, setShufflePhase] = useState<"idle" | "fan" | "gather">("idle");
  const [shuffleSeq, setShuffleSeq] = useState(0);
  const [libraryModalOpen, setLibraryModalOpen] = useState(false);
  const [externalEditCardId, setExternalEditCardId] = useState<string | null>(null);

  const deckStageRef = useRef<HTMLDivElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const swipedRecentlyRef = useRef(false);
  const navSeqRef = useRef(0);
  const skipNextSaveSyncRef = useRef(false);
  const shuffleTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    return () => {
      shuffleTimersRef.current.forEach((t) => clearTimeout(t));
      shuffleTimersRef.current = [];
    };
  }, []);

  // Subtle physical 3D tilt on desktop hover (zero React re-renders via motion values)
  const rawTiltX = useMotionValue(0);
  const rawTiltY = useMotionValue(0);
  const tiltX = useSpring(rawTiltX, TILT_SPRING);
  const tiltY = useSpring(rawTiltY, TILT_SPRING);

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

  // Build the real visible stack (up to 3 physical cards: front + next 2 underneath)
  const stackItems = useMemo(() => {
    const n = visibleCards.length;
    if (n === 0) return [];
    const count = Math.min(3, n);
    const items: Array<{ card: ResolvedFlashcard; slot: 0 | 1 | 2 }> = [];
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
      {/* ==================== SERENE HEADER WITH COMPACT CONTROLS ==================== */}
      <header className="flex items-center sm:items-end justify-between gap-3 sm:gap-4 border-b border-[var(--border-subtle)] pb-3.5 sm:pb-6">
        <div className="space-y-1.5 min-w-0">
          <div className="hidden sm:inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.15em] text-zinc-500">
            <Layers className="h-3.5 w-3.5 text-emerald-300/85" />
            Practice Deck
          </div>
          <h1 className="font-serif-soft text-2xl sm:text-4xl text-zinc-50 leading-tight truncate">
            Emotional Maturity
          </h1>
          <p className="hidden sm:block text-sm text-zinc-400 leading-relaxed max-w-md">
            Tap a card to turn it over. Practice everyday{" "}
            <GlossaryTerm id="emotional_maturity">emotional maturity</GlossaryTerm> habits
            at your own pace - no streaks, no timer.
          </p>
        </div>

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
      <div ref={deckStageRef} className="overflow-x-clip px-2 -mx-2 pt-2 -mt-2">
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
          <div className="space-y-5 sm:space-y-8">
            <div
              className="relative isolate min-h-[312px] sm:min-h-[384px]"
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
                if (Math.abs(dx) >= 44 && dy < Math.abs(dx) * 0.8) {
                  swipedRecentlyRef.current = true;
                  setTimeout(() => {
                    swipedRecentlyRef.current = false;
                  }, 260);
                  if (dx < 0) goNext();
                  else goPrev();
                }
              }}
            >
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
                    className="pointer-events-none absolute inset-x-0 top-0 z-[5] min-h-[286px] sm:min-h-[348px] rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70"
                  />
                )}
              </AnimatePresence>

              <AnimatePresence
                initial={false}
                custom={{
                  dir: slideDir,
                  reduced: Boolean(prefersReducedMotion),
                  shuffling: shufflePhase !== "idle",
                }}
              >
                {stackItems.map(({ card, slot }) => {
                  const isFront = slot === 0;
                  const slotStyle = STACK_SLOTS[slot];
                  const cardStatus = statuses[card.id] ?? null;
                  const isCardFlipped = flippedCardId === card.id;
                  const isFanning = !prefersReducedMotion && shufflePhase === "fan";
                  const isGathering = !prefersReducedMotion && shufflePhase === "gather";

                  // Pull card out from behind stack onto front on "Previous"
                  const isPullingFromBack =
                    !prefersReducedMotion &&
                    shufflePhase === "idle" &&
                    isFront &&
                    navEvent?.dir === -1 &&
                    navEvent.toId === card.id;

                  // Small deck (N <= 3): front card visibly arcs to the back slot on "Next"
                  const isTuckingIntoVisibleBack =
                    !prefersReducedMotion &&
                    shufflePhase === "idle" &&
                    !isFront &&
                    navEvent?.dir === 1 &&
                    navEvent.fromId === card.id;

                  const slotInitial = prefersReducedMotion
                    ? { opacity: 0 }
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
                      custom={{
                        dir: slideDir,
                        reduced: Boolean(prefersReducedMotion),
                        shuffling: shufflePhase !== "idle",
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
                          className={`relative w-full h-[292px] sm:h-[360px] select-none focus:outline-none group ${
                            isFront ? "cursor-pointer" : ""
                          }`}
                        >
                          {prefersReducedMotion ? (
                            <div
                              className={`mirror-card rounded-3xl p-5 sm:p-9 h-[292px] sm:h-[360px] flex flex-col justify-between gap-3 sm:gap-6 overflow-hidden transition-colors duration-300 shadow-[0_20px_44px_-18px_rgba(0,0,0,0.46)] ${
                                isCardFlipped
                                  ? "border-emerald-400/35 bg-[var(--bg-card-solid)]"
                                  : "border-[var(--border-strong)] bg-[var(--bg-card-solid)]"
                              }`}
                            >
                              <div
                                style={{ opacity: slotStyle.contentOpacity }}
                                className="flex flex-1 min-h-0 flex-col justify-between gap-3 sm:gap-6 transition-opacity duration-300"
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
                                <div className="flex-1 min-h-0 flex items-center justify-center overflow-y-auto no-scrollbar px-1 sm:px-4">
                                  <p className="font-serif-soft text-[1.15rem] sm:text-[1.65rem] leading-snug sm:leading-relaxed text-zinc-50 text-center">
                                    {isCardFlipped ? card.back : card.front}
                                  </p>
                                </div>
                                <div className="flex items-center justify-center text-[11px] sm:text-xs text-zinc-500 shrink-0">
                                  {isCardFlipped
                                    ? "Tap to see prompt again"
                                    : "Tap to turn over · Swipe for next"}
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
                              className="relative w-full h-[292px] sm:h-[360px]"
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
                                className={`absolute inset-0 rounded-3xl border bg-[var(--bg-card-solid)] p-5 sm:p-9 flex flex-col justify-between gap-3 sm:gap-6 overflow-hidden transition-colors duration-300 ${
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

                                <div
                                  style={{ opacity: slotStyle.contentOpacity }}
                                  className="relative z-10 flex flex-1 min-h-0 flex-col justify-between gap-3 sm:gap-6 transition-opacity duration-300"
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

                                  <div className="flex-1 min-h-0 flex items-center justify-center overflow-y-auto no-scrollbar px-1 sm:px-5">
                                    <p className="font-serif-soft text-[1.15rem] sm:text-[1.68rem] leading-snug sm:leading-relaxed text-zinc-50 text-center">
                                      {card.front}
                                    </p>
                                  </div>

                                  <div className="flex items-center justify-center text-[11px] sm:text-xs text-zinc-500 shrink-0">
                                    <span className="sm:hidden">Tap to flip · Swipe for next</span>
                                    <span className="hidden sm:inline">Tap to turn over</span>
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
                                className={`absolute inset-0 rounded-3xl border border-emerald-400/35 bg-[var(--bg-card-solid)] p-5 sm:p-9 flex flex-col justify-between gap-3 sm:gap-6 overflow-hidden ${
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
                                  className="relative z-10 flex flex-1 min-h-0 flex-col justify-between gap-3 sm:gap-6 transition-opacity duration-300"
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

                                  <div className="flex-1 min-h-0 flex items-center justify-center overflow-y-auto no-scrollbar px-1 sm:px-5">
                                    <p className="font-serif-soft text-[1.15rem] sm:text-[1.62rem] leading-snug sm:leading-relaxed text-zinc-50 text-center">
                                      {card.back}
                                    </p>
                                  </div>

                                  <div className="flex items-center justify-center text-[11px] sm:text-xs text-zinc-500 shrink-0">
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
