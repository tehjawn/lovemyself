"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Check, RotateCcw, Sparkles, X } from "lucide-react";
import { EASE_PEACE } from "@/lib/motion";
import { sfx } from "@/lib/sfx";
import {
  dismissCalmToast,
  subscribeCalmToast,
  type CalmToastItem,
} from "@/lib/toastStore";

/**
 * Unified, calm global toast host portaled to document.body at z-[160].
 * Uses a pure GPU CSS scaleX animation (with hover/focus animationPlayState pause)
 * and a single setTimeout for auto-dismiss -> zero React re-renders during countdown.
 */
export function CalmToastHost() {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [toast, setToast] = useState<CalmToastItem | null>(null);
  const [paused, setPaused] = useState(false);
  const [undoBusy, setUndoBusy] = useState(false);

  const remainingMsRef = useRef(0);
  const startedAtRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setMounted(true);
    return subscribeCalmToast((next) => {
      setToast(next);
      setPaused(false);
      setUndoBusy(false);
      if (next) {
        remainingMsRef.current = Math.max(1000, next.durationMs);
        startedAtRef.current = performance.now();
      }
    });
  }, []);

  // Single-timer hover-pausable dismissal (0 React re-renders per frame!)
  useEffect(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (!toast) return;

    if (paused || undoBusy) {
      const elapsed = performance.now() - startedAtRef.current;
      remainingMsRef.current = Math.max(0, remainingMsRef.current - elapsed);
      return;
    }

    startedAtRef.current = performance.now();
    const delay = Math.max(50, remainingMsRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      dismissCalmToast(toast.id);
    }, delay);

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [toast, paused, undoBusy]);

  const handleLinkClick = useCallback(() => {
    if (!toast?.link) return;
    const { href, onNavigate } = toast.link;
    sfx.tick(540);
    dismissCalmToast(toast.id);
    onNavigate?.();
    if (href) {
      router.push(href);
    }
  }, [router, toast]);

  const handleUndoClick = useCallback(async () => {
    if (!toast?.undo || undoBusy) return;
    setUndoBusy(true);
    const activeId = toast.id;
    const undoFn = toast.undo.onUndo;
    try {
      await undoFn();
      sfx.tick(420);
    } finally {
      dismissCalmToast(activeId);
      setUndoBusy(false);
    }
  }, [toast, undoBusy]);

  const handleDismiss = useCallback(() => {
    if (!toast) return;
    sfx.tick(440);
    dismissCalmToast(toast.id);
  }, [toast]);

  if (!mounted || typeof document === "undefined") return null;

  return createPortal(
    <div className="pointer-events-none fixed inset-x-4 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] lg:inset-x-auto lg:right-6 lg:bottom-6 z-[160] flex justify-center lg:justify-end">
      <AnimatePresence mode="wait">
        {toast && (
          <motion.div
            key={toast.id}
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.34, ease: EASE_PEACE }}
            onPointerEnter={() => setPaused(true)}
            onPointerLeave={() => setPaused(false)}
            onFocusCapture={() => setPaused(true)}
            onBlurCapture={() => setPaused(false)}
            className="pointer-events-auto w-full sm:w-auto sm:min-w-[300px] max-w-[440px] overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)]/96 backdrop-blur-md shadow-[0_20px_56px_-14px_rgba(0,0,0,0.62)]"
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                    toast.tone === "amber"
                      ? "bg-amber-500/15 text-amber-300"
                      : toast.tone === "calm"
                        ? "bg-white/[0.08] text-zinc-200"
                        : "bg-emerald-500/15 text-emerald-300"
                  }`}
                >
                  {toast.tone === "calm" ? (
                    <Sparkles className="h-3.5 w-3.5" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                </span>

                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0 text-[0.82rem] leading-snug">
                  <span className="text-zinc-100">{toast.message}</span>
                  {toast.link && (
                    <>
                      <span aria-hidden className="text-zinc-600">·</span>
                      <button
                        type="button"
                        onClick={handleLinkClick}
                        className="inline-flex items-center gap-0.5 font-medium text-emerald-300 hover:text-emerald-200 underline-offset-2 hover:underline transition cursor-pointer"
                      >
                        {toast.link.label}
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {toast.undo && (
                  <button
                    type="button"
                    disabled={undoBusy}
                    onClick={() => void handleUndoClick()}
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-white/[0.06] hover:bg-white/[0.12] px-2.5 py-1 text-[11.5px] font-medium text-zinc-100 transition cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>{undoBusy ? "..." : toast.undo.label || "Undo"}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleDismiss}
                  aria-label="Dismiss notification"
                  className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Pure GPU CSS hairline progress bar (pauses smoothly on hover/focus with 0 React re-renders) */}
            <div className="h-[2px] w-full bg-white/[0.04]">
              <div
                key={toast.id}
                style={{
                  transformOrigin: "left",
                  animation: `calm-toast-drain ${Math.max(1000, toast.durationMs)}ms linear forwards`,
                  animationPlayState: paused || undoBusy ? "paused" : "running",
                }}
                className={`h-full w-full will-change-transform ${
                  toast.tone === "amber"
                    ? "bg-amber-400/55"
                    : "bg-emerald-400/55"
                }`}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>,
    document.body
  );
}
