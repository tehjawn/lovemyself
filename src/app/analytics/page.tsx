"use client";

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { motion } from "framer-motion";
import { BODY_REGIONS } from "@/types/mirror";
import { StatusPill } from "@/components/StatusPill";
import { getWorkspacePrefs, subscribeWorkspacePrefs } from "@/lib/workspacePrefs";
import { getOuraEnabled, subscribeOuraEnabled } from "@/lib/ouraPreference";
import { isWebMode, webComputeAnalytics } from "@/lib/webStore";
import type { MarkerStatus } from "@/types/mirror";

const AssessmentTrajectoryChart = dynamic(
  () =>
    import("@/components/AnalyticsCharts").then(
      (m) => m.AssessmentTrajectoryChart
    ),
  {
    ssr: false,
    loading: () => <div className="h-full w-full rounded-2xl mirror-shimmer" />,
  }
);
const CalmVsTensionChart = dynamic(
  () =>
    import("@/components/AnalyticsCharts").then((m) => m.CalmVsTensionChart),
  {
    ssr: false,
    loading: () => <div className="h-full w-full rounded-2xl mirror-shimmer" />,
  }
);
const ExpressionChart = dynamic(
  () => import("@/components/AnalyticsCharts").then((m) => m.ExpressionChart),
  {
    ssr: false,
    loading: () => <div className="h-full w-full rounded-2xl mirror-shimmer" />,
  }
);
const OuraCorrelationChart = dynamic(
  () =>
    import("@/components/AnalyticsCharts").then((m) => m.OuraCorrelationChart),
  {
    ssr: false,
    loading: () => <div className="h-full w-full rounded-2xl mirror-shimmer" />,
  }
);
const SomaticTensionBarChart = dynamic(
  () =>
    import("@/components/AnalyticsCharts").then(
      (m) => m.SomaticTensionBarChart
    ),
  {
    ssr: false,
    loading: () => <div className="h-full w-full rounded-2xl mirror-shimmer" />,
  }
);

interface AnalyticsData {
  summary: {
    totalCheckIns: number;
    markerMaturityIndex: number;
    recentMaturitySignal: number;
    recentRestraint: number;
    recentAnxiety: number;
    avgSleepScore: number;
    avgHrvMs: number;
  };
  timeline: {
    date: string;
    label: string;
    anxiety: number;
    mood: number;
    restraint: number;
    defensiveness: number;
    hedging: number;
    overExplaining: number;
    blameShifting: number;
    maturitySignal: number;
    reactivity: number;
    sleepScore: number | null;
    hrvMs: number | null;
  }[];
  assessmentTimeline?: {
    id: string;
    date: string;
    label: string;
    overallScore: number;
    archetypeName: string;
    ownership: number;
    autonomy: number;
    deescalation: number;
    non_reactive: number;
    direct_expression: number;
    repair: number;
  }[];
  sleepCorrelation: {
    date: string;
    sleepScore: number;
    hrvMs: number;
    anxiety: number;
    reactivity: number;
    restraint: number;
  }[];
  tensionHeatmap: {
    region: string;
    count: number;
    totalIntensity: number;
    avgAnxiety: number;
  }[];
  tagHeatmap: {
    tag: string;
    label: string;
    count: number;
    avgAnxiety: number;
    avgRestraint: number;
    avgDefensiveness: number;
  }[];
  feelingWordCounts?: {
    word: string;
    count: number;
  }[];
  mostPracticedMarkers: {
    id: number;
    number: number;
    sign: string;
    status: MarkerStatus;
    touches: number;
  }[];
}

const REGION_LABEL_MAP = new Map<string, string>(
  BODY_REGIONS.map((r) => [r.id, r.label])
);

export default function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [showScores, setShowScores] = useState(false);

  useEffect(() => {
    setShowScores(getWorkspacePrefs().showScores);
    return subscribeWorkspacePrefs(() => {
      setShowScores(getWorkspacePrefs().showScores);
    });
  }, []);
  const [ouraEnabled, setOuraEnabled] = useState(false);
  const [mobileTab, setMobileTab] = useState<"trends" | "triggers" | "words">("trends");

  useEffect(() => {
    setOuraEnabled(getOuraEnabled());
    const unsub = subscribeOuraEnabled(setOuraEnabled);

    if (isWebMode()) {
      setData(webComputeAnalytics());
      return unsub;
    }
    fetch("/api/analytics")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setData(d);
      })
      .catch(() => {});
    return unsub;
  }, []);

  const tensionChartData = useMemo(
    () =>
      (data?.tensionHeatmap || []).map((t) => ({
        ...t,
        name: REGION_LABEL_MAP.get(t.region) || t.region,
      })),
    [data?.tensionHeatmap]
  );

  if (!data) {
    return (
      <div className="space-y-6">
        <div className="h-9 w-64 rounded-2xl mirror-shimmer" />
        <div className="h-72 rounded-3xl mirror-shimmer" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-72 rounded-3xl mirror-shimmer" />
          <div className="h-72 rounded-3xl mirror-shimmer" />
        </div>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-4 sm:space-y-7"
    >
      <div className="hidden sm:block space-y-1.5 border-b border-[var(--border-subtle)] pb-6">
        <div className="text-[11px] uppercase tracking-[0.16em] text-zinc-500">
          Journey
        </div>
        <h1 className="font-serif-soft text-4xl text-zinc-50 leading-tight">
          Trends
        </h1>
        <p className="text-sm text-zinc-400">
          {ouraEnabled
            ? "Private patterns from your check-ins, chapters, and sleep data - all computed locally."
            : "Private patterns from your check-ins and chapters - all computed locally on your device."}
        </p>
      </div>

      {/* Mobile Focused Tab Bar (keeps each screen calm instead of a 6-chart wall) */}
      <div
        role="tablist"
        aria-label="Chart sections"
        className="sm:hidden grid grid-cols-3 gap-1 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] p-1"
      >
        {(
          [
            { id: "trends", label: "Trends" },
            { id: "triggers", label: "Triggers" },
            { id: "words", label: "Words" },
          ] as const
        ).map((tab) => {
          const active = mobileTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setMobileTab(tab.id)}
              className={`rounded-full py-1.5 text-xs font-medium transition cursor-pointer ${
                active
                  ? "bg-zinc-100 text-zinc-950"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Row 0: Self-Check Trajectory Over Time */}
      <div
        className={`${
          mobileTab === "trends" ? "block" : "hidden sm:block"
        } mirror-card rounded-3xl p-4 sm:p-6 space-y-4 sm:space-y-5`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-medium text-zinc-100">
              Deep Reflection
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              How your 6 skills shift over time
            </p>
          </div>
          <Link
            href="/assessment"
            className="rounded-full border border-[var(--border-strong)] px-3 sm:px-3.5 py-1.5 text-xs text-zinc-200 hover:bg-white/[0.06] transition"
          >
            {data.assessmentTimeline && data.assessmentTimeline.length > 0
              ? `${data.assessmentTimeline.length} snapshot${data.assessmentTimeline.length === 1 ? "" : "s"} →`
              : "Deep Reflection →"}
          </Link>
        </div>

        {data.assessmentTimeline && data.assessmentTimeline.length > 0 ? (
          <div className="h-56 sm:h-72">
            <AssessmentTrajectoryChart data={data.assessmentTimeline} />
          </div>
        ) : (
          <div className="flex h-28 items-center justify-center text-xs text-zinc-500">
            Complete your first Deep Reflection to begin tracking trends over time.
          </div>
        )}
      </div>

      {/* Row 1: Calm vs Tension + Expression */}
      <div
        className={`${
          mobileTab === "trends" ? "grid" : "hidden sm:grid"
        } grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6`}
      >
        <div className="mirror-card rounded-3xl p-4 sm:p-6 space-y-4 sm:space-y-5">
          <div>
            <h2 className="text-sm sm:text-base font-medium text-zinc-100">
              Calm vs. Tension
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Watch your steadiness rise as tension eases
            </p>
          </div>
          <div className="h-56 sm:h-72">
            {data.timeline.length >= 2 ? (
              <CalmVsTensionChart data={data.timeline} />
            ) : (
              <div className="flex h-full items-center justify-center text-center text-xs text-zinc-500 px-6">
                Your wave will appear here after a couple of check-ins.
              </div>
            )}
          </div>
        </div>

        <div className="mirror-card rounded-3xl p-4 sm:p-6 space-y-4 sm:space-y-5">
          <div>
            <h2 className="text-sm sm:text-base font-medium text-zinc-100">
              Expression
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              How steadiness and protective habits move across your notes
            </p>
          </div>
          <div className="h-56 sm:h-72">
            {data.timeline.length >= 2 ? (
              <ExpressionChart data={data.timeline} />
            ) : (
              <div className="flex h-full items-center justify-center text-center text-xs text-zinc-500 px-6">
                Your expression curve will appear after a couple of written or voice reflections.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Row 2: Sleep & Steadiness (only shown when Oura is enabled in Settings) */}
      {ouraEnabled && (
      <div
        className={`${
          mobileTab === "trends" ? "block" : "hidden sm:block"
        } mirror-card rounded-3xl p-4 sm:p-6 space-y-4 sm:space-y-5`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-medium text-zinc-100">
              Sleep &amp; Steadiness
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              How nightly rest moves alongside how steady the next day feels
            </p>
          </div>
          <span className="rounded-full border border-[var(--border-strong)] bg-white/[0.03] px-3.5 py-1 text-xs font-mono text-zinc-400">
            {data.sleepCorrelation.length} matched days
          </span>
        </div>

        <div className="h-80">
          {data.sleepCorrelation.length > 0 ? (
            <OuraCorrelationChart data={data.sleepCorrelation} />
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-zinc-500">
              Import Oura Ring data in Settings to see how sleep and steadiness move together.
            </div>
          )}
        </div>
      </div>
      )}

      {/* Row 3: Moments & Contexts + Where Tension Lands */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
        <div
          className={`${
            mobileTab === "triggers" ? "block" : "hidden sm:block"
          } lg:col-span-7 mirror-card rounded-2xl p-4 sm:p-5 space-y-3.5 sm:space-y-4`}
        >
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">
              Moments &amp; Contexts
            </h2>
            <p className="text-xs text-zinc-500">
              How different parts of your week tend to feel
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {data.tagHeatmap.length > 0 ? (
              data.tagHeatmap.map((item) => {
                const hot = item.avgAnxiety >= 6.5;
                const warm = item.avgAnxiety >= 5 && item.avgAnxiety < 6.5;
                const weatherLabel = hot
                  ? "Tends to feel heavy"
                  : warm
                    ? "Often stirred"
                    : "Mostly steady";
                return (
                  <div
                    key={item.tag}
                    className={`rounded-xl border p-3.5 space-y-2 ${
                      hot
                        ? "border-rose-500/25 bg-rose-500/[0.06]"
                        : warm
                          ? "border-amber-500/25 bg-amber-500/[0.05]"
                          : "border-emerald-500/20 bg-emerald-500/[0.04]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold capitalize text-zinc-100">
                        {item.label}
                      </span>
                      <span className="text-[11px] text-zinc-400">
                        {item.count} {item.count === 1 ? "moment" : "moments"}
                      </span>
                    </div>
                    {showScores ? (
                      <div className="grid grid-cols-3 gap-2 text-[11px] font-mono">
                        <div>
                          <div className="text-[10px] text-zinc-500">Stress</div>
                          <div className={hot ? "text-rose-300" : "text-zinc-200"}>
                            {item.avgAnxiety}/10
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-zinc-500">Defens.</div>
                          <div className="text-zinc-200">{item.avgDefensiveness}</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-zinc-500">Restraint</div>
                          <div className="text-emerald-300">{item.avgRestraint}</div>
                        </div>
                      </div>
                    ) : (
                      <div
                        className={`text-xs ${
                          hot
                            ? "text-rose-200/90"
                            : warm
                              ? "text-amber-200/90"
                              : "text-emerald-200/90"
                        }`}
                      >
                        {weatherLabel}
                      </div>
                    )}
                  </div>
                );
              })
            ) : (
              <div className="sm:col-span-2 flex h-28 items-center justify-center text-xs text-zinc-500">
                Add context tags during a Pulse to see which days feel calmest.
              </div>
            )}
          </div>
        </div>

        {/* Where Tension Lands + Practiced Markers */}
        <div className="lg:col-span-5 space-y-4 sm:space-y-5">
          <div
            className={`${
              mobileTab === "triggers" ? "block" : "hidden sm:block"
            } mirror-card rounded-2xl p-4 sm:p-5 space-y-3`}
          >
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">
                Where tension lands
              </h2>
              <p className="text-xs text-zinc-500">
                Where stress tends to show up in your body
              </p>
            </div>
            <div className="h-44">
              {tensionChartData.length > 0 ? (
                <SomaticTensionBarChart data={tensionChartData} />
              ) : (
                <div className="flex h-full items-center justify-center text-center text-xs text-zinc-500 px-4">
                  Log where tension lands during Mirror to see your body&apos;s patterns over time.
                </div>
              )}
            </div>
          </div>

          <div
            className={`${
              mobileTab === "words" ? "block" : "hidden sm:block"
            } mirror-card rounded-2xl p-4 sm:p-5 space-y-3`}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-zinc-100">
                  Feelings Named Lately
                </h2>
                <p className="text-xs text-zinc-500">
                  Emotional vocabulary you&apos;ve noticed in Pulse check-ins
                </p>
              </div>
              <Link
                href="/check-in"
                className="text-xs text-zinc-400 hover:text-zinc-100 transition whitespace-nowrap shrink-0"
              >
                Check in →
              </Link>
            </div>
            {data.feelingWordCounts && data.feelingWordCounts.length > 0 ? (
              <div className="flex flex-wrap gap-2 pt-1">
                {data.feelingWordCounts.map((item) => (
                  <span
                    key={item.word}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.03] px-3 py-1.5 text-xs text-zinc-200"
                  >
                    <span>{item.word}</span>
                    <span className="text-[11px] text-zinc-500 tabular-nums">
                      {item.count}
                    </span>
                  </span>
                ))}
              </div>
            ) : (
              <div className="flex h-16 items-center justify-center text-center text-xs text-zinc-500">
                Tap optional feeling words during a Pulse to see what shows up most.
              </div>
            )}
          </div>

          <div
            className={`${
              mobileTab === "words" ? "block" : "hidden sm:block"
            } mirror-card rounded-2xl p-4 sm:p-5 space-y-3`}
          >
            <h2 className="text-sm font-semibold text-zinc-100">
              Most Practiced Markers
            </h2>
            <div className="space-y-2">
              {data.mostPracticedMarkers.length > 0 ? (
                data.mostPracticedMarkers.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-start justify-between gap-2.5 text-xs rounded-xl bg-white/[0.02] border border-white/[0.05] px-3 py-2"
                  >
                    <span className="leading-snug text-zinc-200">
                      <span className="font-mono text-zinc-500 mr-1.5">#{m.number}</span>
                      {m.sign}
                    </span>
                    <div className="flex items-center gap-2 shrink-0 pt-0.5">
                      <StatusPill status={m.status} compact />
                      <span className="font-mono text-zinc-400">{m.touches}x</span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="flex h-20 items-center justify-center text-center text-xs text-zinc-500">
                  Markers surfaced in your reflections will appear here.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
