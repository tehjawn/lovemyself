"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { RotateCcw, X } from "lucide-react";
import { TRANSITION_CARD } from "@/lib/motion";

interface UndoToastProps {
  open: boolean;
  message: string;
  durationMs?: number;
  onUndo: () => void;
  onDismiss: () => void;
}

/**
 * Calm, floating 5-second Undo toast portaled to document.body so deleting a
 * Small Win, Pattern, or Talk never feels scary or irreversible.
 */
export function UndoToast({
  open,
  message,
  durationMs = 5000,
  onUndo,
  onDismiss,
}: UndoToastProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted || typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          transition={TRANSITION_CARD}
          className="fixed inset-x-4 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] lg:inset-x-auto lg:right-6 lg:bottom-6 z-[160] lg:min-w-[300px] max-w-[440px] overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)]/96 backdrop-blur-md shadow-[0_20px_56px_-14px_rgba(0,0,0,0.62)]"
        >
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <span className="text-xs text-zinc-200 truncate">{message}</span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onUndo}
                className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-3.5 py-1.5 text-xs font-medium transition cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" /> Undo
              </button>
              <button
                type="button"
                onClick={onDismiss}
                aria-label="Dismiss"
                className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Subtle draining hairline progress indicator */}
          <motion.div
            key={message}
            initial={{ scaleX: 1 }}
            animate={{ scaleX: 0 }}
            transition={{ duration: durationMs / 1000, ease: "linear" }}
            style={{ transformOrigin: "left" }}
            className="h-[2px] w-full bg-emerald-400/60"
          />
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
