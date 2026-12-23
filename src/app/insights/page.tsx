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
      {/* Clean 3-Tab Switcher: Growth & Charts | 20 Markers | Pattern Review */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-4">
        <div className="inline-flex items-center gap-1 rounded-full border border-white/[0.07] bg-white/[0.02] p-1 text-xs">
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
            Growth &amp; Charts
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
            Pattern Review
          </button>
        </div>

        <span className="hidden sm:inline text-[11px] font-mono text-zinc-600">
          Computed 100% locally
        </span>
      </div>

      {tab === "trends" && <AnalyticsPage />}
      {tab === "markers" && <MarkersPage />}
      {tab === "reviews" && <PatternReviewPage />}
    </div>
  );
}
