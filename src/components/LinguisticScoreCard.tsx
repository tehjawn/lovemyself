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

const DIMENSION_LABELS: Record<string, string> = {
  restraint: "Restraint",
  defensiveness: "Defensiveness",
  hedging: "Hedging",
  over_explaining: "Over-explaining",
  blame_shifting: "Blame-shifting",
};

function friendlyEngineLabel(engine: string): string {
  if (engine.startsWith("ollama:")) return "Local AI reflection";
  if (engine.includes("demo")) return "Sample reflection";
  if (engine === "local-heuristic") return "Quick language notes";
  return engine;
}

export function LinguisticScoreCard({
  analysis,
  compact = false,
}: {
  analysis: LinguisticAnalysis;
  compact?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="text-zinc-300">
          Groundedness{" "}
          <span className="font-mono text-zinc-50 ml-1.5 font-medium">
            {analysis.emotionalMaturitySignal}
          </span>
        </span>
        <span className="text-xs text-zinc-500">
          {friendlyEngineLabel(analysis.engine)}
        </span>
      </div>

      {analysis.summary && (
        <p className="text-sm leading-relaxed text-zinc-300">{analysis.summary}</p>
      )}

      {/* 5 Clean Bars with subtle dotted-underline tooltips */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
        {DIMENSION_META.map((dim) => {
          const val = analysis[dim.key];
          return (
            <div key={dim.key} className="space-y-1.5">
              <div className="flex items-center justify-between gap-1 text-xs">
                <TermTooltip title={dim.label} definition={dim.tip}>
                  <span className="text-zinc-300">{dim.label}</span>
                </TermTooltip>
                <span className="font-mono text-zinc-100">{val}</span>
              </div>
              <div className="h-[4px] w-full overflow-hidden rounded-full bg-white/[0.06]">
                <div
                  style={{ width: `${val}%` }}
                  className={`h-full rounded-full ${dim.bar} transition-[width] duration-500`}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Quoted Evidence */}
      {!compact && analysis.evidence.length > 0 && (
        <div className="space-y-2.5 pt-1">
          {analysis.evidence.map((ev, i) => (
            <div
              key={i}
              className="border-l-2 border-[var(--border-strong)] pl-4 py-0.5 space-y-1"
            >
              <div className="text-sm text-zinc-200 italic leading-relaxed">
                &ldquo;{ev.quote}&rdquo;
              </div>
              <div className="text-xs text-zinc-400">
                <span className="text-zinc-300 font-medium mr-2">
                  {DIMENSION_LABELS[ev.dimension] ?? ev.dimension.replace("_", " ")}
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
