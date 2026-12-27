"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Wind, X } from "lucide-react";
import { PatternStatusGlyph } from "@/components/PatternStatusGlyph";
import { TRANSITION_BACKDROP, TRANSITION_MODAL, TRANSITION_TAB } from "@/lib/motion";
import { sfx } from "@/lib/sfx";

export type SteadinessGateMode = "self-check" | "couples-self-check" | "today";

interface SteadinessCheckModalProps {
  open: boolean;
  mode: SteadinessGateMode;
  onClose: () => void;
  onProceed: (opts?: { presetOverwhelmed?: boolean }) => void;
}

const MODE_COPY: Record<
  SteadinessGateMode,
  {
    eyebrow: string;
    heading: string;
    subcopy: string;
    steadyTitle: string;
    steadyHint: string;
    stirredTitle?: string;
    stirredHint?: string;
    floodedTitle: string;
    floodedHint: string;
    careHeading: string;
    careBody: string;
    altHref?: string;
    altLabel?: string;
    continueLabel: string;
  }
> = {
  "self-check": {
    eyebrow: "Best in a steadier moment",
    heading: "How settled do you feel right now?",
    subcopy:
      "Long reflections can feel harsher than reality when you're in the middle of an anxious wave.",
    steadyTitle: "Feeling steady",
    steadyHint: "Ready for a clear, honest snapshot",
    stirredTitle: "A little stirred, still okay",
    stirredHint: "Able to reflect without being hard on myself",
    floodedTitle: "Anxious or flooded right now",
    floodedHint: "Might feel kinder to ground first",
    careHeading: "No rush at all.",
    careBody:
      "Take a quiet minute to help your body settle, or capture a quick 20-second Pulse instead.",
    altHref: "/check-in",
    altLabel: "Switch to 20s Pulse",
    continueLabel: "Continue to Deep Reflection anyway",
  },
  "couples-self-check": {
    eyebrow: "Best in a calmer moment",
    heading: "How settled are things between you right now?",
    subcopy:
      "Taking a fuller snapshot mid-argument can make scores feel sharper than how you usually connect.",
    steadyTitle: "Calm & steady",
    steadyHint: "Ready to reflect gently together",
    stirredTitle: "A little tense, still okay",
    stirredHint: "Able to answer with warmth and curiosity",
    floodedTitle: "Heated or flooded right now",
    floodedHint: "Might feel kinder to pause first",
    careHeading: "No rush at all.",
    careBody:
      "Take 60 seconds to breathe before reflecting, or share a quick Together Pulse instead.",
    altHref: "/us/today",
    altLabel: "Switch to Together Pulse",
    continueLabel: "Continue to Deep Reflection anyway",
  },
  today: {
    eyebrow: "Before you check in",
    heading: "How are you landing right now?",
    subcopy:
      "You're always welcome to log a pulse - or take 60 seconds to settle your nervous system first.",
    steadyTitle: "Ready to check in",
    steadyHint: "Steady enough, or ready to name what's here",
    floodedTitle: "Feeling overwhelmed right now",
    floodedHint: "Breathe for 60s first, or log gently",
    careHeading: "Let's slow the wave down.",
    careBody:
      "If your chest feels tight or your thoughts are racing, 60 seconds of breathing can help your body drop a gear before you check in.",
    continueLabel: "Log as Overwhelmed anyway",
  },
};

export function SteadinessCheckModal({
  open,
  mode,
  onClose,
  onProceed,
}: SteadinessCheckModalProps) {
  const [mounted, setMounted] = useState(false);
  const [step, setStep] = useState<"check" | "care">("check");

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) {
      const t = setTimeout(() => setStep("check"), 200);
      return () => clearTimeout(t);
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!mounted) return null;

  const copy = MODE_COPY[mode];

  const handleOpenPause = () => {
    sfx.tick(520);
    onClose();
    if (typeof window !== "undefined") {
      setTimeout(() => {
        window.dispatchEvent(new CustomEvent("lovemyself:open-pause"));
      }, 120);
    }
  };

  const handleProceed = (presetOverwhelmed = false) => {
    sfx.tick(560);
    onClose();
    onProceed(presetOverwhelmed ? { presetOverwhelmed: true } : undefined);
  };

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={TRANSITION_BACKDROP}
          onClick={onClose}
          className="fixed inset-0 z-[95] flex items-end sm:items-start justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-6 overflow-y-auto overscroll-contain"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={copy.heading}
            initial={{ opacity: 0, y: 18, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.99 }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.4 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 80 || info.velocity.y > 420) {
                onClose();
              }
            }}
            transition={TRANSITION_MODAL}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md sm:my-auto rounded-t-3xl sm:rounded-3xl border-t sm:border border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-7 shadow-2xl space-y-5 sm:space-y-6"
          >
            <div className="mx-auto h-1 w-10 rounded-full bg-white/[0.16] sm:hidden" aria-hidden />
            <AnimatePresence mode="wait">
              {step === "check" ? (
                <motion.div
                  key="check"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={TRANSITION_TAB}
                  className="space-y-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="text-[11px] uppercase tracking-[0.14em] text-zinc-500">
                        {copy.eyebrow}
                      </div>
                      <h2 className="font-serif-soft text-2xl text-zinc-50 leading-snug">
                        {copy.heading}
                      </h2>
                      <p className="text-xs text-zinc-400 leading-relaxed">
                        {copy.subcopy}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onClose}
                      aria-label="Close"
                      className="rounded-full p-1.5 text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06] transition cursor-pointer shrink-0"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={() => handleProceed(false)}
                      className="group w-full rounded-2xl border border-[var(--border-subtle)] bg-white/[0.025] hover:border-emerald-400/35 hover:bg-emerald-500/[0.06] px-4 py-3.5 text-left transition flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <PatternStatusGlyph
                          stage="softening"
                          className="h-6 w-6"
                          showTooltip={false}
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-zinc-100">
                            {copy.steadyTitle}
                          </div>
                          <div className="text-xs text-zinc-400">
                            {copy.steadyHint}
                          </div>
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 text-zinc-500 group-hover:text-emerald-300 group-hover:translate-x-0.5 transition shrink-0" />
                    </button>

                    {copy.stirredTitle && (
                      <button
                        type="button"
                        onClick={() => handleProceed(false)}
                        className="group w-full rounded-2xl border border-[var(--border-subtle)] bg-white/[0.025] hover:border-amber-400/35 hover:bg-amber-500/[0.06] px-4 py-3.5 text-left transition flex items-center justify-between gap-3 cursor-pointer"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <PatternStatusGlyph
                            stage="noticing"
                            className="h-6 w-6"
                            showTooltip={false}
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-zinc-100">
                              {copy.stirredTitle}
                            </div>
                            <div className="text-xs text-zinc-400">
                              {copy.stirredHint}
                            </div>
                          </div>
                        </div>
                        <ArrowRight className="h-4 w-4 text-zinc-500 group-hover:text-amber-300 group-hover:translate-x-0.5 transition shrink-0" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        sfx.tick(450);
                        setStep("care");
                      }}
                      className="group w-full rounded-2xl border border-[var(--border-subtle)] bg-white/[0.025] hover:border-rose-400/35 hover:bg-rose-500/[0.06] px-4 py-3.5 text-left transition flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <PatternStatusGlyph
                          stage="tender"
                          className="h-6 w-6"
                          showTooltip={false}
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-zinc-100">
                            {copy.floodedTitle}
                          </div>
                          <div className="text-xs text-zinc-400">
                            {copy.floodedHint}
                          </div>
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 text-zinc-500 group-hover:text-rose-300 group-hover:translate-x-0.5 transition shrink-0" />
                    </button>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="care"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={TRANSITION_TAB}
                  className="space-y-6 text-center py-1"
                >
                  <div className="flex justify-end -mb-3">
                    <button
                      type="button"
                      onClick={onClose}
                      aria-label="Close"
                      className="rounded-full p-1.5 text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06] transition cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-emerald-400/30 bg-emerald-500/12">
                    <PatternStatusGlyph
                      stage="softening"
                      className="h-7 w-7"
                      showTooltip={false}
                    />
                  </div>

                  <div className="space-y-2">
                    <h2 className="font-serif-soft text-2xl text-zinc-50">
                      {copy.careHeading}
                    </h2>
                    <p className="text-xs text-zinc-400 leading-relaxed max-w-sm mx-auto">
                      {copy.careBody}
                    </p>
                  </div>

                  <div className="flex flex-col gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={handleOpenPause}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-emerald-400/90 text-zinc-950 hover:bg-emerald-300 px-5 py-2.5 text-sm font-medium transition cursor-pointer"
                    >
                      <Wind className="h-4 w-4" />
                      Take a Breath (60s)
                    </button>

                    {copy.altHref && copy.altLabel && (
                      <Link
                        href={copy.altHref}
                        onClick={() => {
                          sfx.tick(500);
                          onClose();
                        }}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.03] hover:bg-white/[0.07] px-5 py-2.5 text-xs font-medium text-zinc-200 transition"
                      >
                        {copy.altLabel}
                      </Link>
                    )}

                    <button
                      type="button"
                      onClick={() => handleProceed(mode === "today")}
                      className="pt-1 text-xs text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
                    >
                      {copy.continueLabel} →
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
