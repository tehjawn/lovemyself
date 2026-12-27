"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Check, HardDrive, Sparkles, X } from "lucide-react";
import { TRANSITION_CARD } from "@/lib/motion";
import { sfx } from "@/lib/sfx";
import {
  checkStorageHealthThreshold,
  formatBytes,
  runQuickTidy,
  snoozeStorageWarning,
  subscribeStorageWarnings,
  type StorageWarningEvent,
} from "@/lib/storageHealth";

export function StorageWarningToast() {
  const [warning, setWarning] = useState<StorageWarningEvent | null>(null);
  const [tidiedMessage, setTidiedMessage] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribeStorageWarnings((ev) => {
      setTidiedMessage(null);
      setWarning(ev);
    });

    // Gentle startup check after initial render settles
    const timer = setTimeout(() => {
      checkStorageHealthThreshold(false);
    }, 2600);

    return () => {
      clearTimeout(timer);
      unsub();
    };
  }, []);

  const handleQuickTidy = () => {
    const res = runQuickTidy();
    sfx.chime();
    setTidiedMessage(
      res.freedBytes > 0
        ? `Freed ${formatBytes(res.freedBytes)} safely.`
        : "Caches already clear - open Storage to archive older months."
    );
    if (res.freedBytes > 0) {
      setTimeout(() => {
        setWarning(null);
        setTidiedMessage(null);
      }, 3200);
    }
  };

  const handleDismiss = () => {
    if (warning?.kind === "threshold") {
      snoozeStorageWarning(24);
    }
    setWarning(null);
    setTidiedMessage(null);
    sfx.tick(440);
  };

  const isQuota = warning?.kind === "quota" || warning?.snapshot.level === "urgent";

  return (
    <AnimatePresence>
      {warning && (
        <motion.div
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 16, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.97 }}
          transition={TRANSITION_CARD}
          className={`fixed bottom-5 right-5 z-[92] max-w-sm rounded-2xl border px-4 py-3.5 shadow-2xl backdrop-blur-md ${
            isQuota
              ? "border-rose-400/35 bg-[var(--bg-elevated)]"
              : "border-amber-400/30 bg-[var(--bg-elevated)]"
          }`}
        >
          <div className="flex items-start gap-3">
            <span
              className={`mt-0.5 flex h-8 w-8 items-center justify-center rounded-xl shrink-0 ${
                isQuota
                  ? "bg-rose-500/15 text-rose-300"
                  : "bg-amber-500/15 text-amber-200"
              }`}
            >
              <HardDrive className="h-4 w-4" />
            </span>

            <div className="min-w-0 flex-1 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="text-xs font-medium text-zinc-100">
                  {warning.kind === "quota"
                    ? "Browser storage reached capacity"
                    : `Browser storage at ${warning.snapshot.pct}%`}
                </div>
                <button
                  type="button"
                  onClick={handleDismiss}
                  aria-label="Dismiss storage notice"
                  className="rounded-lg p-0.5 text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <p className="text-[11px] text-zinc-400 leading-relaxed">
                {tidiedMessage || warning.message}
              </p>

              <div className="flex flex-wrap items-center gap-2">
                {!tidiedMessage ? (
                  <button
                    type="button"
                    onClick={handleQuickTidy}
                    className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-3 py-1 text-[11px] font-medium transition cursor-pointer"
                  >
                    <Sparkles className="h-3 w-3" /> Quick Tidy
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300 font-medium">
                    <Check className="h-3 w-3" /> Done
                  </span>
                )}

                <Link
                  href="/vault#storage"
                  onClick={() => {
                    setWarning(null);
                    setTidiedMessage(null);
                    sfx.tick(520);
                  }}
                  className="inline-flex items-center rounded-full border border-[var(--border-strong)] px-3 py-1 text-[11px] text-zinc-200 hover:bg-white/[0.06] transition"
                >
                  Manage storage
                </Link>

                {warning.kind === "threshold" && (
                  <button
                    type="button"
                    onClick={handleDismiss}
                    className="text-[11px] text-zinc-500 hover:text-zinc-300 px-1.5 py-1 cursor-pointer"
                  >
                    Later
                  </button>
                )}
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
