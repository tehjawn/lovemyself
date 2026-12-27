"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { PatternStatusGlyph } from "@/components/PatternStatusGlyph";
import { FrameworkIcon } from "@/components/SemanticIcons";
import { sfx } from "@/lib/sfx";
import {
  LENS_CATEGORIES,
  type ClinicalFrameworkReading,
  type LensCategoryId,
} from "@/modules/assessment/frameworks";
import type { SoftSpotStage } from "@/types/mirror";

function toGlyphStage(status: ClinicalFrameworkReading["status"]): SoftSpotStage {
  if (status === "strong") return "softening";
  if (status === "moderate") return "noticing";
  return "tender";
}

function getToneClasses(status: ClinicalFrameworkReading["status"]) {
  if (status === "strong") {
    return {
      iconBg: "bg-emerald-500/12 text-emerald-300",
      bar: "bg-emerald-400/75",
    };
  }
  if (status === "moderate") {
    return {
      iconBg: "bg-amber-500/12 text-amber-200",
      bar: "bg-amber-300/70",
    };
  }
  return {
    iconBg: "bg-rose-400/12 text-rose-200",
    bar: "bg-rose-300/65",
  };
}

/**
 * Visual-forward, plain-English grid for the 14 psychological lenses.
 * Groups lenses by everyday theme (Body, Mind, Connection) and lets users
 * click any card to open its calm deep-dive guide at /lenses/[id].
 */
export function LensesGrid({
  frameworks,
}: {
  frameworks: ClinicalFrameworkReading[];
}) {
  const [category, setCategory] = useState<LensCategoryId | "all">("all");

  const visible =
    category === "all"
      ? frameworks
      : frameworks.filter((fw) => fw.category === category);

  return (
    <div className="space-y-5">
      {/* Calm thematic filter pills + gentle invitation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setCategory("all");
              sfx.tick(500);
            }}
            className={`rounded-full px-3 py-1 text-xs transition cursor-pointer ${
              category === "all"
                ? "bg-zinc-100 text-zinc-950 font-medium"
                : "border border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-200"
            }`}
          >
            All ({frameworks.length})
          </button>
          {LENS_CATEGORIES.map((cat) => {
            const count = frameworks.filter((f) => f.category === cat.id).length;
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setCategory(cat.id);
                  sfx.tick(520);
                }}
                className={`rounded-full px-3 py-1 text-xs transition cursor-pointer ${
                  active
                    ? "bg-zinc-100 text-zinc-950 font-medium"
                    : "border border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {cat.label} ({count})
              </button>
            );
          })}
        </div>

        <span className="text-[11px] text-zinc-500">
          Tap any lens to explore →
        </span>
      </div>

      {/* Spacious, Icon-Forward Clickable Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {visible.map((fw) => {
          const tone = getToneClasses(fw.status);
          return (
            <Link
              key={fw.id}
              href={`/lenses/${fw.id}`}
              onClick={() => sfx.tick(540)}
              title={`${fw.name}: ${fw.tooltip}`}
              className="group mirror-card rounded-2xl p-4 hover:border-[var(--border-strong)] hover:bg-white/[0.03] transition flex flex-col justify-between gap-3.5"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-2xl shrink-0 transition-transform duration-200 group-hover:scale-105 ${tone.iconBg}`}
                  >
                    <FrameworkIcon id={fw.id} className="h-5 w-5" />
                  </div>

                  <div className="flex items-center gap-2">
                    <PatternStatusGlyph
                      stage={toGlyphStage(fw.status)}
                      className="h-5 w-5"
                      showTooltip={false}
                    />
                    <ArrowUpRight className="h-3.5 w-3.5 text-zinc-600 group-hover:text-zinc-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition" />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="font-serif-soft text-base text-zinc-100 group-hover:text-zinc-50 leading-snug">
                      {fw.plainTitle}
                    </span>
                    <span className="text-[11px] text-zinc-500">
                      {fw.shortTag}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    {fw.signal}
                  </p>
                </div>
              </div>

              {/* Whisper-thin visual alignment bar */}
              <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.06]">
                <div
                  style={{ width: `${Math.max(10, fw.score)}%` }}
                  className={`h-full rounded-full ${tone.bar} transition-[width] duration-500`}
                />
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
