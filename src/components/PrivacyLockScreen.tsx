"use client";

import React, { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  Clock,
  Delete,
  Fingerprint,
  Lock,
  ShieldCheck,
  Wind,
} from "lucide-react";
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
import { EASE_PEACE, SPRING_GENTLE, TRANSITION_BACKDROP } from "@/lib/motion";
import { sfx } from "@/lib/sfx";

const KEYPAD = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"];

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
  const [mounted, setMounted] = useState(false);
  const [digits, setDigits] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const [checking, setChecking] = useState(false);
  const [biometricBusy, setBiometricBusy] = useState(false);
  const [showEmergencyHelp, setShowEmergencyHelp] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());

  const codeLength = config?.codeLength ?? 4;

  useEffect(() => {
    setMounted(true);
  }, []);

  // Tick every second when cooldown or 24-hour emergency countdown is running
  useEffect(() => {
    if (!open) return;
    const needsTick = Boolean(config?.cooldownUntil || config?.emergencyUnlockAt);
    if (!needsTick) return;
    const id = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, [open, config?.cooldownUntil, config?.emergencyUnlockAt]);

  // Reset transient UI whenever lock opens
  useEffect(() => {
    if (open) {
      setDigits("");
      setError(null);
      setShowEmergencyHelp(false);
    }
  }, [open]);

  const cooldownRemainingSec = config?.cooldownUntil
    ? Math.max(0, Math.ceil((new Date(config.cooldownUntil).getTime() - nowTick) / 1000))
    : 0;

  const emergencyRemainingMs = getEmergencyUnlockRemainingMs(config);
  const emergencyReady = emergencyRemainingMs !== null && emergencyRemainingMs <= 0;

  const submitDigits = useCallback(
    async (candidate: string) => {
      if (checking || cooldownRemainingSec > 0) return;
      setChecking(true);
      try {
        const res = await verifyPrivacyCode(candidate);
        if (res.ok) {
          sfx.chime();
          setDigits("");
          setError(null);
          onUnlocked();
        } else {
          sfx.tick(280);
          setShake(true);
          setTimeout(() => setShake(false), 380);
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
    [checking, cooldownRemainingSec, onUnlocked]
  );

  const pushDigit = useCallback(
    (d: string) => {
      if (checking || cooldownRemainingSec > 0) return;
      setError(null);
      setDigits((prev) => {
        if (prev.length >= codeLength) return prev;
        const next = prev + d;
        sfx.tick(480 + next.length * 36);
        if (next.length === codeLength) {
          setTimeout(() => void submitDigits(next), 90);
        }
        return next;
      });
    },
    [checking, cooldownRemainingSec, codeLength, submitDigits]
  );

  const popDigit = useCallback(() => {
    if (checking) return;
    setError(null);
    setDigits((prev) => prev.slice(0, -1));
    sfx.tick(390);
  }, [checking]);

  // Support effortless physical keyboard entry (0-9 + Backspace)
  useEffect(() => {
    if (!open || !config) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        pushDigit(e.key);
      } else if (e.key === "Backspace") {
        e.preventDefault();
        popDigit();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, config, pushDigit, popDigit]);

  const handleBiometricUnlock = async () => {
    if (biometricBusy) return;
    setBiometricBusy(true);
    setError(null);
    try {
      const ok = await verifyBiometricPasskey();
      if (ok) {
        sfx.chime();
        onUnlocked();
      } else {
        setError("Biometric check didn't finish - enter your code instead.");
      }
    } catch {
      setError("Touch ID / Face ID was cancelled - enter your code instead.");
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
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={TRANSITION_BACKDROP}
          className="fixed inset-0 z-[130] flex flex-col items-center justify-start bg-[var(--bg-obsidian)]/96 backdrop-blur-2xl px-5 py-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] overflow-y-auto overscroll-contain"
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{
              opacity: 1,
              y: 0,
              scale: 1,
              x: shake ? [0, -8, 8, -5, 5, 0] : 0,
            }}
            transition={{ duration: shake ? 0.34 : 0.4, ease: EASE_PEACE }}
            className="w-full max-w-sm flex flex-col items-center text-center space-y-6 my-auto"
          >
            {/* Calm Emblem & Title */}
            <div className="space-y-3">
              <div className="relative mx-auto flex h-16 w-16 items-center justify-center">
                <div
                  aria-hidden
                  style={{
                    background:
                      "radial-gradient(circle, rgba(153,167,141,0.30) 0%, rgba(153,167,141,0.10) 46%, rgba(153,167,141,0) 72%)",
                  }}
                  className="pointer-events-none absolute -inset-5 rounded-full"
                />
                <div className="relative flex h-13 w-13 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)]">
                  <Lock className="h-5 w-5 text-zinc-200" />
                </div>
              </div>
              <div className="space-y-1">
                <h1 className="font-serif-soft text-2xl text-zinc-50">
                  Your quiet space is locked
                </h1>
                <p className="text-xs text-zinc-400">
                  Enter your {codeLength}-digit privacy code
                  {config.biometricEnabled ? " or use Touch ID / Face ID." : "."}
                </p>
              </div>
            </div>

            {/* Passcode Dots */}
            <div
              className="flex items-center justify-center gap-4 py-1"
              aria-label={`${digits.length} of ${codeLength} digits entered`}
            >
              {Array.from({ length: codeLength }).map((_, idx) => {
                const filled = idx < digits.length;
                return (
                  <motion.span
                    key={idx}
                    animate={{ scale: filled ? 1.15 : 1 }}
                    transition={SPRING_GENTLE}
                    className={`h-3.5 w-3.5 rounded-full border transition-colors ${
                      filled
                        ? "border-emerald-300 bg-emerald-300"
                        : "border-[var(--border-strong)] bg-white/[0.04]"
                    }`}
                  />
                );
              })}
            </div>

            {/* Cooldown or Error Feedback */}
            <div className="min-h-[20px] text-xs">
              {cooldownRemainingSec > 0 ? (
                <span className="text-amber-300">
                  Wait {cooldownRemainingSec}s before trying another code.
                </span>
              ) : error ? (
                <span className="text-rose-300">{error}</span>
              ) : (
                <span className="text-zinc-500">Type on your keyboard or tap below</span>
              )}
            </div>

            {/* Soft Tactile Numpad */}
            <div className="grid grid-cols-3 gap-3 w-full max-w-[244px]">
              {KEYPAD.map((key, idx) => {
                if (key === "") {
                  return config.biometricEnabled ? (
                    <button
                      key={`bio-${idx}`}
                      type="button"
                      disabled={biometricBusy}
                      onClick={() => void handleBiometricUnlock()}
                      title="Unlock with Touch ID / Face ID"
                      aria-label="Unlock with Touch ID or Face ID"
                      className="flex h-14 w-full items-center justify-center rounded-2xl border border-emerald-400/25 bg-emerald-500/[0.08] text-emerald-200 hover:bg-emerald-500/[0.16] transition cursor-pointer disabled:opacity-50"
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
                      onClick={popDigit}
                      aria-label="Delete last digit"
                      className="flex h-14 w-full items-center justify-center rounded-2xl text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05] transition cursor-pointer"
                    >
                      <Delete className="h-5 w-5" />
                    </button>
                  );
                }
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={cooldownRemainingSec > 0 || checking}
                    onClick={() => pushDigit(key)}
                    className="flex h-14 w-full items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-white/[0.03] hover:bg-white/[0.08] active:scale-95 text-lg font-medium text-zinc-100 transition cursor-pointer disabled:opacity-35"
                  >
                    {key}
                  </button>
                );
              })}
            </div>

            {/* Dedicated Biometric Pill (for instant discoverability) */}
            {config.biometricEnabled && (
              <button
                type="button"
                disabled={biometricBusy}
                onClick={() => void handleBiometricUnlock()}
                className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/[0.1] hover:bg-emerald-500/[0.18] px-4 py-2 text-xs font-medium text-emerald-200 transition cursor-pointer disabled:opacity-50"
              >
                <Fingerprint className="h-4 w-4" />
                {biometricBusy ? "Checking..." : "Unlock with Touch ID / Face ID"}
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
                          sfx.chime();
                          onUnlocked();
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
            <div className="pt-2 border-t border-[var(--border-subtle)] w-full flex justify-center">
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
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
