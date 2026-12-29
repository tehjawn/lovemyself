"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";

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

const YearbookView = dynamic(
  () => import("@/modules/yearbook/YearbookView").then((m) => m.YearbookView),
  {
    ssr: false,
    loading: () => (
      <div className="space-y-4">
        <div className="h-9 w-56 rounded-2xl mirror-shimmer" />
        <div className="h-44 rounded-3xl mirror-shimmer" />
        <div className="h-64 rounded-3xl mirror-shimmer" />
      </div>
    ),
  }
);

type JourneyTab = "trends" | "canvas" | "markers" | "reviews" | "yearbook";

const prefetchedTabs = new Set<JourneyTab>();
function prefetchTabChunk(id: JourneyTab) {
  if (prefetchedTabs.has(id)) return;
  prefetchedTabs.add(id);
  if (id === "canvas") void import("@/modules/canvas/MindCanvasView");
  else if (id === "markers") void import("@/app/markers/page");
  else if (id === "reviews") void import("@/app/reviews/page");
  else if (id === "yearbook") void import("@/modules/yearbook/YearbookView");
  else void import("@/app/analytics/page");
}

export default function InsightsPage() {
  const [tab, setTab] = useState<JourneyTab>("reviews");
  // Lazy-mount each tab on first visit, then keep it warm so switching is 0ms instant
  const [visited, setVisited] = useState<Record<JourneyTab, boolean>>({
    reviews: true,
    trends: false,
    yearbook: false,
    canvas: false,
    markers: false,
  });

  const selectTab = useCallback((next: JourneyTab, syncUrl = true) => {
    setTab(next);
    setVisited((prev) => (prev[next] ? prev : { ...prev, [next]: true }));
    if (syncUrl && typeof window !== "undefined") {
      const nextUrl = next === "reviews" ? "/insights" : `/insights?tab=${next}`;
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
        initial === "reviews" ||
        initial === "yearbook"
      ) {
        selectTab(initial, false);
      } else {
        selectTab("reviews", false);
      }
    };
    syncFromUrl();

    const onExternalTab = (ev: Event) => {
      const next = (ev as CustomEvent<{ tab?: JourneyTab }>).detail?.tab;
      if (
        next === "trends" ||
        next === "canvas" ||
        next === "markers" ||
        next === "reviews" ||
        next === "yearbook"
      ) {
        selectTab(next, true);
      }
    };
    const onPrefetchTab = (ev: Event) => {
      const next = (ev as CustomEvent<{ tab?: JourneyTab }>).detail?.tab;
      if (
        next === "trends" ||
        next === "canvas" ||
        next === "markers" ||
        next === "reviews" ||
        next === "yearbook"
      ) {
        prefetchTabChunk(next);
      }
    };
    window.addEventListener("lovemyself:journey-tab", onExternalTab);
    window.addEventListener("lovemyself:journey-prefetch", onPrefetchTab);
    window.addEventListener("popstate", syncFromUrl);
    return () => {
      window.removeEventListener("lovemyself:journey-tab", onExternalTab);
      window.removeEventListener("lovemyself:journey-prefetch", onPrefetchTab);
      window.removeEventListener("popstate", syncFromUrl);
    };
  }, [selectTab]);

  return (
    <div>
      {/* Keep-alive lazy-mounted Journey views driven by the sidebar Journey accordion */}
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
      {visited.yearbook && (
        <div
          className={tab === "yearbook" ? "block tab-panel-enter" : "hidden"}
          aria-hidden={tab !== "yearbook"}
        >
          <YearbookView />
        </div>
      )}
    </div>
  );
}
