"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ClipboardCheck,
  Lock,
  PlusCircle,
  Sparkles,
  Wind,
} from "lucide-react";
import { PatternStatusGlyph } from "@/components/PatternStatusGlyph";
import { getPersonalNames, type PersonalNames } from "@/lib/appSpace";
import { syncPersonalNamesEverywhere } from "@/lib/couplesStore";
import { updateOnboardingState } from "@/lib/onboarding";
import { sfx } from "@/lib/sfx";

const EASE_CALM = [0.22, 1, 0.36, 1] as const;
const TOTAL_STEPS = 4;

/** Deliberate, soft spoken-line reveal helper */
function SpokenLine({
  children,
  delay = 0,
  className = "",
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10, filter: "blur(3px)" }}
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      transition={{ duration: 0.65, delay, ease: EASE_CALM }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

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
  const [draftName, setDraftName] = useState("");
  const [initialNames, setInitialNames] = useState<PersonalNames>({
    myName: "",
    partnerName: "",
  });
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) {
      const t = setTimeout(() => {
        setStep(0);
      }, 260);
      return () => clearTimeout(t);
    }
    const existing = getPersonalNames();
    setInitialNames(existing);
    setDraftName(existing.myName);

    // Gently focus the name input once it arrives on Step 0
    const focusTimer = setTimeout(() => {
      nameInputRef.current?.focus();
    }, 1550);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        finishIntro();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener("keydown", onKeyDown);
    };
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
    if (step === 0 && next > 0) {
      persistNameIfChanged();
      sfx.chime();
    } else {
      sfx.tick(next > step ? 540 : 450);
    }
    setStep(next);
  };

  const firstName = draftName.trim();

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4, ease: EASE_CALM }}
          onClick={() => finishIntro()}
          className="fixed inset-0 z-[115] flex items-center justify-center bg-black/68 backdrop-blur-lg p-3 sm:p-6 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Welcome to LoveMyself"
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.48, ease: EASE_CALM }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-lg max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] flex flex-col rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 py-5 sm:p-9 shadow-2xl overflow-hidden"
          >
            {/* Whisper-quiet top bar: subtle progress dots; Skip is deferred until after Step 0 */}
            <div className="shrink-0 flex items-center justify-between gap-4 pb-4 sm:pb-6">
              <div
                className="flex items-center gap-1.5"
                aria-label={`Step ${step + 1} of ${TOTAL_STEPS}`}
              >
                {[0, 1, 2, 3].map((dot) => (
                  <button
                    key={dot}
                    type="button"
                    onClick={() => go(dot)}
                    aria-label={`Go to step ${dot + 1}`}
                    className={`h-1.5 rounded-full transition-all duration-500 cursor-pointer ${
                      dot === step
                        ? "w-7 bg-zinc-200/90"
                        : dot < step
                          ? "w-2 bg-emerald-400/70"
                          : "w-1.5 bg-white/[0.12]"
                    }`}
                  />
                ))}
              </div>

              {step > 0 ? (
                <motion.button
                  key="quiet-skip"
                  type="button"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 0.65 }}
                  whileHover={{ opacity: 1 }}
                  transition={{ duration: 0.5, delay: 0.8 }}
                  onClick={() => finishIntro()}
                  className="text-[11px] text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
                >
                  Skip for now
                </motion.button>
              ) : (
                <span className="h-4" aria-hidden />
              )}
            </div>

            {/* Narrative Stage */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain -mx-1 px-1 flex flex-col sm:min-h-[340px]">
              <div className="my-auto py-1">
              <AnimatePresence mode="wait">
                {/* STEP 0: DELIBERATE WARM GREETING & NAME FIRST */}
                {step === 0 && (
                  <motion.div
                    key="narrative-0"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0, y: -8, filter: "blur(3px)" }}
                    transition={{ duration: 0.36, ease: EASE_CALM }}
                    className="flex flex-col items-center text-center space-y-6"
                  >
                    {/* Soft Breathing Orb */}
                    <motion.div
                      initial={{ opacity: 0, scale: 0.86 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.8, delay: 0.1, ease: EASE_CALM }}
                      className="relative flex h-24 w-24 items-center justify-center"
                    >
                      <motion.div
                        aria-hidden
                        animate={{ scale: [1, 1.16, 1], opacity: [0.42, 0.82, 0.42] }}
                        transition={{ duration: 5.2, repeat: Infinity, ease: "easeInOut" }}
                        style={{
                          background:
                            "radial-gradient(circle, rgba(153,167,141,0.34) 0%, rgba(153,167,141,0.12) 45%, rgba(153,167,141,0) 72%)",
                        }}
                        className="pointer-events-none absolute -inset-6 rounded-full"
                      />
                      <div className="relative flex h-16 w-16 items-center justify-center rounded-full border border-[var(--border-strong)] bg-white/[0.04]">
                        <div className="h-4.5 w-4.5 rounded-full bg-[var(--text-primary)] opacity-85" />
                      </div>
                    </motion.div>

                    {/* Staggered Spoken Opening */}
                    <div className="space-y-2.5 max-w-sm">
                      <SpokenLine
                        delay={0.45}
                        className="text-sm text-zinc-400"
                      >
                        Hi there. Take a slow breath.
                      </SpokenLine>
                      <SpokenLine delay={1.05}>
                        <h2 className="font-serif-soft text-3xl text-zinc-50 leading-snug">
                          What should I call you?
                        </h2>
                      </SpokenLine>
                      <SpokenLine
                        delay={1.55}
                        className="text-xs text-zinc-500"
                      >
                        Everything here stays privately on your device.
                      </SpokenLine>
                    </div>

                    {/* Inviting Name Input + Primary Continue */}
                    <SpokenLine
                      delay={1.85}
                      className="w-full max-w-xs space-y-3 pt-1"
                    >
                      <input
                        ref={nameInputRef}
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
                        placeholder="Your first name"
                        className="mirror-input w-full rounded-full px-5 py-3 text-center text-base text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
                      />

                      <button
                        type="button"
                        onClick={() => go(1)}
                        className={`inline-flex w-full items-center justify-center gap-2 rounded-full px-6 py-2.5 text-sm font-medium transition cursor-pointer ${
                          firstName
                            ? "bg-zinc-100 text-zinc-950 hover:bg-white"
                            : "bg-white/[0.09] text-zinc-200 hover:bg-white/[0.14]"
                        }`}
                      >
                        {firstName ? `Continue as ${firstName}` : "Continue"}
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </SpokenLine>

                    {/* Deferred, Subdued Skip Option */}
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 0.7 }}
                      whileHover={{ opacity: 1 }}
                      transition={{ duration: 0.7, delay: 2.55, ease: EASE_CALM }}
                      className="pt-0.5"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          sfx.tick(460);
                          setStep(1);
                        }}
                        className="text-[11px] text-zinc-500 hover:text-zinc-300 transition cursor-pointer"
                      >
                        I&apos;d rather skip my name for now
                      </button>
                    </motion.div>
                  </motion.div>
                )}

                {/* STEP 1: PERSONAL ACKNOWLEDGMENT + TWO GENTLE HABITS */}
                {step === 1 && (
                  <motion.div
                    key="narrative-1"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0, y: -8, filter: "blur(3px)" }}
                    transition={{ duration: 0.36, ease: EASE_CALM }}
                    className="space-y-6"
                  >
                    <div className="text-center space-y-2.5">
                      <SpokenLine delay={0.15} className="text-sm text-zinc-400">
                        {firstName
                          ? `Glad you're here, ${firstName}.`
                          : "Glad you're here."}
                      </SpokenLine>
                      <SpokenLine delay={0.7}>
                        <h2 className="font-serif-soft text-2xl sm:text-3xl text-zinc-50 leading-snug">
                          Two gentle habits are all you need.
                        </h2>
                      </SpokenLine>
                      <SpokenLine delay={1.25} className="text-xs text-zinc-500">
                        No streaks, no pressure - just quiet check-ins at your pace.
                      </SpokenLine>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                      <motion.div
                        initial={{ opacity: 0, y: 14, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{ duration: 0.65, delay: 1.65, ease: EASE_CALM }}
                        className="rounded-3xl border border-[var(--border-subtle)] bg-white/[0.025] p-4 sm:p-5 space-y-2.5 sm:space-y-3.5"
                      >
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
                            Quick Check-in
                          </h3>
                          <p className="text-xs text-zinc-400 leading-relaxed">
                            Check in as feelings shift.
                          </p>
                        </div>
                      </motion.div>

                      <motion.div
                        initial={{ opacity: 0, y: 14, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{ duration: 0.65, delay: 2.0, ease: EASE_CALM }}
                        className="rounded-3xl border border-[var(--border-subtle)] bg-white/[0.025] p-4 sm:p-5 space-y-2.5 sm:space-y-3.5"
                      >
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
                            Deep Reflection
                          </h3>
                          <p className="text-xs text-zinc-400 leading-relaxed">
                            Map your 6 emotional strengths.
                          </p>
                        </div>
                      </motion.div>
                    </div>
                  </motion.div>
                )}

                {/* STEP 2: SUPPORT WHEN A WAVE HITS */}
                {step === 2 && (
                  <motion.div
                    key="narrative-2"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0, y: -8, filter: "blur(3px)" }}
                    transition={{ duration: 0.36, ease: EASE_CALM }}
                    className="space-y-6 text-center"
                  >
                    <div className="space-y-2.5">
                      <SpokenLine delay={0.15} className="text-sm text-zinc-400">
                        Some days feel steady. Others arrive like a wave.
                      </SpokenLine>
                      <SpokenLine delay={0.8}>
                        <h2 className="font-serif-soft text-3xl text-zinc-50 leading-snug">
                          Take a Breath is always one tap away.
                        </h2>
                      </SpokenLine>
                    </div>

                    {/* Visual Story: Heavy -> Shifting -> Steadier */}
                    <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1 text-xs text-zinc-300">
                      <motion.span
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.55, delay: 1.3, ease: EASE_CALM }}
                        className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] px-3.5 py-1.5"
                      >
                        <PatternStatusGlyph stage="tender" className="h-5 w-5" showTooltip={false} />
                        Heavy
                      </motion.span>
                      <motion.span
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ duration: 0.4, delay: 1.55 }}
                        className="text-zinc-600"
                        aria-hidden
                      >
                        →
                      </motion.span>
                      <motion.span
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.55, delay: 1.65, ease: EASE_CALM }}
                        className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] px-3.5 py-1.5"
                      >
                        <PatternStatusGlyph stage="noticing" className="h-5 w-5" showTooltip={false} />
                        Shifting
                      </motion.span>
                      <motion.span
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ duration: 0.4, delay: 1.9 }}
                        className="text-zinc-600"
                        aria-hidden
                      >
                        →
                      </motion.span>
                      <motion.span
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.55, delay: 2.0, ease: EASE_CALM }}
                        className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] px-3.5 py-1.5"
                      >
                        <PatternStatusGlyph stage="softening" className="h-5 w-5" showTooltip={false} />
                        Steadier
                      </motion.span>
                    </div>

                    <SpokenLine delay={2.3} className="flex flex-col items-center gap-2">
                      <div className="inline-flex items-center gap-3 rounded-2xl border border-emerald-400/25 bg-emerald-500/[0.09] px-5 py-3 text-sm font-medium text-emerald-200">
                        <Wind className="h-5 w-5 text-emerald-300" />
                        <span>Take a Breath · 60s</span>
                        <span className="rounded-md bg-emerald-400/12 px-1.5 py-0.5 font-mono text-[10px] text-emerald-200/80">
                          Cmd+Shift+G
                        </span>
                      </div>
                      <span className="text-xs text-zinc-500">
                        Tucked gently in the bottom-left corner whenever you need a reset.
                      </span>
                    </SpokenLine>
                  </motion.div>
                )}

                {/* STEP 3: QUIET START & GENTLE DOORWAY IN */}
                {step === 3 && (
                  <motion.div
                    key="narrative-3"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0, y: -8, filter: "blur(3px)" }}
                    transition={{ duration: 0.36, ease: EASE_CALM }}
                    className="space-y-6 text-center"
                  >
                    <div className="space-y-2.5">
                      <SpokenLine delay={0.15} className="text-sm text-zinc-400">
                        We&apos;ll keep things quiet while you settle in.
                      </SpokenLine>
                      <SpokenLine delay={0.75}>
                        <h2 className="font-serif-soft text-3xl text-zinc-50 leading-snug">
                          {firstName
                            ? `Where would you like to begin, ${firstName}?`
                            : "Where would you like to begin?"}
                        </h2>
                      </SpokenLine>
                    </div>

                    <SpokenLine delay={1.25} className="flex justify-center">
                      <div className="inline-flex flex-col items-start gap-2 rounded-2xl border border-[var(--border-subtle)] bg-white/[0.025] px-5 py-3.5 text-sm text-zinc-200">
                        <div className="flex items-center gap-2.5 font-medium text-zinc-100">
                          <span className="h-2 w-2 rounded-full bg-emerald-400" />
                          Summary · Quick Check-in · Deep Reflection
                        </div>
                        <div className="flex items-center gap-2 text-xs text-zinc-400 pl-4">
                          <Sparkles className="h-3.5 w-3.5 text-zinc-500" />
                          More tools wait gently underneath
                          <ChevronDown className="h-3.5 w-3.5 text-zinc-500" />
                        </div>
                      </div>
                    </SpokenLine>

                    <SpokenLine delay={1.75} className="flex flex-col gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => finishIntro("/check-in")}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-6 py-3 text-sm font-medium transition cursor-pointer"
                      >
                        Start with a 20s Pulse
                        <ArrowRight className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => finishIntro("/assessment")}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-[var(--border-strong)] bg-white/[0.03] hover:bg-white/[0.07] px-6 py-2.5 text-xs font-medium text-zinc-200 transition cursor-pointer"
                      >
                        Take my first Deep Reflection
                      </button>
                      <button
                        type="button"
                        onClick={() => finishIntro()}
                        className="pt-1 text-xs text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
                      >
                        Just look around
                      </button>
                      <button
                        type="button"
                        onClick={() => finishIntro("/vault#privacy-lock")}
                        className="inline-flex items-center justify-center gap-1.5 pt-1 text-[11px] text-zinc-500 hover:text-zinc-300 transition cursor-pointer"
                      >
                        <Lock className="h-3 w-3" />
                        Optional · Set up a 4-digit privacy lock
                      </button>
                    </SpokenLine>
                  </motion.div>
                )}
              </AnimatePresence>
              </div>
            </div>

            {/* Bottom Back / Next controls on steps 1 & 2 (Step 0 has its own inviting Continue) */}
            {step > 0 && step < TOTAL_STEPS - 1 && (
              <motion.div
                key={`nav-footer-${step}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.55, delay: step === 1 ? 2.15 : 2.35, ease: EASE_CALM }}
                className="shrink-0 flex items-center justify-between border-t border-[var(--border-subtle)] pt-4 mt-4 sm:pt-5 sm:mt-5"
              >
                <button
                  type="button"
                  onClick={() => go(step - 1)}
                  className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back
                </button>

                <button
                  type="button"
                  onClick={() => go(step + 1)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2 text-xs font-medium transition cursor-pointer"
                >
                  Next
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </motion.div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
