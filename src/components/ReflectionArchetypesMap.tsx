"use client";

import React from "react";
import { ArchetypeIcon } from "@/components/ArchetypeIcons";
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
          iconBox: "border-emerald-400/35 bg-emerald-500/14 text-emerald-300",
        };
      case "amber":
        return {
          card: "border-amber-400/45 bg-amber-500/[0.06]",
          dot: "bg-amber-300 ring-4 ring-amber-400/20",
          iconBox: "border-amber-400/35 bg-amber-500/14 text-amber-300",
        };
      case "rose":
        return {
          card: "border-cyan-400/45 bg-cyan-500/[0.06]",
          dot: "bg-cyan-300 ring-4 ring-cyan-400/20",
          iconBox: "border-cyan-400/35 bg-cyan-500/14 text-cyan-300",
        };
      default:
        return {
          card: "border-white/25 bg-white/[0.06]",
          dot: "bg-zinc-200 ring-4 ring-white/15",
          iconBox: "border-white/25 bg-white/[0.09] text-zinc-100",
        };
    }
  }

  switch (tone) {
    case "emerald":
      return {
        card: "border-[var(--border-subtle)] bg-white/[0.015]",
        dot: "bg-emerald-400/75",
        iconBox: "border-emerald-400/20 bg-emerald-500/[0.08] text-emerald-300/90",
      };
    case "amber":
      return {
        card: "border-[var(--border-subtle)] bg-white/[0.015]",
        dot: "bg-amber-300/70",
        iconBox: "border-amber-400/20 bg-amber-500/[0.08] text-amber-300/90",
      };
    case "rose":
      return {
        card: "border-[var(--border-subtle)] bg-white/[0.015]",
        dot: "bg-cyan-300/70",
        iconBox: "border-cyan-400/20 bg-cyan-500/[0.08] text-cyan-300/90",
      };
    default:
      return {
        card: "border-[var(--border-subtle)] bg-white/[0.015]",
        dot: "bg-zinc-400/70",
        iconBox: "border-[var(--border-subtle)] bg-white/[0.04] text-zinc-200",
      };
  }
}

export function ReflectionArchetypesMap({
  currentArchetypeName,
  layout = "page",
  activeCardRef,
  entries,
}: {
  currentArchetypeName?: string | null;
  layout?: "page" | "modal";
  activeCardRef?: React.RefObject<HTMLDivElement | null>;
  /** Optional subset of entries (used when filtering in Appendix search). */
  entries?: ArchetypeGuideEntry[];
}) {
  const list = entries ?? ARCHETYPE_GUIDES;
  const steadyEntries = list.filter((g) => g.tier === "steady");
  const protectiveEntries = list.filter((g) => g.tier === "protective");
  const normalizedCurrent = currentArchetypeName?.trim().toLowerCase() ?? "";

  const renderCardBody = (entry: ArchetypeGuideEntry, isActive: boolean) => {
    const tone = getToneClasses(entry.tone, isActive);
    return (
      <div
        className={`rounded-2xl border p-4 sm:p-5 space-y-2.5 transition-colors h-full flex flex-col justify-between ${tone.card}`}
      >
        <div className="space-y-2.5">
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
        </div>

        <div className="space-y-1.5 pt-2.5 border-t border-[var(--border-subtle)]/75 text-xs">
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
    );
  };

  if (layout === "modal") {
    const renderModalItem = (entry: ArchetypeGuideEntry) => {
      const isActive = normalizedCurrent === entry.name.toLowerCase();
      const tone = getToneClasses(entry.tone, isActive);
      return (
        <div
          key={entry.name}
          ref={isActive ? activeCardRef : undefined}
          className="relative pl-6 sm:pl-7"
        >
          <span
            aria-hidden
            className={`absolute left-0 top-5 h-2.5 w-2.5 rounded-full -translate-x-1/2 ${tone.dot}`}
          />
          {renderCardBody(entry, isActive)}
        </div>
      );
    };

    return (
      <div className="space-y-6">
        {steadyEntries.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 text-[11px] uppercase tracking-[0.13em] text-emerald-300/80">
              <span>Steadier Grounding</span>
              <span className="font-mono text-zinc-500 normal-case">68% - 100%</span>
            </div>
            <div className="relative ml-2 border-l border-emerald-400/25 space-y-3.5">
              {steadyEntries.map(renderModalItem)}
            </div>
          </div>
        )}

        {protectiveEntries.length > 0 && (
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
              {protectiveEntries.map(renderModalItem)}
            </div>
          </div>
        )}
      </div>
    );
  }

  /* Full-page spacious layout: Steadier tiers on top, 5 parallel styles truly side-by-side */
  return (
    <div className="space-y-8">
      {steadyEntries.length > 0 && (
        <section className="space-y-3.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="text-[11px] uppercase tracking-[0.14em] text-emerald-300/85">
              Steadier Grounding
            </div>
            <span className="font-mono text-xs text-zinc-500">68% - 100%</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {steadyEntries.map((entry) => {
              const isActive = normalizedCurrent === entry.name.toLowerCase();
              return (
                <div key={entry.name} ref={isActive ? activeCardRef : undefined}>
                  {renderCardBody(entry, isActive)}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {protectiveEntries.length > 0 && (
        <section className="space-y-3.5">
          <div className="space-y-1">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="text-[11px] uppercase tracking-[0.14em] text-amber-200/85">
                Protective &amp; Growth Styles
              </div>
              <span className="font-mono text-xs text-zinc-500">Under 68%</span>
            </div>
            <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed max-w-2xl">
              These 5 styles sit side by side rather than worst-to-best - each reflects how
              your nervous system tends to protect you when your 2 tenderest skills are tested.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {protectiveEntries.map((entry) => {
              const isActive = normalizedCurrent === entry.name.toLowerCase();
              return (
                <div key={entry.name} ref={isActive ? activeCardRef : undefined}>
                  {renderCardBody(entry, isActive)}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
