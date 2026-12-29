"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Clock,
  Delete,
  Fingerprint,
  Keyboard,
  ShieldCheck,
  Wind,
} from "lucide-react";

const QuietKeysGame = dynamic(
  () => import("./QuietKeysGame").then((m) => m.QuietKeysGame),
  { ssr: false }
);
import {
  cancelEmergencyUnlock,
  completeEmergencyUnlock,
  formatCountdown,
  getEmergencyUnlockRemainingMs,
  startEmergencyUnlock,
  verifyBiometricPasskey,
  verifyPrivacyCode,
  type PrivacyLockConfig,
} from "@/lib/privacyLock";
import { EASE_PEACE, SPRING_GENTLE } from "@/lib/motion";
import { sfx } from "@/lib/sfx";

const KEYPAD = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"];
// Soft pentatonic pitches as each digit enters (C5 -> D5 -> E5 -> G5 -> A5 -> C6)
const DIGIT_PITCHES = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

/**
 * Custom animated sanctuary lock glyph:
 * - On lock: shackle glides down & latches shut with a soft spring
 * - On unlock: shackle lifts & swings open while concentric light ripples bloom outward
 */
function SanctuaryLockGlyph({
  phase,
  errorFlash,
  reducedMotion,
  secretTapCount = 0,
  onSecretTap,
}: {
  phase: "locked" | "unlocking";
  errorFlash: boolean;
  reducedMotion: boolean;
  secretTapCount?: number;
  onSecretTap?: () => void;
}) {
  const isUnlocking = phase === "unlocking";

  return (
    <button
      type="button"
      onClick={onSecretTap}
      aria-label="Sanctuary lock"
      className="relative mx-auto flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-full focus:outline-none cursor-pointer group shrink-0"
    >
      {/* Ambient breathing glow behind the emblem */}
      <motion.div
        aria-hidden
        animate={
          reducedMotion
            ? { opacity: isUnlocking ? 0.9 : 0.45 }
            : isUnlocking
              ? { scale: 2.35, opacity: [0.5, 0.85, 0] }
              : { scale: [0.95, 1.06, 0.95], opacity: [0.35, 0.6, 0.35] }
        }
        transition={
          isUnlocking
            ? { duration: 0.62, ease: EASE_PEACE }
            : { duration: 5.2, repeat: Infinity, ease: "easeInOut" }
        }
        style={{
          background: errorFlash
            ? "radial-gradient(circle, rgba(207,139,133,0.34) 0%, rgba(207,139,133,0) 68%)"
            : "radial-gradient(circle, var(--theme-accent-soft) 0%, transparent 68%)",
        }}
        className="pointer-events-none absolute -inset-3 rounded-full"
      />

      {/* Expanding ripple rings on unlock */}
      <AnimatePresence>
        {isUnlocking && !reducedMotion && (
          <>
            <motion.span
              aria-hidden
              initial={{ scale: 0.85, opacity: 0.85 }}
              animate={{ scale: 3.1, opacity: 0 }}
              transition={{ duration: 0.62, ease: EASE_PEACE }}
              className="pointer-events-none absolute inset-1 rounded-full border border-[var(--theme-accent)]"
            />
            <motion.span
              aria-hidden
              initial={{ scale: 0.85, opacity: 0.55 }}
              animate={{ scale: 4.1, opacity: 0 }}
              transition={{ duration: 0.72, delay: 0.08, ease: EASE_PEACE }}
              className="pointer-events-none absolute inset-1 rounded-full border border-[var(--theme-accent)]/60"
            />
          </>
        )}
      </AnimatePresence>

      {/* Outer subtle orbit ring */}
      <motion.span
        aria-hidden
        animate={{
          scale: isUnlocking ? 1.18 : 1,
          opacity: isUnlocking ? 0 : 0.6,
          borderColor: errorFlash
            ? "rgba(207,139,133,0.45)"
            : "var(--border-strong)",
        }}
        transition={{ duration: 0.45, ease: EASE_PEACE }}
        className="pointer-events-none absolute inset-0 rounded-full border border-dashed"
      />

      {/* Tactile circular vessel */}
      <motion.div
        animate={{
          scale: isUnlocking
            ? [1, 1.08, 1]
            : secretTapCount > 0 && !reducedMotion
              ? [1, 0.93, 1.04, 1]
              : 1,
          borderColor: isUnlocking
            ? "var(--theme-accent)"
            : errorFlash
              ? "rgba(207,139,133,0.55)"
              : secretTapCount > 0
                ? "var(--theme-accent)"
                : "var(--border-strong)",
        }}
        transition={{ duration: secretTapCount > 0 ? 0.22 : 0.42, ease: EASE_PEACE }}
        className="relative flex h-14 w-14 items-center justify-center rounded-full border bg-[var(--bg-card-solid)] shadow-lg"
      >
        <svg
          viewBox="0 0 28 28"
          fill="none"
          className="h-6 w-6 overflow-visible"
          aria-hidden
        >
          {/* Animated shackle - drops down on lock, lifts & swings open on unlock */}
          <motion.path
            d="M9.5 12.5V9.2C9.5 6.72 11.52 4.7 14 4.7C16.48 4.7 18.5 6.72 18.5 9.2V12.5"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            style={{ originX: "18.5px", originY: "12.5px" }}
            initial={reducedMotion ? false : { y: -3.2, rotate: 16 }}
            animate={
              isUnlocking
                ? {
                    y: reducedMotion ? -2 : -3.4,
                    rotate: reducedMotion ? 0 : 28,
                    stroke: "var(--theme-accent)",
                  }
                : {
                    y: 0,
                    rotate: 0,
                    stroke: errorFlash ? "#cf8b85" : "var(--text-primary)",
                  }
            }
            transition={{
              type: "spring",
              stiffness: isUnlocking ? 260 : 320,
              damping: isUnlocking ? 18 : 22,
            }}
          />

          {/* Lock body */}
          <motion.rect
            x="6.75"
            y="12.25"
            width="14.5"
            height="10.75"
            rx="3.2"
            strokeWidth="1.7"
            fill="var(--bg-card-solid)"
            animate={{
              stroke: isUnlocking
                ? "var(--theme-accent)"
                : errorFlash
                  ? "#cf8b85"
                  : "var(--text-primary)",
            }}
            transition={{ duration: 0.28 }}
          />

          {/* Center keyhole dot - blooms warm on unlock */}
          <motion.circle
            cx="14"
            cy="17.6"
            r="1.45"
            animate={{
              scale: isUnlocking ? 1.35 : 1,
              fill: isUnlocking
                ? "var(--theme-accent)"
                : errorFlash
                  ? "#cf8b85"
                  : "var(--theme-accent)",
            }}
            transition={{ duration: 0.3 }}
          />
        </svg>
      </motion.div>
    </button>
  );
}

export function PrivacyLockScreen({
  config,
  open,
  onUnlocked,
  onOpenPause,
}: {
  config: PrivacyLockConfig | null;
  open: boolean;
  onUnlocked: () => void;
  onOpenPause: () => void;
}) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [mounted, setMounted] = useState(false);
  const [digits, setDigits] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const [checking, setChecking] = useState(false);
  const [biometricBusy, setBiometricBusy] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [lastTappedKey, setLastTappedKey] = useState<string | null>(null);
  const [showEmergencyHelp, setShowEmergencyHelp] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [quietKeysOpen, setQuietKeysOpen] = useState(false);
  const [quietKeysLaunchChar, setQuietKeysLaunchChar] = useState<string | null>(null);
  const [lockTapCount, setLockTapCount] = useState(0);

  const unlockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tapFlashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lockTapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wasOpenRef = useRef(false);

  const codeLength = config?.codeLength ?? 4;

  useEffect(() => {
    setMounted(true);
    return () => {
      if (unlockTimerRef.current) clearTimeout(unlockTimerRef.current);
      if (tapFlashTimerRef.current) clearTimeout(tapFlashTimerRef.current);
      if (lockTapTimerRef.current) clearTimeout(lockTapTimerRef.current);
    };
  }, []);

  // Tick every second when cooldown or 24-hour emergency countdown is running
  useEffect(() => {
    if (!open) return;
    const needsTick = Boolean(config?.cooldownUntil || config?.emergencyUnlockAt);
    if (!needsTick) return;
    const id = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, [open, config?.cooldownUntil, config?.emergencyUnlockAt]);

  // Reset transient UI and play subtle closing latch when transitioning from unlocked -> locked
  useEffect(() => {
    if (open) {
      setDigits("");
      setError(null);
      setUnlocking(false);
      setShowEmergencyHelp(false);
      setQuietKeysOpen(false);
      setQuietKeysLaunchChar(null);
      setLockTapCount(0);
      if (!wasOpenRef.current && mounted) {
        sfx.lockLatch();
      }
    }
    wasOpenRef.current = open;
  }, [open, mounted]);

  const triggerUnlockRitual = useCallback(() => {
    if (unlocking) return;
    setUnlocking(true);
    setError(null);
    sfx.unlockBloom();
    const delayMs = prefersReducedMotion ? 160 : 480;
    if (unlockTimerRef.current) clearTimeout(unlockTimerRef.current);
    unlockTimerRef.current = setTimeout(() => {
      unlockTimerRef.current = null;
      setDigits("");
      onUnlocked();
    }, delayMs);
  }, [unlocking, prefersReducedMotion, onUnlocked]);

  const cooldownRemainingSec = config?.cooldownUntil
    ? Math.max(0, Math.ceil((new Date(config.cooldownUntil).getTime() - nowTick) / 1000))
    : 0;

  const emergencyRemainingMs = getEmergencyUnlockRemainingMs(config);
  const emergencyReady = emergencyRemainingMs !== null && emergencyRemainingMs <= 0;

  const submitDigits = useCallback(
    async (candidate: string) => {
      if (checking || unlocking || cooldownRemainingSec > 0) return;
      setChecking(true);
      try {
        const res = await verifyPrivacyCode(candidate);
        if (res.ok) {
          triggerUnlockRitual();
        } else {
          sfx.pulse(1);
          setShake(true);
          setTimeout(() => setShake(false), 420);
          setDigits("");
          if (res.cooldownSeconds) {
            setError(`Take a brief ${res.cooldownSeconds}s breather before trying again.`);
          } else {
            setError("That code didn't match - try again.");
          }
        }
      } finally {
        setChecking(false);
      }
    },
    [checking, unlocking, cooldownRemainingSec, triggerUnlockRitual]
  );

  const pushDigit = useCallback(
    (d: string) => {
      if (checking || unlocking || cooldownRemainingSec > 0) return;
      setError(null);
      setLastTappedKey(d);
      if (tapFlashTimerRef.current) clearTimeout(tapFlashTimerRef.current);
      tapFlashTimerRef.current = setTimeout(() => setLastTappedKey(null), 220);

      setDigits((prev) => {
        if (prev.length >= codeLength) return prev;
        const next = prev + d;
        const pitch =
          DIGIT_PITCHES[Math.min(next.length - 1, DIGIT_PITCHES.length - 1)];
        sfx.tick(pitch);
        if (next.length === codeLength) {
          setTimeout(() => void submitDigits(next), 100);
        }
        return next;
      });
    },
    [checking, unlocking, cooldownRemainingSec, codeLength, submitDigits]
  );

  const popDigit = useCallback(() => {
    if (checking || unlocking) return;
    setError(null);
    setDigits((prev) => prev.slice(0, -1));
    sfx.tick(390);
  }, [checking, unlocking]);

  const handleLockGlyphTap = useCallback(() => {
    if (unlocking || quietKeysOpen) return;
    if (lockTapTimerRef.current) clearTimeout(lockTapTimerRef.current);
    setLockTapCount((prev) => {
      const next = prev + 1;
      sfx.keyThock({ streakIndex: next - 1, onBeat: next === 3 });
      if (next >= 3) {
        setQuietKeysLaunchChar(null);
        setQuietKeysOpen(true);
        return 0;
      }
      lockTapTimerRef.current = setTimeout(() => setLockTapCount(0), 1600);
      return next;
    });
  }, [unlocking, quietKeysOpen]);

  // Support effortless physical keyboard entry (0-9 + Backspace, and a-z opens Quiet Keys easter egg)
  useEffect(() => {
    if (!open || !config || unlocking || quietKeysOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        pushDigit(e.key);
      } else if (e.key === "Backspace") {
        e.preventDefault();
        popDigit();
      } else if (/^[a-zA-Z]$/.test(e.key) && digits.length === 0) {
        e.preventDefault();
        setQuietKeysLaunchChar(e.key.toLowerCase());
        setQuietKeysOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, config, unlocking, quietKeysOpen, digits.length, pushDigit, popDigit]);

  const isAppleDevice =
    mounted &&
    typeof navigator !== "undefined" &&
    /Mac|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const biometricLabel = isAppleDevice
    ? "Touch ID / Face ID"
    : "Device Biometrics";

  const handleBiometricUnlock = async () => {
    if (biometricBusy || unlocking) return;
    setBiometricBusy(true);
    setError(null);
    try {
      const ok = await verifyBiometricPasskey();
      if (ok) {
        triggerUnlockRitual();
      } else {
        setError("Biometric check didn't finish - enter your code instead.");
      }
    } catch {
      setError(`${biometricLabel} was cancelled - enter your code instead.`);
    } finally {
      setBiometricBusy(false);
    }
  };

  if (!mounted || !config) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Unlock LoveMyself"
          initial={
            prefersReducedMotion
              ? { opacity: 0 }
              : { opacity: 0, scale: 1.03 }
          }
          animate={{ opacity: 1, scale: 1 }}
          exit={
            prefersReducedMotion
              ? { opacity: 0, transition: { duration: 0.2 } }
              : {
                  opacity: 0,
                  scale: 1.045,
                  transition: { duration: 0.44, ease: EASE_PEACE },
                }
          }
          transition={{ duration: 0.46, ease: EASE_PEACE }}
          className="fixed inset-0 z-[130] flex flex-col items-center justify-start bg-[var(--bg-obsidian)]/96 backdrop-blur-xl px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(2rem,calc(env(safe-area-inset-bottom)+1rem))] overflow-y-auto no-scrollbar overscroll-contain"
        >
          {/* Subtle top sanctuary wash that softens away on unlock */}
          <motion.div
            aria-hidden
            animate={{ opacity: unlocking ? 0 : 1 }}
            transition={{ duration: 0.4 }}
            style={{
              background:
                "radial-gradient(ellipse 68% 45% at 50% 8%, var(--theme-accent-soft) 0%, transparent 72%)",
            }}
            className="pointer-events-none fixed inset-0"
          />

          <motion.div
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 16, scale: 0.975 }
            }
            animate={{
              opacity: 1,
              y: unlocking && !prefersReducedMotion ? -6 : 0,
              scale: 1,
              x: shake ? [0, -9, 9, -6, 6, -2, 0] : 0,
            }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: -14, scale: 0.98 }
            }
            transition={{ duration: shake ? 0.38 : 0.44, ease: EASE_PEACE }}
            className="relative z-10 w-full max-w-sm flex flex-col items-center text-center space-y-3.5 sm:space-y-6 my-auto"
          >
            {/* Animated Sanctuary Emblem & Calm Title */}
            <div className="space-y-2 sm:space-y-3.5">
              <SanctuaryLockGlyph
                phase={unlocking ? "unlocking" : "locked"}
                errorFlash={shake}
                reducedMotion={prefersReducedMotion}
                secretTapCount={lockTapCount}
                onSecretTap={handleLockGlyphTap}
              />

              <div className="space-y-1 min-h-[42px] sm:min-h-[54px]">
                <AnimatePresence mode="wait" initial={false}>
                  {unlocking ? (
                    <motion.div
                      key="welcome-back"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.28, ease: EASE_PEACE }}
                      className="space-y-1"
                    >
                      <h1 className="font-serif-soft text-2xl text-zinc-50">
                        Welcome back.
                      </h1>
                      <p className="text-xs text-zinc-400">
                        Opening your quiet space...
                      </p>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="locked-title"
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.24, ease: EASE_PEACE }}
                      className="space-y-1"
                    >
                      <h1 className="font-serif-soft text-[22px] sm:text-2xl text-zinc-50 leading-tight">
                        Your quiet space is locked
                      </h1>
                      <p className="text-xs text-zinc-400">
                        Enter your {codeLength}-digit privacy code
                        {config.biometricEnabled ? ` or use ${biometricLabel}.` : "."}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* Passcode Dots - ripple wave on entry, draw gently together on unlock */}
            <motion.div
              animate={{
                gap: unlocking && !prefersReducedMotion ? "0.45rem" : "1rem",
                opacity: unlocking ? 0.45 : 1,
              }}
              transition={{ duration: 0.34, ease: EASE_PEACE }}
              className="flex items-center justify-center py-1"
              aria-label={`${digits.length} of ${codeLength} digits entered`}
            >
              {Array.from({ length: codeLength }).map((_, idx) => {
                const filled = unlocking || idx < digits.length;
                return (
                  <motion.span
                    key={idx}
                    animate={{
                      scale: unlocking
                        ? [1, 1.35, 1]
                        : filled
                          ? [1, 1.28, 1.1]
                          : 1,
                    }}
                    transition={
                      unlocking
                        ? { duration: 0.36, delay: idx * 0.045, ease: EASE_PEACE }
                        : SPRING_GENTLE
                    }
                    className={`h-3.5 w-3.5 rounded-full border transition-colors duration-200 ${
                      filled
                        ? "border-[var(--theme-accent)] bg-[var(--theme-accent)] shadow-[0_0_10px_var(--theme-accent-soft)]"
                        : "border-[var(--border-strong)] bg-white/[0.04]"
                    }`}
                  />
                );
              })}
            </motion.div>

            {/* Keypad & Secondary Controls softly dissolve as the sanctuary opens */}
            <motion.div
              animate={{
                opacity: unlocking ? 0 : 1,
                y: unlocking && !prefersReducedMotion ? 10 : 0,
              }}
              transition={{ duration: 0.28, ease: EASE_PEACE }}
              className={`w-full flex flex-col items-center space-y-3 sm:space-y-5 ${
                unlocking ? "pointer-events-none" : ""
              }`}
            >
              {/* Cooldown or Error Feedback */}
              <div className="min-h-[18px] text-xs">
                {cooldownRemainingSec > 0 ? (
                  <span className="text-amber-300">
                    Wait {cooldownRemainingSec}s before trying another code.
                  </span>
                ) : error ? (
                  <span className="text-rose-300">{error}</span>
                ) : (
                  <span className="text-zinc-500">
                    <span className="hidden sm:inline">Type on your keyboard or tap below</span>
                    <span className="sm:hidden">Tap your code below</span>
                  </span>
                )}
              </div>

              {/* Soft Tactile Numpad with ink-bloom ripple */}
              <div className="grid grid-cols-3 gap-2.5 sm:gap-3 w-full max-w-[240px] sm:max-w-[248px]">
                {KEYPAD.map((key, idx) => {
                  if (key === "") {
                    return config.biometricEnabled ? (
                      <button
                        key={`bio-${idx}`}
                        type="button"
                        disabled={biometricBusy || unlocking}
                        onClick={() => void handleBiometricUnlock()}
                        title={`Unlock with ${biometricLabel}`}
                        aria-label={`Unlock with ${biometricLabel}`}
                        className="flex h-12 sm:h-14 w-full items-center justify-center rounded-2xl border border-emerald-400/25 bg-emerald-500/[0.08] text-emerald-200 hover:bg-emerald-500/[0.16] active:scale-95 transition cursor-pointer disabled:opacity-50"
                      >
                        <Fingerprint className="h-5 w-5" />
                      </button>
                    ) : (
                      <div key={`empty-${idx}`} aria-hidden />
                    );
                  }
                  if (key === "del") {
                    return (
                      <button
                        key="del"
                        type="button"
                        disabled={unlocking}
                        onClick={popDigit}
                        aria-label="Delete last digit"
                        className="flex h-12 sm:h-14 w-full items-center justify-center rounded-2xl text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05] active:scale-95 transition cursor-pointer"
                      >
                        <Delete className="h-5 w-5" />
                      </button>
                    );
                  }
                  const justTapped = lastTappedKey === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={cooldownRemainingSec > 0 || checking || unlocking}
                      onClick={() => pushDigit(key)}
                      className={`relative overflow-hidden flex h-12 sm:h-14 w-full items-center justify-center rounded-2xl border text-lg font-medium text-zinc-100 active:scale-95 transition cursor-pointer disabled:opacity-35 ${
                        justTapped
                          ? "border-[var(--theme-accent)]/55 bg-[var(--theme-accent-soft)]"
                          : "border-[var(--border-subtle)] bg-white/[0.03] hover:bg-white/[0.08]"
                      }`}
                    >
                      <span className="relative z-10">{key}</span>
                    </button>
                  );
                })}
              </div>

              {/* Dedicated Biometric Pill (desktop/tablet only; mobile uses bottom-left keypad fingerprint key) */}
              {config.biometricEnabled && (
                <button
                  type="button"
                  disabled={biometricBusy || unlocking}
                  onClick={() => void handleBiometricUnlock()}
                  className="hidden sm:inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/[0.1] hover:bg-emerald-500/[0.18] px-4 py-2 text-xs font-medium text-emerald-200 transition cursor-pointer disabled:opacity-50"
                >
                  <Fingerprint className="h-4 w-4" />
                  {biometricBusy ? "Checking..." : `Unlock with ${biometricLabel}`}
                </button>
              )}

              {/* Emergency 24-Hour Unlock Status OR Trigger */}
              {emergencyRemainingMs !== null ? (
                <div className="w-full rounded-2xl border border-amber-400/25 bg-amber-500/[0.08] p-4 text-left space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs font-medium text-amber-100">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-amber-300" />
                      {emergencyReady ? "24-hour unlock ready" : "Emergency unlock active"}
                    </span>
                    {!emergencyReady && (
                      <span className="font-mono text-[11px] text-amber-200">
                        {formatCountdown(emergencyRemainingMs)}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-amber-200/80 leading-relaxed">
                    {emergencyReady
                      ? "Your 24-hour safety wait is complete. You can clear the privacy lock now without losing any entries."
                      : "For your privacy, emergency unlock finishes after 24 hours. Remembered your code? Enter it above or cancel below."}
                  </p>
                  <div className="flex items-center gap-2 pt-0.5">
                    {emergencyReady ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (completeEmergencyUnlock()) {
                            triggerUnlockRitual();
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-1.5 text-xs font-medium transition cursor-pointer"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Unlock &amp; reset code
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          cancelEmergencyUnlock();
                          sfx.tick(460);
                        }}
                        className="rounded-full border border-amber-300/30 px-3 py-1 text-[11px] text-amber-100 hover:bg-amber-400/10 transition cursor-pointer"
                      >
                        Cancel emergency unlock
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-3 pt-1 w-full">
                  {!showEmergencyHelp ? (
                    <button
                      type="button"
                      onClick={() => {
                        setShowEmergencyHelp(true);
                        sfx.tick(460);
                      }}
                      className="text-xs text-zinc-500 hover:text-zinc-300 transition cursor-pointer"
                    >
                      Forgot code?
                    </button>
                  ) : (
                    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-left space-y-2.5">
                      <div className="text-xs font-medium text-zinc-100">
                        Emergency 24-hour unlock
                      </div>
                      <p className="text-[11px] text-zinc-400 leading-relaxed">
                        Starts a 24-hour safety countdown so nobody borrowing your device can bypass
                        your lock, while guaranteeing you can never lock yourself out of your data.
                      </p>
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setShowEmergencyHelp(false)}
                          className="text-xs text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
                        >
                          Never mind
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            startEmergencyUnlock();
                            setShowEmergencyHelp(false);
                            sfx.tick(520);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/12 hover:bg-amber-500/20 px-3.5 py-1.5 text-xs font-medium text-amber-200 transition cursor-pointer"
                        >
                          <Clock className="h-3.5 w-3.5" />
                          Start 24-hour unlock
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Safety Escape Hatch: Breathing reset ALWAYS stays 1 tap away even while locked */}
              <div className="pt-2.5 border-t border-[var(--border-subtle)] w-full flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    sfx.tick(480);
                    onOpenPause();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs text-emerald-300/90 hover:text-emerald-200 hover:bg-emerald-500/[0.08] transition cursor-pointer"
                >
                  <Wind className="h-3.5 w-3.5" />
                  Need a quick 60s breath?
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sfx.keyThock({ streakIndex: 2, onBeat: true });
                    setQuietKeysLaunchChar(null);
                    setQuietKeysOpen(true);
                  }}
                  title="Quiet Keys"
                  aria-label="Open Quiet Keys typing minigame"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full text-zinc-500/75 hover:text-zinc-200 hover:bg-white/[0.06] transition cursor-pointer"
                >
                  <Keyboard className="h-3.5 w-3.5" />
                </button>
              </div>
            </motion.div>
          </motion.div>
        </motion.div>
      )}
      {quietKeysOpen && (
        <QuietKeysGame
          open={quietKeysOpen}
          context="lock"
          initialChar={quietKeysLaunchChar}
          onClose={() => {
            setQuietKeysOpen(false);
            setQuietKeysLaunchChar(null);
          }}
        />
      )}
    </AnimatePresence>,
    document.body
  );
}
