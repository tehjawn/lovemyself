"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  HeartPulse,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import { EASE_PEACE, TRANSITION_BACKDROP } from "@/lib/motion";
import { sfx } from "@/lib/sfx";
import { showCalmToast } from "@/lib/toastStore";
import {
  toneToVisualClass,
  type FeelingTone,
  type StorySlide,
  type StorySlideTone,
} from "@/lib/reviewStory";
import { WinSticker } from "./WinStickers";

interface ReviewStoryDeckProps {
  open: boolean;
  slides: StorySlide[];
  storyLabel: string;
  onClose: () => void;
  onOpenTrends: () => void;
}

const SLIDE_AURA: Record<
  StorySlideTone,
  { glow: string; kicker: string; dot: string }
> = {
  sage: {
    glow: "rgba(153, 167, 141, 0.2)",
    kicker: "text-emerald-300/85",
    dot: "bg-emerald-300/80",
  },
  oat: {
    glow: "rgba(212, 189, 160, 0.2)",
    kicker: "text-amber-200/85",
    dot: "bg-amber-200/80",
  },
  clay: {
    glow: "rgba(207, 163, 151, 0.19)",
    kicker: "text-rose-200/85",
    dot: "bg-rose-300/80",
  },
  slate: {
    glow: "rgba(163, 178, 186, 0.18)",
    kicker: "text-cyan-200/85",
    dot: "bg-cyan-300/80",
  },
};

const WAVE_OFFSET_Y: Record<FeelingTone, number> = {
  still: -18,
  steady: -9,
  stirred: 0,
  heavy: 10,
  flooded: 18,
};

export function ReviewStoryDeck({
  open,
  slides,
  storyLabel,
  onClose,
  onOpenTrends,
}: ReviewStoryDeckProps) {
  const prefersReducedMotion = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [copiedThread, setCopiedThread] = useState(false);

  const touchStartRef = useRef<{ x: number; y: number; t: number } | null>(null);
  const swipedRef = useRef(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Reset to slide 0 cleanly whenever opened
  useEffect(() => {
    if (open) {
      setIndex(0);
      setDirection(1);
      setCopiedThread(false);
      sfx.warmUp();
    }
  }, [open]);

  const total = slides.length;
  const currentSlide = slides[Math.min(index, Math.max(0, total - 1))] ?? null;

  const goNext = useCallback(() => {
    if (total === 0) return;
    if (index >= total - 1) {
      sfx.tick(460);
      onClose();
      return;
    }
    const nextIdx = index + 1;
    setDirection(1);
    setIndex(nextIdx);
    if (nextIdx === total - 1) {
      sfx.chime();
    } else {
      sfx.tick(520 + Math.min(nextIdx, 5) * 18);
    }
  }, [index, onClose, total]);

  const goPrev = useCallback(() => {
    if (index <= 0) return;
    setDirection(-1);
    setIndex(index - 1);
    sfx.tick(460);
  }, [index]);

  const jumpTo = useCallback(
    (target: number) => {
      if (target < 0 || target >= total || target === index) return;
      setDirection(target > index ? 1 : -1);
      setIndex(target);
      sfx.tick(500);
    },
    [index, total]
  );

  // Keyboard navigation + Escape
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Escape") {
        e.preventDefault();
        sfx.tick(440);
        onClose();
      } else if (e.key === "ArrowRight" || e.key === " ") {
        e.preventDefault();
        goNext();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        goPrev();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [goNext, goPrev, onClose, open]);

  const handleCopyIntention = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedThread(true);
      sfx.chime();
      showCalmToast({
        message: "Intention copied",
        tone: "sage",
        durationMs: 2400,
      });
      setTimeout(() => setCopiedThread(false), 2000);
    } catch {
      showCalmToast({
        message: "Could not access clipboard",
        tone: "amber",
        durationMs: 2800,
      });
    }
  };

  if (!mounted || !currentSlide) return null;

  const aura = SLIDE_AURA[currentSlide.tone];
  const isFirst = index === 0;
  const isLast = index === total - 1;

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    if (!t) return;
    touchStartRef.current = { x: t.clientX, y: t.clientY, t: Date.now() };
    swipedRef.current = false;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      swipedRef.current = true;
      if (dx < 0) goNext();
      else goPrev();
    }
  };

  const handleStageTap = (e: React.MouseEvent<HTMLDivElement>) => {
    if (swipedRef.current) {
      swipedRef.current = false;
      return;
    }
    const target = e.target as HTMLElement | null;
    if (target?.closest("button, a")) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
    if (relX < 0.28) {
      goPrev();
    } else {
      goNext();
    }
  };

  const slideVariants = {
    enter: (dir: number) => ({
      opacity: 0,
      x: prefersReducedMotion ? 0 : dir * 32,
      scale: prefersReducedMotion ? 1 : 0.985,
    }),
    center: {
      opacity: 1,
      x: 0,
      scale: 1,
    },
    exit: (dir: number) => ({
      opacity: 0,
      x: prefersReducedMotion ? 0 : dir * -28,
      scale: prefersReducedMotion ? 1 : 0.985,
    }),
  };

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="review-story-deck"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={TRANSITION_BACKDROP}
          role="dialog"
          aria-modal="true"
          aria-label="Story Review Experience"
          className="fixed inset-0 z-[145] h-[100dvh] flex flex-col justify-between bg-[var(--bg-obsidian)]/98 backdrop-blur-2xl overflow-hidden select-none"
        >
          {/* Soft Edge-Weighted Atmospheric Mood Wash (shifts smoothly per slide) */}
          <div
            aria-hidden
            style={{
              background: `radial-gradient(ellipse 48% 54% at 10% 24%, ${aura.glow} 0%, transparent 72%), radial-gradient(ellipse 48% 54% at 90% 76%, ${aura.glow} 0%, transparent 72%)`,
            }}
            className="pointer-events-none absolute inset-0 transition-[background] duration-1000"
          />

          {/* ==================== TOP STORY PROGRESS BAR + QUIET HEADER ==================== */}
          <header className="relative z-10 w-full max-w-2xl mx-auto px-4 sm:px-6 pt-[max(0.85rem,env(safe-area-inset-top))] space-y-2.5">
            {/* Segmented Spotify-Wrapped-style progress bars */}
            <div
              className="flex items-center gap-1.5"
              role="tablist"
              aria-label="Story chapters"
            >
              {slides.map((s, i) => {
                const isDone = i < index;
                const isCurrent = i === index;
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="tab"
                    aria-selected={isCurrent}
                    aria-label={`Slide ${i + 1} of ${total}`}
                    onClick={() => jumpTo(i)}
                    data-no-press
                    className="group flex-1 py-2 -my-2 cursor-pointer focus:outline-none"
                  >
                    <div className="h-[2.5px] w-full overflow-hidden rounded-full bg-white/[0.12] group-hover:bg-white/[0.2] transition-colors">
                      {isDone ? (
                        <div className="h-full w-full rounded-full bg-zinc-200/80" />
                      ) : isCurrent ? (
                        <motion.div
                          key={`seg-${i}`}
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: 1 }}
                          transition={{
                            duration: prefersReducedMotion ? 0.1 : 0.55,
                            ease: EASE_PEACE,
                          }}
                          style={{ transformOrigin: "left" }}
                          className="h-full w-full rounded-full bg-zinc-100"
                        />
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Subtle top bar */}
            <div className="flex items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 text-xs text-zinc-400">
                <span className={`h-1.5 w-1.5 rounded-full ${aura.dot}`} />
                <span>{storyLabel}</span>
              </div>

              <button
                type="button"
                onClick={() => {
                  sfx.tick(440);
                  onClose();
                }}
                aria-label="Close story review"
                className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white/[0.03] hover:bg-white/[0.08] px-3 py-1.5 text-xs text-zinc-300 hover:text-zinc-50 transition cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Close</span>
              </button>
            </div>
          </header>

          {/* ==================== CENTER SWIPEABLE / TAPPABLE STORY STAGE ==================== */}
          <div
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            onClick={handleStageTap}
            className="relative z-10 flex-1 min-h-0 flex items-center justify-center px-6 sm:px-10 py-4 overflow-y-auto"
          >
            <div className="w-full max-w-xl mx-auto">
              <AnimatePresence mode="wait" custom={direction}>
                <motion.div
                  key={currentSlide.id}
                  custom={direction}
                  variants={slideVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={{ duration: 0.36, ease: EASE_PEACE }}
                  className="flex flex-col items-center text-center space-y-6"
                >
                  {/* SLIDE 1: COVER */}
                  {currentSlide.kind === "cover" && (
                    <>
                      <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-white/[0.04] px-3.5 py-1 text-xs text-zinc-200">
                        <span className={`h-1.5 w-1.5 rounded-full ${aura.dot}`} />
                        <span>{currentSlide.weatherLabel}</span>
                      </div>

                      <div className="space-y-3">
                        <div className="text-[11px] uppercase tracking-[0.16em] text-zinc-500">
                          {currentSlide.kicker}
                        </div>
                        <h2 className="font-serif-soft text-[1.8rem] sm:text-[2.45rem] text-zinc-50 leading-[1.24] tracking-tight">
                          {currentSlide.headline}
                        </h2>
                      </div>

                      {currentSlide.feelingsPreview.length > 0 && (
                        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                          {currentSlide.feelingsPreview.map((f) => {
                            const vis = toneToVisualClass(f.tone);
                            return (
                              <span
                                key={f.word}
                                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs ${vis.pill}`}
                              >
                                <span className={`h-1.5 w-1.5 rounded-full ${vis.dot}`} />
                                {f.word}
                              </span>
                            );
                          })}
                        </div>
                      )}

                      <p className="text-xs text-zinc-500 pt-2">
                        {currentSlide.subtitle}
                      </p>
                    </>
                  )}

                  {/* SLIDE 2: FEELINGS CONSTELLATION */}
                  {currentSlide.kind === "feelings" && (
                    <>
                      <div className={`text-[11px] uppercase tracking-[0.16em] ${aura.kicker}`}>
                        {currentSlide.kicker}
                      </div>

                      <motion.div
                        initial={prefersReducedMotion ? false : { scale: 0.94, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ duration: 0.45, delay: 0.08, ease: EASE_PEACE }}
                        className="font-serif-soft text-[2.85rem] sm:text-[4rem] text-zinc-50 leading-none tracking-tight py-1"
                      >
                        {currentSlide.leadWord}
                      </motion.div>

                      {currentSlide.feelings.length > 1 && (
                        <div className="flex flex-wrap items-center justify-center gap-2 max-w-md">
                          {currentSlide.feelings.slice(1).map((f, idx) => {
                            const vis = toneToVisualClass(f.tone);
                            return (
                              <motion.span
                                key={f.word}
                                initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{
                                  duration: 0.34,
                                  delay: 0.14 + idx * 0.06,
                                  ease: EASE_PEACE,
                                }}
                                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs sm:text-sm ${vis.pill}`}
                              >
                                <span className={`h-1.5 w-1.5 rounded-full ${vis.dot}`} />
                                {f.word}
                              </motion.span>
                            );
                          })}
                        </div>
                      )}

                      <p className="text-sm sm:text-base text-zinc-300 leading-relaxed max-w-md pt-1">
                        {currentSlide.reflection}
                      </p>
                    </>
                  )}

                  {/* SLIDE 3: EMOTIONAL RHYTHM & BODY ECHO */}
                  {currentSlide.kind === "rhythm" && (
                    <>
                      <div className={`text-[11px] uppercase tracking-[0.16em] ${aura.kicker}`}>
                        {currentSlide.kicker}
                      </div>

                      <h2 className="font-serif-soft text-[1.75rem] sm:text-[2.2rem] text-zinc-50 leading-snug">
                        {currentSlide.title}
                      </h2>

                      {currentSlide.wave.length > 0 && (
                        <div className="w-full max-w-md py-5 px-2">
                          <div className="flex items-center justify-center gap-2.5 sm:gap-3.5 h-16">
                            {currentSlide.wave.map((pt, i) => {
                              const vis = toneToVisualClass(pt.tone);
                              const y = WAVE_OFFSET_Y[pt.tone];
                              return (
                                <motion.div
                                  key={`${pt.date}-${i}`}
                                  initial={
                                    prefersReducedMotion
                                      ? false
                                      : { opacity: 0, scale: 0.6, y: 0 }
                                  }
                                  animate={{ opacity: 1, scale: 1, y }}
                                  transition={{
                                    duration: 0.42,
                                    delay: 0.06 + i * 0.04,
                                    ease: EASE_PEACE,
                                  }}
                                  title={
                                    pt.feeling
                                      ? `${pt.shortDate}: ${pt.feeling}`
                                      : pt.shortDate
                                  }
                                  className="flex flex-col items-center gap-1"
                                >
                                  <span
                                    style={{
                                      boxShadow: `0 0 14px ${vis.glow}`,
                                    }}
                                    className={`h-3 w-3 sm:h-3.5 sm:w-3.5 rounded-full ${vis.dot}`}
                                  />
                                </motion.div>
                              );
                            })}
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-zinc-500 pt-2">
                            <span>{currentSlide.wave[0]?.shortDate}</span>
                            <span>
                              {currentSlide.wave[currentSlide.wave.length - 1]?.shortDate}
                            </span>
                          </div>
                        </div>
                      )}

                      {currentSlide.bodyEcho && (
                        <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.03] px-4 py-3 text-center space-y-0.5 max-w-sm">
                          <div className="text-xs font-medium text-zinc-100">
                            {currentSlide.bodyEcho.label}
                          </div>
                          <div className="text-xs text-zinc-400">
                            {currentSlide.bodyEcho.cue}
                          </div>
                        </div>
                      )}

                      <p className="text-sm sm:text-base text-zinc-300 leading-relaxed max-w-md">
                        {currentSlide.note}
                      </p>
                    </>
                  )}

                  {/* SLIDE 4: STEADYING OBSERVATION */}
                  {currentSlide.kind === "steadying" && (
                    <>
                      <div className={`text-[11px] uppercase tracking-[0.16em] ${aura.kicker}`}>
                        {currentSlide.kicker}
                      </div>

                      <h2 className="font-serif-soft text-[1.85rem] sm:text-[2.4rem] text-zinc-50 leading-[1.24]">
                        {currentSlide.title}
                      </h2>

                      <div className="h-px w-10 bg-[var(--border-strong)]" aria-hidden />

                      <p className="text-sm sm:text-[1.04rem] text-zinc-300 leading-[1.75] max-w-md">
                        {currentSlide.detail}
                      </p>
                    </>
                  )}

                  {/* SLIDE 5: TENDER OBSERVATION + PULL QUOTE */}
                  {currentSlide.kind === "tender" && (
                    <>
                      <div className={`text-[11px] uppercase tracking-[0.16em] ${aura.kicker}`}>
                        {currentSlide.kicker}
                      </div>

                      <h2 className="font-serif-soft text-[1.8rem] sm:text-[2.3rem] text-zinc-50 leading-[1.25]">
                        {currentSlide.title}
                      </h2>

                      <p className="text-sm sm:text-base text-zinc-300 leading-[1.72] max-w-md">
                        {currentSlide.detail}
                      </p>

                      {currentSlide.quote && (
                        <blockquote className="mt-1 max-w-md rounded-2xl border border-[var(--border-subtle)] bg-white/[0.025] px-5 py-4 font-serif-soft italic text-[0.98rem] sm:text-[1.05rem] text-zinc-200 leading-relaxed">
                          &ldquo;{currentSlide.quote}&rdquo;
                        </blockquote>
                      )}
                    </>
                  )}

                  {/* SLIDE 6: FEATURED SMALL WIN */}
                  {currentSlide.kind === "win" && (
                    <>
                      <div className={`text-[11px] uppercase tracking-[0.16em] ${aura.kicker}`}>
                        {currentSlide.kicker}
                      </div>

                      {currentSlide.sticker && (
                        <motion.div
                          initial={prefersReducedMotion ? false : { scale: 0.85, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          transition={{ duration: 0.45, ease: EASE_PEACE }}
                          className="flex h-20 w-20 items-center justify-center rounded-3xl border border-amber-300/20 bg-amber-400/10"
                        >
                          <WinSticker id={currentSlide.sticker} className="h-12 w-12" />
                        </motion.div>
                      )}

                      <h2 className="font-serif-soft text-[1.8rem] sm:text-[2.3rem] text-zinc-50 leading-[1.26] max-w-md">
                        &ldquo;{currentSlide.title}&rdquo;
                      </h2>

                      <p className="text-sm sm:text-base text-zinc-300 leading-relaxed max-w-md">
                        {currentSlide.note}
                      </p>
                    </>
                  )}

                  {/* SLIDE 7: THREAD TO CARRY FORWARD */}
                  {currentSlide.kind === "thread" && (
                    <>
                      <div className={`text-[11px] uppercase tracking-[0.16em] ${aura.kicker}`}>
                        {currentSlide.kicker}
                      </div>

                      <h2 className="font-serif-soft text-[1.85rem] sm:text-[2.35rem] text-zinc-50 leading-[1.25]">
                        {currentSlide.title}
                      </h2>

                      <p className="text-sm sm:text-[1.04rem] text-zinc-300 leading-[1.75] max-w-md">
                        {currentSlide.invitation}
                      </p>

                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyIntention(
                            `${currentSlide.title}: ${currentSlide.invitation}`
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.04] hover:bg-white/[0.09] px-4 py-2 text-xs text-zinc-200 transition cursor-pointer"
                      >
                        {copiedThread ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-300" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5 text-zinc-400" />
                            Copy this intention
                          </>
                        )}
                      </button>
                    </>
                  )}

                  {/* SLIDE 8: CLOSING BREATH */}
                  {currentSlide.kind === "closing" && (
                    <>
                      <div className="flex h-12 w-12 items-center justify-center rounded-full border border-emerald-300/25 bg-emerald-400/10 text-emerald-200">
                        <Sparkles className="h-5 w-5" />
                      </div>

                      <div className="space-y-3">
                        <div className="text-[11px] uppercase tracking-[0.16em] text-zinc-500">
                          {currentSlide.kicker}
                        </div>
                        <h2 className="font-serif-soft text-[1.9rem] sm:text-[2.45rem] text-zinc-50 leading-[1.24]">
                          {currentSlide.headline}
                        </h2>
                        <p className="text-sm sm:text-base text-zinc-400 leading-relaxed max-w-md mx-auto">
                          {currentSlide.subtitle}
                        </p>
                      </div>

                      {currentSlide.biometricNote && (
                        <p className="flex items-start gap-2 rounded-2xl border border-[var(--border-subtle)] bg-white/[0.025] px-4 py-3 text-xs text-zinc-400 italic max-w-md text-left">
                          <HeartPulse className="h-3.5 w-3.5 text-zinc-400 shrink-0 mt-0.5" />
                          <span>{currentSlide.biometricNote}</span>
                        </p>
                      )}

                      <div className="flex flex-wrap items-center justify-center gap-2.5 pt-3">
                        <button
                          type="button"
                          onClick={() => {
                            sfx.tick(520);
                            onClose();
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2.5 text-xs font-medium transition cursor-pointer"
                        >
                          Done
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            sfx.tick(520);
                            onClose();
                            onOpenTrends();
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.04] hover:bg-white/[0.09] px-4 py-2.5 text-xs text-zinc-200 transition cursor-pointer"
                        >
                          <span>See Trends</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            sfx.tick(500);
                            setDirection(-1);
                            setIndex(0);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Replay
                        </button>
                      </div>
                    </>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          {/* ==================== QUIET BOTTOM CONTROLS ==================== */}
          <footer className="relative z-10 w-full max-w-2xl mx-auto px-5 sm:px-6 pb-[max(1.1rem,env(safe-area-inset-bottom))] pt-2 flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={isFirst}
              onClick={goPrev}
              aria-label="Previous slide"
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.03] hover:bg-white/[0.08] px-3.5 py-2 text-xs text-zinc-300 transition cursor-pointer disabled:opacity-25 disabled:cursor-default"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back</span>
            </button>

            <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
              {index + 1} / {total}
            </span>

            <button
              type="button"
              onClick={goNext}
              aria-label={isLast ? "Finish story" : "Next slide"}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium transition cursor-pointer ${
                isLast
                  ? "bg-zinc-100 text-zinc-950 hover:bg-white"
                  : "border border-[var(--border-strong)] bg-white/[0.06] hover:bg-white/[0.12] text-zinc-100"
              }`}
            >
              <span>{isLast ? "Finish" : "Next"}</span>
              {!isLast && <ArrowRight className="h-3.5 w-3.5" />}
            </button>
          </footer>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
