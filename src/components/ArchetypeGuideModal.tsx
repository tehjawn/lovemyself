"use client";

import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, BookMarked, Sparkles, X } from "lucide-react";
import { ArchetypeIcon } from "@/components/ArchetypeIcons";
import { EASE_PEACE } from "@/lib/motion";
import { sfx } from "@/lib/sfx";
import {
  ARCHETYPE_GUIDES,
  type ArchetypeGuideEntry,
} from "@/modules/assessment/archetypes";

function getToneClasses(tone: ArchetypeGuideEntry["tone"], isActive: boolean) {
  if (isActive) {
    switch (tone) {
      case "emerald":
        return {
          card: "border-emerald-400/45 bg-emerald-500/[0.07]",
          dot: "bg-emerald-300 ring-4 ring-emerald-400/20",
          badge: "border-emerald-400/35 bg-emerald-500/15 text-emerald-200",
          iconBox: "border-emerald-400/35 bg-emerald-500/14 text-emerald-300",
        };
      case "amber":
        return {
          card: "border-amber-400/45 bg-amber-500/[0.06]",
          dot: "bg-amber-300 ring-4 ring-amber-400/20",
          badge: "border-amber-400/35 bg-amber-500/15 text-amber-200",
          iconBox: "border-amber-400/35 bg-amber-500/14 text-amber-300",
        };
      case "rose":
        return {
          card: "border-cyan-400/45 bg-cyan-500/[0.06]",
          dot: "bg-cyan-300 ring-4 ring-cyan-400/20",
          badge: "border-cyan-400/35 bg-cyan-500/15 text-cyan-200",
          iconBox: "border-cyan-400/35 bg-cyan-500/14 text-cyan-300",
        };
      default:
        return {
          card: "border-white/25 bg-white/[0.06]",
          dot: "bg-zinc-200 ring-4 ring-white/15",
          badge: "border-white/20 bg-white/[0.1] text-zinc-100",
          iconBox: "border-white/25 bg-white/[0.09] text-zinc-100",
        };
    }
  }

  switch (tone) {
    case "emerald":
      return {
        card: "border-[var(--border-subtle)] bg-white/[0.015]",
        dot: "bg-emerald-400/75",
        badge: "border-emerald-400/20 bg-emerald-500/10 text-emerald-300/90",
        iconBox: "border-emerald-400/20 bg-emerald-500/[0.08] text-emerald-300/90",
      };
    case "amber":
      return {
        card: "border-[var(--border-subtle)] bg-white/[0.015]",
        dot: "bg-amber-300/70",
        badge: "border-amber-400/20 bg-amber-500/10 text-amber-200/85",
        iconBox: "border-amber-400/20 bg-amber-500/[0.08] text-amber-300/90",
      };
    case "rose":
      return {
        card: "border-[var(--border-subtle)] bg-white/[0.015]",
        dot: "bg-cyan-300/70",
        badge: "border-cyan-400/20 bg-cyan-500/10 text-cyan-200/85",
        iconBox: "border-cyan-400/20 bg-cyan-500/[0.08] text-cyan-300/90",
      };
    default:
      return {
        card: "border-[var(--border-subtle)] bg-white/[0.015]",
        dot: "bg-zinc-400/70",
        badge: "border-white/15 bg-white/[0.05] text-zinc-300",
        iconBox: "border-[var(--border-subtle)] bg-white/[0.04] text-zinc-200",
      };
  }
}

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

  const steadyEntries = ARCHETYPE_GUIDES.filter((g) => g.tier === "steady");
  const protectiveEntries = ARCHETYPE_GUIDES.filter((g) => g.tier === "protective");
  const normalizedCurrent = currentArchetypeName?.trim().toLowerCase() ?? "";

  const renderEntryCard = (entry: ArchetypeGuideEntry) => {
    const isActive = normalizedCurrent === entry.name.toLowerCase();
    const tone = getToneClasses(entry.tone, isActive);

    return (
      <div
        key={entry.name}
        ref={isActive ? activeCardRef : undefined}
        className="relative pl-6 sm:pl-7"
      >
        {/* Vertical scale node dot */}
        <span
          aria-hidden
          className={`absolute left-0 top-5 h-2.5 w-2.5 rounded-full -translate-x-1/2 ${tone.dot}`}
        />

        <div className={`rounded-2xl border p-4 sm:p-5 space-y-2.5 transition-colors ${tone.card}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${tone.iconBox}`}
              >
                <ArchetypeIcon name={entry.name} className="h-5 w-5" />
              </span>
              <h3 className="font-serif-soft text-lg text-zinc-50 leading-snug">
                {entry.name}
              </h3>
              {isActive && (
                <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 text-zinc-950 px-2 py-0.5 text-[10px] font-medium">
                  You right now
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-mono text-zinc-400">
              <span>Age {entry.ageRange}</span>
              <span aria-hidden className="opacity-45">·</span>
              <span className="opacity-75">{entry.scoreRange}</span>
            </div>
          </div>

          <p className="text-xs sm:text-[13px] text-zinc-300 leading-relaxed">
            {entry.summary}
          </p>

          <div className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)]/75 text-xs">
            <div className="text-zinc-400">
              <span className="text-zinc-500">Driven by: </span>
              {entry.drivenBy}
            </div>
            <div className="text-zinc-300/90 leading-relaxed">
              <span className="text-zinc-500">Example: </span>
              {entry.exampleBehavior}
            </div>
            <div className="text-emerald-300/85 leading-relaxed">
              <span className="text-zinc-500">Next gentle shift: </span>
              {entry.nextShift}
            </div>
          </div>
        </div>
      </div>
    );
  };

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

            {/* Vertical Spectrum Map */}
            <div className="space-y-6">
              {/* Upper Tier: Steadier Grounding */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 text-[11px] uppercase tracking-[0.13em] text-emerald-300/80">
                  <span>Steadier Grounding</span>
                  <span className="font-mono text-zinc-500 normal-case">68% - 100%</span>
                </div>

                <div className="relative ml-2 border-l border-emerald-400/25 space-y-3.5">
                  {steadyEntries.map(renderEntryCard)}
                </div>
              </div>

              {/* Lower Tier: Parallel Protective & Growth Styles */}
              <div className="space-y-3 pt-1">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11px] uppercase tracking-[0.13em] text-amber-200/80">
                    <span>Protective &amp; Growth Styles</span>
                    <span className="font-mono text-zinc-500 normal-case">Under 68%</span>
                  </div>
                  <p className="text-xs text-zinc-500 leading-relaxed">
                    These 5 styles sit side by side rather than worst-to-best - each reflects how
                    your nervous system tends to protect you when your 2 tenderest skills are tested.
                  </p>
                </div>

                <div className="relative ml-2 border-l border-[var(--border-strong)]/60 space-y-3.5">
                  {protectiveEntries.map(renderEntryCard)}
                </div>
              </div>
            </div>

            {/* Quiet Footer Links */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--border-subtle)] text-xs">
              <div className="flex flex-wrap items-center gap-4">
                <Link
                  href="/emotional-age"
                  onClick={() => {
                    sfx.tick(520);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1 text-emerald-300 hover:text-emerald-200 transition"
                >
                  <span>Full Emotional Age map</span>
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
                className="rounded-full border border-[var(--border-subtle)] px-3.5 py-1 text-zinc-300 hover:text-zinc-50 hover:bg-white/[0.05] transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
