"use client";

import React, { useState } from "react";
import dynamic from "next/dynamic";
import AnalyticsPage from "@/app/analytics/page";
import { sfx } from "@/lib/sfx";

const MarkersPage = dynamic(() => import("@/app/markers/page"), {
  loading: () => <div className="h-64 rounded-2xl mirror-card animate-pulse" />,
});
const PatternReviewPage = dynamic(() => import("@/app/reviews/page"), {
  loading: () => <div className="h-64 rounded-2xl mirror-card animate-pulse" />,
});

export default function InsightsPage() {
  const [tab, setTab] = useState<"trends" | "markers" | "reviews">("trends");

  return (
    <div className="space-y-8">
      {/* Clean 3-Tab Switcher: Charts | 20 Markers | Reflections */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] p-1 text-xs">
          <button
            type="button"
            onClick={() => {
              setTab("trends");
              sfx.tick(500);
            }}
            className={`rounded-full px-4 py-1.5 font-medium transition cursor-pointer ${
              tab === "trends"
                ? "bg-zinc-100 text-zinc-950"
                : "text-zinc-400 hover:text-zinc-100"
            }`}
          >
            Charts
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("markers");
              sfx.tick(540);
            }}
            className={`rounded-full px-4 py-1.5 font-medium transition cursor-pointer ${
              tab === "markers"
                ? "bg-zinc-100 text-zinc-950"
                : "text-zinc-400 hover:text-zinc-100"
            }`}
          >
            20 Markers
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("reviews");
              sfx.tick(580);
            }}
            className={`rounded-full px-4 py-1.5 font-medium transition cursor-pointer ${
              tab === "reviews"
                ? "bg-zinc-100 text-zinc-950"
                : "text-zinc-400 hover:text-zinc-100"
            }`}
          >
            Reflections
          </button>
        </div>

        <span className="hidden sm:inline text-xs text-zinc-500">
          Computed 100% locally
        </span>
      </div>

      {tab === "trends" && <AnalyticsPage />}
      {tab === "markers" && <MarkersPage />}
      {tab === "reviews" && <PatternReviewPage />}
    </div>
  );
}
