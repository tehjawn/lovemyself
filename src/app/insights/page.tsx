"use client";

import React, { useState } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, motion } from "framer-motion";
import { sfx } from "@/lib/sfx";

const AnalyticsPage = dynamic(() => import("@/app/analytics/page"), {
  ssr: false,
  loading: () => (
    <div className="space-y-6">
      <div className="h-9 w-64 rounded-2xl mirror-shimmer" />
      <div className="h-72 rounded-3xl mirror-shimmer" />
    </div>
  ),
});

const MarkersPage = dynamic(() => import("@/app/markers/page"), {
  loading: () => (
    <div className="space-y-4">
      <div className="h-9 w-72 rounded-2xl mirror-shimmer" />
      <div className="h-72 rounded-3xl mirror-shimmer" />
    </div>
  ),
});
const PatternReviewPage = dynamic(() => import("@/app/reviews/page"), {
  loading: () => (
    <div className="space-y-4">
      <div className="h-9 w-64 rounded-2xl mirror-shimmer" />
      <div className="h-72 rounded-3xl mirror-shimmer" />
    </div>
  ),
});

const JOURNEY_TABS: { id: "trends" | "markers" | "reviews"; label: string; freq: number }[] = [
  { id: "trends", label: "Charts", freq: 500 },
  { id: "markers", label: "20 Markers", freq: 540 },
  { id: "reviews", label: "Reflections", freq: 580 },
];

export default function InsightsPage() {
  const [tab, setTab] = useState<"trends" | "markers" | "reviews">("trends");

  return (
    <div className="space-y-8">
      {/* Clean 3-Tab Switcher with silky sliding active pill */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] p-1 text-xs">
          {JOURNEY_TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  sfx.tick(t.freq);
                }}
                className={`relative rounded-full px-4 py-1.5 font-medium transition-colors cursor-pointer ${
                  active ? "text-zinc-950" : "text-zinc-400 hover:text-zinc-100"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="journey-tab-active"
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-zinc-100"
                  />
                )}
                <span className="relative z-10">{t.label}</span>
              </button>
            );
          })}
        </div>

        <span className="hidden sm:inline text-xs text-zinc-500">
          Computed 100% locally
        </span>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={tab}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
        >
          {tab === "trends" && <AnalyticsPage />}
          {tab === "markers" && <MarkersPage />}
          {tab === "reviews" && <PatternReviewPage />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
