"use client";

import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, BookMarked, Sparkles, X } from "lucide-react";
import { ReflectionArchetypesMap } from "@/components/ReflectionArchetypesMap";
import { EASE_PEACE } from "@/lib/motion";
import { sfx } from "@/lib/sfx";

export function ArchetypeGuideModal({
  open,
  onClose,
  currentArchetypeName,
}: {
  open: boolean;
  onClose: () => void;
  currentArchetypeName?: string | null;
}) {
  const activeCardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    const timer = window.setTimeout(() => {
      activeCardRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 140);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.clearTimeout(timer);
    };
  }, [open, onClose]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="archetype-guide-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22, ease: EASE_PEACE }}
          onClick={onClose}
          className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Reflection Archetypes Map"
            initial={{ opacity: 0, y: 14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.28, ease: EASE_PEACE }}
            onClick={(e) => e.stopPropagation()}
            className="mirror-card w-full max-w-xl max-h-[88dvh] overflow-y-auto rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 sm:p-7 space-y-6 shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.14em] text-zinc-500">
                  <Sparkles className="h-3.5 w-3.5 text-emerald-300/85" />
                  Reflection Archetypes
                </div>
                <h2 className="font-serif-soft text-2xl sm:text-3xl text-zinc-50 leading-tight">
                  How each pattern shows up
                </h2>
                <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                  Snapshots of how you are responding right now - never fixed personality labels.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close archetypes guide"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Shared Spectrum Map */}
            <ReflectionArchetypesMap
              currentArchetypeName={currentArchetypeName}
              layout="modal"
              activeCardRef={activeCardRef}
            />

            {/* Quiet Footer Links */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--border-subtle)] text-xs">
              <div className="flex flex-wrap items-center gap-4">
                <Link
                  href="/emotional-age?tab=archetypes"
                  onClick={() => {
                    sfx.tick(520);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1 text-emerald-300 hover:text-emerald-200 transition"
                >
                  <span>Open in Maturity Map</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href="/appendix"
                  onClick={() => {
                    sfx.tick(520);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1 text-zinc-400 hover:text-zinc-100 transition"
                >
                  <BookMarked className="h-3.5 w-3.5" />
                  <span>Appendix</span>
                </Link>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-1.5 text-xs font-medium transition cursor-pointer"
              >
                Done
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
