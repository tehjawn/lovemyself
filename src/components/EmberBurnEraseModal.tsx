"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, Flame, RotateCcw, ShieldCheck } from "lucide-react";
import { EASE_PEACE, TRANSITION_BACKDROP } from "@/lib/motion";
import { sfx } from "@/lib/sfx";

const BURN_DURATION_MS = 5500;

interface EmberSpec {
  id: number;
  leftPct: number;
  size: number;
  driftX: number;
  riseY: number;
  dur: number;
  delay: number;
  tone: string;
}

const EMBERS: EmberSpec[] = [
  { id: 0, leftPct: 8, size: 3.5, driftX: -12, riseY: -62, dur: 1.9, delay: 0.0, tone: "#f59e0b" },
  { id: 1, leftPct: 16, size: 2.5, driftX: 10, riseY: -74, dur: 2.2, delay: 0.35, tone: "#fb923c" },
  { id: 2, leftPct: 24, size: 4, driftX: -8, riseY: -56, dur: 1.7, delay: 0.7, tone: "#fbbf24" },
  { id: 3, leftPct: 33, size: 2.8, driftX: 14, riseY: -82, dur: 2.4, delay: 0.15, tone: "#fb7185" },
  { id: 4, leftPct: 41, size: 3.2, driftX: -14, riseY: -66, dur: 2.0, delay: 0.55, tone: "#f59e0b" },
  { id: 5, leftPct: 49, size: 4.2, driftX: 6, riseY: -78, dur: 1.85, delay: 0.25, tone: "#fcd34d" },
  { id: 6, leftPct: 57, size: 2.6, driftX: -9, riseY: -60, dur: 2.15, delay: 0.85, tone: "#fb923c" },
  { id: 7, leftPct: 65, size: 3.6, driftX: 12, riseY: -72, dur: 1.95, delay: 0.4, tone: "#f59e0b" },
  { id: 8, leftPct: 73, size: 2.4, driftX: -11, riseY: -64, dur: 2.3, delay: 0.1, tone: "#fb7185" },
  { id: 9, leftPct: 81, size: 3.8, driftX: 9, riseY: -70, dur: 1.8, delay: 0.65, tone: "#fbbf24" },
  { id: 10, leftPct: 89, size: 2.8, driftX: -7, riseY: -58, dur: 2.1, delay: 0.3, tone: "#fb923c" },
  { id: 11, leftPct: 29, size: 2.2, driftX: 8, riseY: -88, dur: 2.5, delay: 1.1, tone: "#fde68a" },
  { id: 12, leftPct: 61, size: 2.5, driftX: -13, riseY: -86, dur: 2.45, delay: 0.95, tone: "#fde68a" },
  { id: 13, leftPct: 46, size: 3.0, driftX: 11, riseY: -68, dur: 2.05, delay: 1.25, tone: "#f59e0b" },
];

export interface EmberBurnEraseModalProps {
  open: boolean;
  onCancel: () => void;
  onCommitErase: () => Promise<boolean>;
  onCompleteClose: () => void;
}

export function EmberBurnEraseModal({
  open,
  onCancel,
  onCommitErase,
  onCompleteClose,
}: EmberBurnEraseModalProps) {
  const prefersReducedMotion = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  const [phase, setPhase] = useState<"burning" | "erasing" | "done">("burning");
  const [progress, setProgress] = useState(0); // 0..1

  const rafRef = useRef<number | null>(null);
  const stopAudioRef = useRef<(() => void) | null>(null);
  const committedRef = useRef(false);
  const cancelledRef = useRef(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Lock page scroll while open
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  // Run the calm 5.5-second burn progress loop
  useEffect(() => {
    if (!open) {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      stopAudioRef.current?.();
      stopAudioRef.current = null;
      return;
    }

    committedRef.current = false;
    cancelledRef.current = false;
    setPhase("burning");
    setProgress(0);

    stopAudioRef.current = sfx.startEmberBurn(BURN_DURATION_MS / 1000);
    const startMs = performance.now();

    const tick = (now: number) => {
      if (cancelledRef.current) return;
      const elapsed = now - startMs;
      const pct = Math.min(1, elapsed / BURN_DURATION_MS);
      setProgress(pct);

      if (pct < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else if (!committedRef.current) {
        committedRef.current = true;
        setPhase("erasing");
        void onCommitErase().then((ok) => {
          if (cancelledRef.current) return;
          if (ok) {
            setPhase("done");
          } else {
            onCancel();
          }
        });
      }
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      stopAudioRef.current?.();
      stopAudioRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handleUndo = () => {
    if (phase !== "burning" || committedRef.current) return;
    cancelledRef.current = true;
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    stopAudioRef.current?.();
    stopAudioRef.current = null;
    sfx.chime();
    onCancel();
  };

  // Allow Escape to extinguish immediately during the burning countdown
  useEffect(() => {
    if (!open || phase !== "burning") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, phase]);

  if (!mounted) return null;

  const secondsLeft = Math.max(
    1,
    Math.ceil(((1 - progress) * BURN_DURATION_MS) / 1000)
  );
  const burnPct = Math.min(100, progress * 100);

  return createPortal(
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Erasing local device data"
          className="fixed inset-0 z-[125] flex items-center justify-center p-4 sm:p-6"
        >
          {/* Quiet dark hearth backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={TRANSITION_BACKDROP}
            className="fixed inset-0 bg-black/80 backdrop-blur-md"
          />

          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.3, ease: EASE_PEACE }}
            className="relative z-10 w-full max-w-md rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-6 sm:p-8 text-center shadow-2xl space-y-6 overflow-hidden"
          >
            {/* Subtle ambient warm ember glow underneath */}
            {phase === "burning" && !prefersReducedMotion && (
              <div
                aria-hidden
                style={{
                  opacity: 0.16 + progress * 0.24,
                  background:
                    "radial-gradient(ellipse closest-side at 50% 62%, rgba(245,158,11,0.42) 0%, rgba(244,63,94,0.16) 48%, rgba(244,63,94,0) 94%)",
                }}
                className="pointer-events-none absolute inset-0 transition-opacity duration-200"
              />
            )}

            {phase === "done" ? (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: EASE_PEACE }}
                className="relative space-y-5 py-3"
              >
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-emerald-400/30 bg-emerald-500/12 text-emerald-300">
                  <Check className="h-5 w-5" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="font-serif-soft text-2xl text-zinc-50">
                    All local data cleared
                  </h2>
                  <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed max-w-xs mx-auto">
                    Everything stored on this device has been turned to ash. Your downloaded backup remains safely yours.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onCompleteClose}
                  className="inline-flex items-center justify-center rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-6 py-2.5 text-xs font-medium transition cursor-pointer"
                >
                  Done
                </button>
              </motion.div>
            ) : (
              <div className="relative space-y-6">
                {/* Tactile Burning Paper Visual */}
                <div className="relative mx-auto w-56 h-52 flex items-center justify-center">
                  {prefersReducedMotion ? (
                    <div className="w-full space-y-4 py-8">
                      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-amber-400/35 bg-amber-500/12 text-amber-300">
                        <Flame className="h-5 w-5" />
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                        <div
                          style={{ width: `${burnPct}%` }}
                          className="h-full bg-gradient-to-r from-amber-400 to-rose-400"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="relative w-48 h-48">
                      {/* Faint dark ash outline left behind as the page burns away */}
                      <div className="absolute inset-0 rounded-2xl border border-dashed border-white/[0.07] bg-black/20" />

                      {/* Remaining unburned parchment page (clips cleanly from bottom up) */}
                      <div
                        style={{
                          clipPath: `inset(0 0 ${burnPct}% 0 round 16px)`,
                        }}
                        className="absolute inset-0 rounded-2xl border border-amber-200/20 bg-gradient-to-b from-[#2b2620] to-[#211d18] p-5 text-left shadow-inner"
                      >
                        <div className="flex items-center justify-between pb-3 border-b border-white/[0.07]">
                          <span className="font-serif-soft text-xs text-zinc-200">
                            Local Sanctuary Notes
                          </span>
                          <span className="h-1.5 w-1.5 rounded-full bg-amber-300/70" />
                        </div>
                        <div className="mt-3.5 space-y-2.5 opacity-60">
                          <div className="h-1.5 w-4/5 rounded-full bg-zinc-400/40" />
                          <div className="h-1.5 w-11/12 rounded-full bg-zinc-400/35" />
                          <div className="h-1.5 w-3/5 rounded-full bg-zinc-400/35" />
                          <div className="pt-2 space-y-2.5">
                            <div className="h-1.5 w-5/6 rounded-full bg-zinc-400/30" />
                            <div className="h-1.5 w-2/3 rounded-full bg-zinc-400/30" />
                            <div className="h-1.5 w-3/4 rounded-full bg-zinc-400/25" />
                          </div>
                        </div>
                      </div>

                      {/* Creeping glowing ember front + wavy charred contour */}
                      {progress > 0.01 && progress < 0.995 && (
                        <div
                          style={{
                            bottom: `${burnPct}%`,
                          }}
                          className="pointer-events-none absolute inset-x-0 translate-y-1/2"
                        >
                          {/* Soft glowing heat halo */}
                          <div
                            style={{
                              background:
                                "linear-gradient(90deg, transparent 0%, rgba(251,146,60,0.72) 18%, rgba(251,191,36,0.92) 50%, rgba(244,63,94,0.72) 82%, transparent 100%)",
                              boxShadow:
                                "0 0 18px 4px rgba(245,158,11,0.55), 0 0 34px 8px rgba(244,63,94,0.3)",
                            }}
                            className="h-[3px] w-full rounded-full"
                          />

                          {/* Hand-drawn wavy ember char SVG */}
                          <svg
                            viewBox="0 0 200 18"
                            preserveAspectRatio="none"
                            className="absolute -top-2 inset-x-0 h-4 w-full"
                          >
                            <path
                              d="M 2 9 Q 18 4, 34 10 T 68 8 T 102 11 T 136 7 T 170 10 T 198 8"
                              fill="none"
                              stroke="#fbbf24"
                              strokeWidth="2.2"
                              strokeLinecap="round"
                              opacity="0.92"
                            />
                            <path
                              d="M 6 11 Q 24 14, 42 9 T 82 12 T 122 8 T 162 12 T 194 10"
                              fill="none"
                              stroke="#fb7185"
                              strokeWidth="1.6"
                              strokeLinecap="round"
                              opacity="0.7"
                            />
                          </svg>

                          {/* Gently rising glowing embers */}
                          {EMBERS.map((ember) => (
                            <motion.span
                              key={ember.id}
                              initial={{ opacity: 0, y: 0, x: 0, scale: 0.7 }}
                              animate={{
                                opacity: [0, 0.95, 0.7, 0],
                                y: [0, ember.riseY * 0.45, ember.riseY],
                                x: [0, ember.driftX * 0.6, ember.driftX],
                                scale: [0.8, 1.05, 0.35],
                              }}
                              transition={{
                                duration: ember.dur,
                                delay: ember.delay,
                                repeat: Infinity,
                                ease: "easeOut",
                              }}
                              style={{
                                left: `${ember.leftPct}%`,
                                width: ember.size,
                                height: ember.size,
                                backgroundColor: ember.tone,
                                boxShadow: `0 0 8px 2px ${ember.tone}`,
                              }}
                              className="absolute top-0 rounded-full"
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Calm Title & Countdown */}
                <div className="space-y-1.5">
                  <h2 className="font-serif-soft text-2xl text-zinc-50">
                    {phase === "erasing"
                      ? "Letting go..."
                      : "Burning local data..."}
                  </h2>
                  <p className="text-xs sm:text-sm text-zinc-400">
                    {phase === "erasing"
                      ? "Clearing all notes from this device now."
                      : `Permanent erase completes in ${secondsLeft}s. You can still stop right now.`}
                  </p>
                </div>

                {/* Prominent Reassuring Undo Button */}
                {phase === "burning" ? (
                  <div className="space-y-2.5 pt-1">
                    <button
                      type="button"
                      autoFocus
                      onClick={handleUndo}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-6 py-3 text-sm font-medium shadow-lg transition cursor-pointer"
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span>Stop &amp; Keep My Data (Undo)</span>
                    </button>
                    <p className="inline-flex items-center gap-1.5 text-[11px] text-zinc-500">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-400/80" />
                      <span>Press Esc anytime to cancel - nothing is deleted until the burn finishes.</span>
                    </p>
                  </div>
                ) : (
                  <div className="py-2 text-xs text-amber-200/80">
                    Finishing safely...
                  </div>
                )}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
