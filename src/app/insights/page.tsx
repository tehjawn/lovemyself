"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { motion } from "framer-motion";
import { SPRING_PILL } from "@/lib/motion";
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

const MindCanvasView = dynamic(
  () => import("@/modules/canvas/MindCanvasView").then((m) => m.MindCanvasView),
  {
    ssr: false,
    loading: () => <div className="h-[68vh] min-h-[520px] rounded-3xl mirror-shimmer" />,
  }
);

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

type JourneyTab = "trends" | "canvas" | "markers" | "reviews";

const JOURNEY_TABS: { id: JourneyTab; label: string; freq: number }[] = [
  { id: "trends", label: "Charts", freq: 500 },
  { id: "canvas", label: "Canvas", freq: 525 },
  { id: "markers", label: "20 Markers", freq: 550 },
  { id: "reviews", label: "Reflections", freq: 580 },
];

const prefetchedTabs = new Set<JourneyTab>();
function prefetchTabChunk(id: JourneyTab) {
  if (prefetchedTabs.has(id)) return;
  prefetchedTabs.add(id);
  if (id === "canvas") void import("@/modules/canvas/MindCanvasView");
  else if (id === "markers") void import("@/app/markers/page");
  else if (id === "reviews") void import("@/app/reviews/page");
  else void import("@/app/analytics/page");
}

export default function InsightsPage() {
  const [tab, setTab] = useState<JourneyTab>("trends");
  // Lazy-mount each tab on first visit, then keep it warm so switching is 0ms instant
  const [visited, setVisited] = useState<Record<JourneyTab, boolean>>({
    trends: true,
    canvas: false,
    markers: false,
    reviews: false,
  });

  const selectTab = useCallback((next: JourneyTab, syncUrl = true) => {
    setTab(next);
    setVisited((prev) => (prev[next] ? prev : { ...prev, [next]: true }));
    if (syncUrl && typeof window !== "undefined") {
      const nextUrl = next === "trends" ? "/insights" : `/insights?tab=${next}`;
      window.history.replaceState(null, "", nextUrl);
      window.dispatchEvent(
        new CustomEvent("lovemyself:journey-tab-changed", { detail: { tab: next } })
      );
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncFromUrl = () => {
      const sp = new URLSearchParams(window.location.search);
      const initial = sp.get("tab");
      if (
        initial === "trends" ||
        initial === "canvas" ||
        initial === "markers" ||
        initial === "reviews"
      ) {
        selectTab(initial, false);
      } else {
        selectTab("trends", false);
      }
    };
    syncFromUrl();

    const onExternalTab = (ev: Event) => {
      const next = (ev as CustomEvent<{ tab?: JourneyTab }>).detail?.tab;
      if (
        next === "trends" ||
        next === "canvas" ||
        next === "markers" ||
        next === "reviews"
      ) {
        selectTab(next, true);
      }
    };
    window.addEventListener("lovemyself:journey-tab", onExternalTab);
    window.addEventListener("popstate", syncFromUrl);
    return () => {
      window.removeEventListener("lovemyself:journey-tab", onExternalTab);
      window.removeEventListener("popstate", syncFromUrl);
    };
  }, [selectTab]);

  return (
    <div className="space-y-8">
      {/* Clean 4-Tab Switcher with silky sliding active pill + hover prefetch */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] p-1 text-xs">
          {JOURNEY_TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onMouseEnter={() => prefetchTabChunk(t.id)}
                onFocus={() => prefetchTabChunk(t.id)}
                onClick={() => {
                  selectTab(t.id);
                  sfx.tick(t.freq);
                }}
                className={`relative rounded-full px-4 py-1.5 font-medium transition-colors cursor-pointer ${
                  active ? "text-zinc-950" : "text-zinc-400 hover:text-zinc-100"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="journey-tab-active"
                    transition={SPRING_PILL}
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

      {/* Keep-alive lazy-mounted tab panels with silky GPU fade-glide on reveal */}
      {visited.trends && (
        <div
          className={tab === "trends" ? "block tab-panel-enter" : "hidden"}
          aria-hidden={tab !== "trends"}
        >
          <AnalyticsPage />
        </div>
      )}
      {visited.canvas && (
        <div
          className={tab === "canvas" ? "block tab-panel-enter" : "hidden"}
          aria-hidden={tab !== "canvas"}
        >
          <MindCanvasView active={tab === "canvas"} />
        </div>
      )}
      {visited.markers && (
        <div
          className={tab === "markers" ? "block tab-panel-enter" : "hidden"}
          aria-hidden={tab !== "markers"}
        >
          <MarkersPage />
        </div>
      )}
      {visited.reviews && (
        <div
          className={tab === "reviews" ? "block tab-panel-enter" : "hidden"}
          aria-hidden={tab !== "reviews"}
        >
          <PatternReviewPage />
        </div>
      )}
    </div>
  );
}
