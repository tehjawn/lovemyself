"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ClipboardCheck,
  PlusCircle,
  Sparkles,
  Wind,
  X,
} from "lucide-react";
import { PatternStatusGlyph } from "@/components/PatternStatusGlyph";
import { getPersonalNames, type PersonalNames } from "@/lib/appSpace";
import { syncPersonalNamesEverywhere } from "@/lib/couplesStore";
import { updateOnboardingState } from "@/lib/onboarding";
import { sfx } from "@/lib/sfx";

const EASE = [0.22, 1, 0.36, 1] as const;
const TOTAL_STEPS = 4;

export function WelcomeIntroModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1);
  const [draftName, setDraftName] = useState("");
  const [initialNames, setInitialNames] = useState<PersonalNames>({
    myName: "",
    partnerName: "",
  });

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) {
      const t = setTimeout(() => {
        setStep(0);
        setDirection(1);
      }, 220);
      return () => clearTimeout(t);
    }
    const existing = getPersonalNames();
    setInitialNames(existing);
    setDraftName(existing.myName);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        finishIntro();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!mounted) return null;

  const persistNameIfChanged = () => {
    const cleaned = draftName.trim();
    if (cleaned !== initialNames.myName) {
      void syncPersonalNamesEverywhere({
        myName: cleaned,
        partnerName: initialNames.partnerName,
      });
    }
  };

  const finishIntro = (destHref?: string) => {
    persistNameIfChanged();
    updateOnboardingState({ introSeen: true });
    sfx.chime();
    onClose();
    if (destHref) {
      router.push(destHref);
    }
  };

  const go = (next: number) => {
    if (next === 1) {
      persistNameIfChanged();
    }
    sfx.tick(next > step ? 560 : 460);
    setDirection(next >= step ? 1 : -1);
    setStep(next);
  };

  const firstNameLabel = draftName.trim();

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          onClick={() => finishIntro()}
          className="fixed inset-0 z-[115] flex items-center justify-center bg-black/60 backdrop-blur-md p-4 sm:p-6"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Welcome to LoveMyself"
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.3, ease: EASE }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-lg rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 sm:p-8 shadow-2xl overflow-hidden"
          >
            {/* Subtle top bar: progress dots + quiet skip */}
            <div className="flex items-center justify-between gap-4 pb-6">
              <div className="flex items-center gap-1.5" aria-label={`Step ${step + 1} of ${TOTAL_STEPS}`}>
                {[0, 1, 2, 3].map((dot) => (
                  <button
                    key={dot}
                    type="button"
                    onClick={() => go(dot)}
                    aria-label={`Go to step ${dot + 1}`}
                    className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                      dot === step
                        ? "w-6 bg-zinc-200"
                        : dot < step
                          ? "w-2 bg-emerald-400/75"
                          : "w-1.5 bg-white/[0.15]"
                    }`}
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={() => finishIntro()}
                className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
              >
                Skip
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Step Stage */}
            <div className="min-h-[300px] flex flex-col justify-center">
              <AnimatePresence mode="wait" custom={direction}>
                {step === 0 && (
                  <motion.div
                    key="welcome-0"
                    initial={{ opacity: 0, x: direction * 14 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: direction * -14 }}
                    transition={{ duration: 0.28, ease: EASE }}
                    className="flex flex-col items-center text-center space-y-5"
                  >
                    <div className="relative flex h-24 w-24 items-center justify-center">
                      <motion.div
                        aria-hidden
                        animate={{ scale: [1, 1.18, 1], opacity: [0.3, 0.58, 0.3] }}
                        transition={{ duration: 4.8, repeat: Infinity, ease: "easeInOut" }}
                        className="absolute inset-0 rounded-full bg-emerald-400/20 blur-xl"
                      />
                      <div className="relative flex h-16 w-16 items-center justify-center rounded-full border border-[var(--border-strong)] bg-white/[0.04]">
                        <div className="h-4.5 w-4.5 rounded-full bg-[var(--text-primary)] opacity-85" />
                      </div>
                    </div>

                    <div className="space-y-2 max-w-sm">
                      <div className="text-[11px] uppercase tracking-[0.14em] text-zinc-500">
                        Welcome to LoveMyself
                      </div>
                      <h2 className="font-serif-soft text-3xl text-zinc-50 leading-snug">
                        A quiet space, 100% yours.
                      </h2>
                      <p className="text-sm text-zinc-400">
                        Private on your device. No accounts or streaks.
                      </p>
                    </div>

                    <div className="w-full max-w-xs pt-1">
                      <input
                        type="text"
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            go(1);
                          }
                        }}
                        maxLength={32}
                        placeholder="What should I call you? (optional)"
                        className="mirror-input w-full rounded-full px-4 py-2.5 text-center text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
                      />
                    </div>
                  </motion.div>
                )}

                {step === 1 && (
                  <motion.div
                    key="welcome-1"
                    initial={{ opacity: 0, x: direction * 14 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: direction * -14 }}
                    transition={{ duration: 0.28, ease: EASE }}
                    className="space-y-6"
                  >
                    <div className="text-center space-y-2">
                      <div className="text-[11px] uppercase tracking-[0.14em] text-zinc-500">
                        Start simple
                      </div>
                      <h2 className="font-serif-soft text-3xl text-zinc-50 leading-snug">
                        {firstNameLabel
                          ? `Two gentle habits, ${firstNameLabel}.`
                          : "Two gentle habits."}
                      </h2>
                      <p className="text-sm text-zinc-400">
                        All you need to begin.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                      <div className="rounded-3xl border border-[var(--border-subtle)] bg-white/[0.025] p-5 space-y-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-400/12 text-amber-200">
                            <PlusCircle className="h-5.5 w-5.5" />
                          </div>
                          <span className="rounded-full bg-amber-400/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-200/90">
                            20s
                          </span>
                        </div>
                        <div className="space-y-1">
                          <h3 className="font-serif-soft text-xl text-zinc-50">
                            Today
                          </h3>
                          <p className="text-xs text-zinc-400 leading-relaxed">
                            Check in as feelings shift.
                          </p>
                        </div>
                      </div>

                      <div className="rounded-3xl border border-[var(--border-subtle)] bg-white/[0.025] p-5 space-y-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-400/12 text-emerald-300">
                            <ClipboardCheck className="h-5.5 w-5.5" />
                          </div>
                          <span className="rounded-full bg-emerald-400/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300/90">
                            4 min
                          </span>
                        </div>
                        <div className="space-y-1">
                          <h3 className="font-serif-soft text-xl text-zinc-50">
                            Self-Check
                          </h3>
                          <p className="text-xs text-zinc-400 leading-relaxed">
                            Map your 6 emotional strengths.
                          </p>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}

                {step === 2 && (
                  <motion.div
                    key="welcome-2"
                    initial={{ opacity: 0, x: direction * 14 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: direction * -14 }}
                    transition={{ duration: 0.28, ease: EASE }}
                    className="space-y-6 text-center"
                  >
                    <div className="space-y-2">
                      <div className="text-[11px] uppercase tracking-[0.14em] text-zinc-500">
                        Always within reach
                      </div>
                      <h2 className="font-serif-soft text-3xl text-zinc-50 leading-snug">
                        Help when a wave hits.
                      </h2>
                      <p className="text-sm text-zinc-400">
                        A 60-second breath reset, anytime you need it.
                      </p>
                    </div>

                    <div className="flex flex-col items-center gap-4 pt-1">
                      <div className="inline-flex items-center gap-3 rounded-2xl border border-emerald-400/25 bg-emerald-500/[0.09] px-5 py-3 text-sm font-medium text-emerald-200">
                        <Wind className="h-5 w-5 text-emerald-300" />
                        <span>Pause &amp; Ground · 60s</span>
                        <span className="rounded-md bg-emerald-400/12 px-1.5 py-0.5 font-mono text-[10px] text-emerald-200/80">
                          Cmd+Shift+G
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-center gap-2.5 text-xs text-zinc-300">
                        <span className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] px-3.5 py-1.5">
                          <PatternStatusGlyph stage="tender" className="h-5 w-5" showTooltip={false} />
                          Heavy
                        </span>
                        <span className="text-zinc-600" aria-hidden>→</span>
                        <span className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] px-3.5 py-1.5">
                          <PatternStatusGlyph stage="noticing" className="h-5 w-5" showTooltip={false} />
                          Shifting
                        </span>
                        <span className="text-zinc-600" aria-hidden>→</span>
                        <span className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] px-3.5 py-1.5">
                          <PatternStatusGlyph stage="softening" className="h-5 w-5" showTooltip={false} />
                          Steadier
                        </span>
                      </div>
                    </div>
                  </motion.div>
                )}

                {step === 3 && (
                  <motion.div
                    key="welcome-3"
                    initial={{ opacity: 0, x: direction * 14 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: direction * -14 }}
                    transition={{ duration: 0.28, ease: EASE }}
                    className="space-y-5 text-center"
                  >
                    <div className="space-y-2">
                      <div className="text-[11px] uppercase tracking-[0.14em] text-zinc-500">
                        Quiet start
                      </div>
                      <h2 className="font-serif-soft text-3xl text-zinc-50 leading-snug">
                        The rest unfolds gently.
                      </h2>
                      <p className="text-sm text-zinc-400">
                        Extra tools stay tucked away until you&apos;re ready.
                      </p>
                    </div>

                    {/* Visual quiet sidebar preview */}
                    <div className="mx-auto inline-flex flex-col items-start gap-2 rounded-2xl border border-[var(--border-subtle)] bg-white/[0.025] px-5 py-3.5 text-sm text-zinc-200">
                      <div className="flex items-center gap-2.5 font-medium text-zinc-100">
                        <span className="h-2 w-2 rounded-full bg-emerald-400" />
                        Summary · Today · Self-Check
                      </div>
                      <div className="flex items-center gap-2 text-xs text-zinc-400 pl-4">
                        <Sparkles className="h-3.5 w-3.5 text-zinc-500" />
                        More tools (6)
                        <ChevronDown className="h-3.5 w-3.5 text-zinc-500" />
                      </div>
                    </div>

                    <div className="flex flex-col gap-2.5 pt-2">
                      <button
                        type="button"
                        onClick={() => finishIntro("/check-in")}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-6 py-2.5 text-sm font-medium transition cursor-pointer"
                      >
                        Start with a 20s Pulse
                        <ArrowRight className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => finishIntro("/assessment")}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-[var(--border-strong)] bg-white/[0.03] hover:bg-white/[0.07] px-6 py-2.5 text-xs font-medium text-zinc-200 transition cursor-pointer"
                      >
                        Take my first Self-Check
                      </button>
                      <button
                        type="button"
                        onClick={() => finishIntro()}
                        className="pt-0.5 text-xs text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
                      >
                        Just look around
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Bottom Back / Next controls on steps 0-2 */}
            {step < TOTAL_STEPS - 1 && (
              <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-5 mt-5">
                {step > 0 ? (
                  <button
                    type="button"
                    onClick={() => go(step - 1)}
                    className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back
                  </button>
                ) : (
                  <span />
                )}

                <button
                  type="button"
                  onClick={() => go(step + 1)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2 text-xs font-medium transition cursor-pointer"
                >
                  Next
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
