"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { sfx } from "@/lib/sfx";
import { loadAssessmentAttempts } from "../storage";
import type { AssessmentAttempt } from "../types";

export function AssessmentDashboardCard() {
  const [latest, setLatest] = useState<AssessmentAttempt | null>(null);
  const [delta, setDelta] = useState<number | null>(null);

  useEffect(() => {
    loadAssessmentAttempts()
      .then((list) => {
        if (list.length > 0) {
          setLatest(list[0]);
          if (list.length > 1) {
            setDelta(list[0].overallScore - list[1].overallScore);
          }
        }
      })
      .catch(() => {});
  }, []);

  return (
    <Link
      href="/assessment"
      onClick={() => sfx.tick(540)}
      className="group flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/[0.065] bg-white/[0.015] hover:border-white/15 hover:bg-white/[0.03] px-5 py-4 transition"
    >
      <div className="space-y-0.5">
        <div className="text-sm font-medium text-zinc-100 group-hover:text-white transition">
          Emotional Maturity Check-In
        </div>
        <div className="text-xs text-zinc-500">
          {latest ? (
            <>
              Last score{" "}
              <span className="font-mono text-zinc-300">{latest.overallScore}%</span> ·{" "}
              {latest.archetypeName}
              {delta !== null && delta !== 0 && (
                <span
                  className={`font-mono ml-1.5 ${
                    delta > 0 ? "text-emerald-400" : "text-rose-400"
                  }`}
                >
                  ({delta > 0 ? `+${delta}%` : `${delta}%`})
                </span>
              )}
              <span className="text-zinc-600 mx-1.5">·</span>
              {latest.createdAt.slice(0, 10)}
            </>
          ) : (
            "Quick (18 Qs · ~2 min) or Thorough (36 Qs) across 6 dimensions"
          )}
        </div>
      </div>

      <span className="inline-flex items-center gap-1.5 text-xs text-zinc-400 group-hover:text-zinc-100 transition">
        {latest ? "Review or retake" : "Take assessment"}
        <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
      </span>
    </Link>
  );
}
