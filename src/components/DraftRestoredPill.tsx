"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { RotateCcw } from "lucide-react";
import { formatDraftAge } from "@/lib/draftStore";
import { TRANSITION_TAB } from "@/lib/motion";

/**
 * Whisper-quiet inline indicator shown only when an unsaved draft
 * was smoothly restored after a page refresh or returning later.
 */
export function DraftRestoredPill({
  restoredAt,
  label = "Draft restored",
  onDiscard,
  className = "",
}: {
  restoredAt: string | null;
  label?: string;
  onDiscard?: () => void;
  className?: string;
}) {
  const age = formatDraftAge(restoredAt);

  return (
    <AnimatePresence>
      {restoredAt && (
        <motion.div
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={TRANSITION_TAB}
          className={`inline-flex flex-wrap items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-white/[0.03] px-3 py-1 text-[11px] text-zinc-400 ${className}`}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400/80 shrink-0" />
          <span>
            {label}
            {age ? ` · ${age}` : ""}
          </span>
          {onDiscard && (
            <button
              type="button"
              onClick={onDiscard}
              className="inline-flex items-center gap-1 text-zinc-300 hover:text-zinc-50 underline underline-offset-2 transition cursor-pointer ml-0.5"
            >
              <RotateCcw className="h-2.5 w-2.5" />
              Start fresh
            </button>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
