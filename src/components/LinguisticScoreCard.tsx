"use client";

import React from "react";
import { TermTooltip } from "@/components/TermTooltip";
import type { LinguisticAnalysis } from "@/types/mirror";

const DIMENSION_META = [
  {
    key: "restraint" as const,
    label: "Restraint",
    bar: "bg-emerald-400/80",
    tip: "Pausing before reacting, holding gentle boundaries, and choosing calm words over impulse.",
  },
  {
    key: "defensiveness" as const,
    label: "Defensiveness",
    bar: "bg-rose-400/75",
    tip: "Bracing or explaining yourself quickly when something feels like criticism.",
  },
  {
    key: "hedging" as const,
    label: "Hedging",
    bar: "bg-amber-400/75",
    tip: "Softening your real feelings with qualifiers ('maybe', 'I guess', 'just') when directness feels vulnerable.",
  },
  {
    key: "overExplaining" as const,
    label: "Over-Explaining",
    bar: "bg-orange-400/75",
    tip: "Sharing extra justification to make sure the other person doesn't misunderstand your intent.",
  },
  {
    key: "blameShifting" as const,
    label: "Blame-Shifting",
    bar: "bg-violet-400/75",
    tip: "Framing the moment around what someone else did ('they always', 'they made me') rather than your own experience.",
  },
];

export function LinguisticScoreCard({
  analysis,
  compact = false,
}: {
  analysis: LinguisticAnalysis;
  compact?: boolean;
}) {
  return (
    <div className="border-t border-[var(--border-subtle)] pt-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-zinc-400">
          Groundedness signal{" "}
          <span className="font-mono text-zinc-100 ml-1">
            {analysis.emotionalMaturitySignal}
          </span>
        </span>
        <span className="font-mono text-[10px] text-zinc-600">
          {analysis.engine}
        </span>
      </div>

      {analysis.summary && (
        <p className="text-xs leading-relaxed text-zinc-400">{analysis.summary}</p>
      )}

      {/* 5 Clean Bars with subtle dotted-underline tooltips */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
        {DIMENSION_META.map((dim) => {
          const val = analysis[dim.key];
          return (
            <div key={dim.key} className="space-y-1.5">
              <div className="flex items-center justify-between gap-1 text-[11px]">
                <TermTooltip title={dim.label} definition={dim.tip}>
                  <span className="text-zinc-500">{dim.label}</span>
                </TermTooltip>
                <span className="font-mono text-zinc-200">{val}</span>
              </div>
              <div className="h-[3px] w-full overflow-hidden rounded-full bg-white/[0.06]">
                <div
                  style={{ width: `${val}%` }}
                  className={`h-full rounded-full ${dim.bar} transition-all duration-500`}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Quoted Evidence */}
      {!compact && analysis.evidence.length > 0 && (
        <div className="space-y-2 pt-1">
          {analysis.evidence.map((ev, i) => (
            <div
              key={i}
              className="border-l border-[var(--border-strong)] pl-3.5 py-0.5 text-xs space-y-0.5"
            >
              <div className="text-zinc-300 italic">&ldquo;{ev.quote}&rdquo;</div>
              <div className="text-[11px] text-zinc-500">
                <span className="font-mono text-zinc-400 mr-2">
                  {ev.dimension.replace("_", " ")}
                </span>
                {ev.rationale}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
