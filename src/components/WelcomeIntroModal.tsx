"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  ClipboardCheck,
  MessageCircle,
  Moon,
  PlusCircle,
  Sun,
  Wind,
} from "lucide-react";
import { PatternStatusGlyph } from "@/components/PatternStatusGlyph";
import { getPersonalNames, type PersonalNames } from "@/lib/appSpace";
import { syncPersonalNamesEverywhere } from "@/lib/couplesStore";
import { updateOnboardingState } from "@/lib/onboarding";
import { applyThemeId, readDomThemeId, type ThemeId } from "@/lib/theme";
import { getWorkspacePrefs, updateWorkspacePrefs } from "@/lib/workspacePrefs";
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
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: Math.min(delay, 0.35), ease: EASE_CALM }}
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
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [mounted, setMounted] = useState(false);
  const [step, setStep] = useState(0);
  const [draftName, setDraftName] = useState("");
  const [selectedTheme, setSelectedTheme] = useState<ThemeId>("candlelight");
  const [couplesOptIn, setCouplesOptIn] = useState(false);
  const [initialNames, setInitialNames] = useState<PersonalNames>({
    myName: "",
    partnerName: "",
  });
  const modalRef = useRef<HTMLDivElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setMounted(true);
    setSelectedTheme(readDomThemeId());
    setCouplesOptIn(getWorkspacePrefs().showCouplesSpace);
  }, []);

  useEffect(() => {
    if (!open) {
      if (previousFocusRef.current) {
        previousFocusRef.current.focus();
        previousFocusRef.current = null;
      }
      const t = setTimeout(() => {
        setStep(0);
      }, 260);
      return () => clearTimeout(t);
    }
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const existing = getPersonalNames();
    setInitialNames(existing);
    setDraftName(existing.myName);

    const focusTimer = setTimeout(() => {
      if (nameInputRef.current) {
        nameInputRef.current.focus();
      } else {
        modalRef.current?.focus();
      }
    }, 60);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        finishIntro();
        return;
      }
      if (e.key === "Tab" && modalRef.current) {
        const focusables = modalRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length > 0) {
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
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
            ref={modalRef}
            tabIndex={-1}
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
                    className={`h-1.5 rounded-full transition-[width,background-color] duration-500 cursor-pointer ${
                      dot === step
                        ? "w-7 bg-zinc-200/90"
                        : dot < step
                          ? "w-2 bg-emerald-400/70"
                          : "w-1.5 bg-white/[0.12]"
                    }`}
                  />
                ))}
              </div>

              {step < TOTAL_STEPS - 1 ? (
                <button
                  key="quiet-skip"
                  type="button"
                  onClick={() => finishIntro()}
                  className="text-xs text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
                >
                  Skip for now
                </button>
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
                    {/* Soft Breathing Orb (self-contained glow box so radial gradient never clips) */}
                    <motion.div
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.55, delay: 0.06, ease: EASE_CALM }}
                      className="relative flex h-28 w-28 items-center justify-center shrink-0"
                    >
                      <motion.div
                        aria-hidden
                        animate={
                          prefersReducedMotion
                            ? { opacity: 0.55 }
                            : { scale: [0.94, 1.04, 0.94], opacity: [0.42, 0.82, 0.42] }
                        }
                        transition={
                          prefersReducedMotion
                            ? undefined
                            : { duration: 5.2, repeat: Infinity, ease: "easeInOut" }
                        }
                        style={{
                          background:
                            "radial-gradient(circle, rgba(153,167,141,0.34) 0%, rgba(153,167,141,0.12) 42%, rgba(153,167,141,0) 68%)",
                        }}
                        className="pointer-events-none absolute inset-0 rounded-full"
                      />
                      <div className="relative flex h-16 w-16 items-center justify-center rounded-full border border-[var(--border-strong)] bg-white/[0.04]">
                        <div className="h-4.5 w-4.5 rounded-full bg-[var(--text-primary)] opacity-85" />
                      </div>
                    </motion.div>

                    {/* Snappy Spoken Opening (zero artificial wait) */}
                    <div className="space-y-2 max-w-sm">
                      <SpokenLine delay={0.05} className="text-sm text-zinc-400">
                        Private on this device. Zero account needed.
                      </SpokenLine>
                      <SpokenLine delay={0.12}>
                        <h2 className="font-serif-soft text-3xl text-zinc-50 leading-snug">
                          What should I call you?
                        </h2>
                      </SpokenLine>
                    </div>

                    {/* Inviting Name Input + Primary Continue + Daylight/Dark Choice */}
                    <SpokenLine
                      delay={0.18}
                      className="w-full max-w-xs space-y-3 pt-1"
                    >
                      <input
                        ref={nameInputRef}
                        type="text"
                        aria-label="Your first name (optional)"
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            go(1);
                          }
                        }}
                        maxLength={32}
                        placeholder="First name (optional)"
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

                      {/* Warm Dark / Paper Light / High Contrast on one clean balanced row */}
                      <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1 -mx-4">
                        <button
                          type="button"
                          onClick={() => {
                            sfx.tick(520);
                            setSelectedTheme("candlelight");
                            applyThemeId("candlelight");
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] whitespace-nowrap transition cursor-pointer ${
                            selectedTheme === "candlelight"
                              ? "border-[var(--border-strong)] bg-white/[0.08] text-zinc-100 font-medium"
                              : "border-[var(--border-subtle)] text-zinc-400 hover:text-zinc-200"
                          }`}
                        >
                          <Moon className="h-3 w-3" />
                          Warm Dark
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            sfx.tick(560);
                            setSelectedTheme("sunlit-linen");
                            applyThemeId("sunlit-linen");
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] whitespace-nowrap transition cursor-pointer ${
                            selectedTheme === "sunlit-linen"
                              ? "border-[var(--border-strong)] bg-white/[0.08] text-zinc-100 font-medium"
                              : "border-[var(--border-subtle)] text-zinc-400 hover:text-zinc-200"
                          }`}
                        >
                          <Sun className="h-3 w-3" />
                          Paper Light
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            sfx.tick(580);
                            setSelectedTheme("high-contrast");
                            applyThemeId("high-contrast");
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] whitespace-nowrap transition cursor-pointer ${
                            selectedTheme === "high-contrast"
                              ? "border-[var(--border-strong)] bg-white/[0.12] text-zinc-50 font-medium"
                              : "border-[var(--border-subtle)] text-zinc-400 hover:text-zinc-200"
                          }`}
                        >
                          High Contrast
                        </button>
                      </div>
                    </SpokenLine>

                    <div className="pt-0.5">
                      <button
                        type="button"
                        onClick={() => finishIntro("/practice?start=dry-text-shift")}
                        className="text-xs text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
                      >
                        Jump straight into a 45s text scenario →
                      </button>
                    </div>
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
                      <SpokenLine delay={0.04} className="text-sm text-zinc-400">
                        {firstName
                          ? `Glad you're here, ${firstName}.`
                          : "Glad you're here."}
                      </SpokenLine>
                      <SpokenLine delay={0.1}>
                        <h2 className="font-serif-soft text-2xl sm:text-3xl text-zinc-50 leading-snug">
                          Two gentle habits are all you need.
                        </h2>
                      </SpokenLine>
                      <SpokenLine delay={0.15} className="text-xs text-zinc-500">
                        No streaks, no pressure - just quiet check-ins at your pace.
                      </SpokenLine>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                      <motion.div
                        initial={{ opacity: 0, y: 8, scale: 0.99 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{ duration: 0.26, delay: 0.2, ease: EASE_CALM }}
                        className="rounded-3xl border border-[var(--border-subtle)] bg-white/[0.025] p-4 sm:p-5 space-y-2.5 sm:space-y-3.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-400/12 text-amber-200">
                            <PlusCircle className="h-5.5 w-5.5" />
                          </div>
                          <span className="rounded-full bg-amber-400/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-200/90">
                            2 taps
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
                        initial={{ opacity: 0, y: 8, scale: 0.99 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{ duration: 0.26, delay: 0.26, ease: EASE_CALM }}
                        className="rounded-3xl border border-[var(--border-subtle)] bg-white/[0.025] p-4 sm:p-5 space-y-2.5 sm:space-y-3.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-400/12 text-emerald-300">
                            <MessageCircle className="h-5.5 w-5.5" />
                          </div>
                          <span className="rounded-full bg-emerald-400/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300/90">
                            45s
                          </span>
                        </div>
                        <div className="space-y-1">
                          <h3 className="font-serif-soft text-xl text-zinc-50">
                            Text Scenarios
                          </h3>
                          <p className="text-xs text-zinc-400 leading-relaxed">
                            Practice steady replies to real texts.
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
                      <SpokenLine delay={0.04} className="text-sm text-zinc-400">
                        Some days feel steady. Others arrive like a wave.
                      </SpokenLine>
                      <SpokenLine delay={0.1}>
                        <h2 className="font-serif-soft text-3xl text-zinc-50 leading-snug">
                          Take a Breath is always one tap away.
                        </h2>
                      </SpokenLine>
                    </div>

                    {/* Visual Story: Heavy -> Shifting -> Steadier (snappy reveals) */}
                    <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1 text-xs text-zinc-300">
                      <motion.span
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.25, delay: 0.16, ease: EASE_CALM }}
                        className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] px-3.5 py-1.5"
                      >
                        <PatternStatusGlyph stage="tender" className="h-5 w-5" showTooltip={false} />
                        Heavy
                      </motion.span>
                      <motion.span
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ duration: 0.2, delay: 0.14 }}
                        className="text-zinc-600"
                        aria-hidden
                      >
                        →
                      </motion.span>
                      <motion.span
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.25, delay: 0.18, ease: EASE_CALM }}
                        className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] px-3.5 py-1.5"
                      >
                        <PatternStatusGlyph stage="noticing" className="h-5 w-5" showTooltip={false} />
                        Shifting
                      </motion.span>
                      <motion.span
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ duration: 0.2, delay: 0.22 }}
                        className="text-zinc-600"
                        aria-hidden
                      >
                        →
                      </motion.span>
                      <motion.span
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.25, delay: 0.26, ease: EASE_CALM }}
                        className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] px-3.5 py-1.5"
                      >
                        <PatternStatusGlyph stage="softening" className="h-5 w-5" showTooltip={false} />
                        Steadier
                      </motion.span>
                    </div>

                    <SpokenLine delay={0.22} className="flex flex-col items-center gap-2">
                      <div className="inline-flex items-center gap-3 rounded-2xl border border-emerald-400/25 bg-emerald-500/[0.09] px-5 py-3 text-sm font-medium text-emerald-200">
                        <Wind className="h-5 w-5 text-emerald-300" />
                        <span>Take a Breath · 60s</span>
                        <span className="hidden sm:inline rounded-md bg-emerald-400/12 px-1.5 py-0.5 font-mono text-[10px] text-emerald-200/80">
                          Cmd+Shift+G
                        </span>
                      </div>
                      <span className="text-xs text-zinc-500">
                        <span className="sm:hidden">
                          Tap the Wind icon in the top bar anytime you need a quiet reset.
                        </span>
                        <span className="hidden sm:inline">
                          Always one click away in the sidebar whenever you need a reset.
                        </span>
                      </span>
                    </SpokenLine>
                  </motion.div>
                )}

                {/* STEP 3: SERENE SINGLE-CTA FINALE */}
                {step === 3 && (
                  <motion.div
                    key="narrative-3"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0, y: -8, filter: "blur(3px)" }}
                    transition={{ duration: 0.36, ease: EASE_CALM }}
                    className="flex flex-col items-center text-center space-y-7 py-2"
                  >
                    <motion.div
                      initial={{ opacity: 0, scale: 0.92 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.5, delay: 0.06, ease: EASE_CALM }}
                      className="relative flex h-24 w-24 items-center justify-center shrink-0"
                    >
                      <div
                        aria-hidden
                        style={{
                          background:
                            "radial-gradient(circle, rgba(153,167,141,0.32) 0%, rgba(153,167,141,0.10) 44%, rgba(153,167,141,0) 68%)",
                        }}
                        className="pointer-events-none absolute inset-0 rounded-full"
                      />
                      <div className="relative flex h-12 w-12 items-center justify-center rounded-full border border-emerald-400/30 bg-emerald-500/12 text-emerald-300">
                        <PlusCircle className="h-5 w-5" />
                      </div>
                    </motion.div>

                    <div className="space-y-2 max-w-sm">
                      <SpokenLine delay={0.05} className="text-sm text-zinc-400">
                        You&apos;re all set.
                      </SpokenLine>
                      <SpokenLine delay={0.12}>
                        <h2 className="font-serif-soft text-2xl sm:text-3xl text-zinc-50 leading-snug">
                          {firstName
                            ? `Where would you like to start, ${firstName}?`
                            : "Where would you like to start?"}
                        </h2>
                      </SpokenLine>
                      <SpokenLine delay={0.18} className="text-xs sm:text-sm text-zinc-500 leading-relaxed">
                        Try a quick 45-second text rehearsal or log a 2-tap mood pulse.
                      </SpokenLine>
                    </div>

                    <SpokenLine delay={0.22} className="w-full max-w-xs flex flex-col items-center gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => finishIntro("/practice?start=dry-text-shift")}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-6 py-3 text-sm font-medium transition cursor-pointer"
                      >
                        <MessageCircle className="h-4 w-4" />
                        Try a 45s Text Scenario
                        <ArrowRight className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => finishIntro("/check-in")}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-[var(--border-strong)] bg-white/[0.04] hover:bg-white/[0.08] text-zinc-100 px-6 py-2.5 text-xs font-medium transition cursor-pointer"
                      >
                        Start a Quick Check-in
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = !couplesOptIn;
                          sfx.tick(next ? 560 : 480);
                          setCouplesOptIn(next);
                          updateWorkspacePrefs({ showCouplesSpace: next });
                        }}
                        className={`text-[11px] rounded-full border px-3 py-1 transition cursor-pointer ${
                          couplesOptIn
                            ? "border-emerald-400/35 bg-emerald-500/12 text-emerald-200"
                            : "border-transparent text-zinc-500 hover:text-zinc-300"
                        }`}
                      >
                        {couplesOptIn
                          ? "LoveOurselves couples space enabled"
                          : "Using with a partner? Enable LoveOurselves"}
                      </button>
                      <button
                        type="button"
                        onClick={() => finishIntro()}
                        className="text-xs text-zinc-500 hover:text-zinc-200 transition cursor-pointer py-1"
                      >
                        Just look around
                      </button>
                    </SpokenLine>
                  </motion.div>
                )}
              </AnimatePresence>
              </div>
            </div>

            {/* Bottom Back / Next controls on steps 1 & 2 (available immediately, zero artificial wait) */}
            {step > 0 && step < TOTAL_STEPS - 1 && (
              <motion.div
                key={`nav-footer-${step}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.25, delay: 0.12, ease: EASE_CALM }}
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
