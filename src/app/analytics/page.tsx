"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BODY_REGIONS } from "@/types/mirror";
import { StatusPill } from "@/components/StatusPill";
import { getOuraEnabled, subscribeOuraEnabled } from "@/lib/ouraPreference";
import { isWebMode, webComputeAnalytics } from "@/lib/webStore";
import type { MarkerStatus } from "@/types/mirror";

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

const TOOLTIP_STYLE = {
  backgroundColor: "var(--tooltip-bg)",
  border: "1px solid var(--tooltip-border)",
  borderRadius: "12px",
  fontSize: "12px",
  color: "var(--tooltip-text)",
};

export default function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [ouraEnabled, setOuraEnabled] = useState(false);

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

  const regionLabel = (id: string) =>
    BODY_REGIONS.find((r) => r.id === id)?.label || id;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-7"
    >
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-zinc-50">
          Your Growth Over Time
        </h1>
        <p className="text-sm text-zinc-400 mt-1.5">
          {ouraEnabled
            ? "Private trends from your check-ins, weekly reflections, and sleep data - all computed locally."
            : "Private trends from your check-ins and weekly reflections - all computed locally on your device."}
        </p>
      </div>

      {/* Row 0: Weekly Check-in Trajectory Over Time */}
      <div className="mirror-card rounded-3xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-medium text-zinc-100">
              Weekly Check-in
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              How your 6 skills shift over time
            </p>
          </div>
          <Link
            href="/assessment"
            className="rounded-full border border-[var(--border-strong)] px-3.5 py-1.5 text-xs text-zinc-200 hover:bg-white/[0.06] transition"
          >
            {data.assessmentTimeline && data.assessmentTimeline.length > 0
              ? `${data.assessmentTimeline.length} check-in${data.assessmentTimeline.length === 1 ? "" : "s"} · Check in →`
              : "Weekly Check-in →"}
          </Link>
        </div>

        {data.assessmentTimeline && data.assessmentTimeline.length > 0 ? (
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.assessmentTimeline}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                <XAxis dataKey="label" stroke="var(--text-secondary)" fontSize={12.5} />
                <YAxis domain={[0, 100]} stroke="var(--text-secondary)" fontSize={12.5} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: "12.5px", paddingTop: "8px" }} />
                <Line
                  type="monotone"
                  dataKey="overallScore"
                  name="Overall %"
                  stroke="#a8b19d"
                  strokeWidth={2.4}
                  dot={{ r: 3.5 }}
                />
                <Line
                  type="monotone"
                  dataKey="ownership"
                  name="Ownership"
                  stroke="#cfc4b5"
                  strokeWidth={1.3}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="non_reactive"
                  name="Non-Reactive"
                  stroke="#d9c2a5"
                  strokeWidth={1.3}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="direct_expression"
                  name="Directness"
                  stroke="#a99bb2"
                  strokeWidth={1.3}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="repair"
                  name="Repair"
                  stroke="#b4c0c6"
                  strokeWidth={1.3}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="flex h-28 items-center justify-center text-xs text-zinc-500">
            Complete your first Weekly Check-in to begin tracking trends over time.
          </div>
        )}
      </div>

      {/* Row 1: Calm vs Tension + Expression */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="mirror-card rounded-3xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-medium text-zinc-100">
              Calm vs. Tension
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Watch your steadiness rise as tension eases
            </p>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.timeline}>
                <defs>
                  <linearGradient id="matFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#a8b19d" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#a8b19d" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="reactFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#c88e7f" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#c88e7f" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                <XAxis dataKey="label" stroke="var(--text-secondary)" fontSize={12.5} />
                <YAxis domain={[0, 100]} stroke="var(--text-secondary)" fontSize={12.5} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: "12.5px", paddingTop: "8px" }} />
                <Area
                  type="monotone"
                  dataKey="maturitySignal"
                  name="Maturity Signal"
                  stroke="#a8b19d"
                  strokeWidth={2}
                  fill="url(#matFill)"
                />
                <Area
                  type="monotone"
                  dataKey="reactivity"
                  name="Reactivity Avg"
                  stroke="#c88e7f"
                  strokeWidth={2}
                  fill="url(#reactFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="mirror-card rounded-3xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-medium text-zinc-100">
              Expression
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Defensiveness, hedging, over-explaining, blame-shifting vs. steadiness
            </p>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.timeline}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                <XAxis dataKey="label" stroke="var(--text-secondary)" fontSize={12.5} />
                <YAxis domain={[0, 100]} stroke="var(--text-secondary)" fontSize={12.5} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: "12.5px", paddingTop: "8px" }} />
                <Line type="monotone" dataKey="restraint" name="Restraint" stroke="#a8b19d" strokeWidth={2.2} dot={false} />
                <Line type="monotone" dataKey="overExplaining" name="Over-Explaining" stroke="#c59b7c" strokeWidth={1.6} dot={false} />
                <Line type="monotone" dataKey="defensiveness" name="Defensiveness" stroke="#c88e7f" strokeWidth={1.6} dot={false} />
                <Line type="monotone" dataKey="hedging" name="Hedging" stroke="#d9c2a5" strokeWidth={1.5} dot={false} />
                <Line type="monotone" dataKey="blameShifting" name="Blame-Shifting" stroke="#a99bb2" strokeWidth={1.5} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 2: Sleep & HRV vs Reactivity Correlation (only shown when Oura is enabled in Vault) */}
      {ouraEnabled && (
      <div className="mirror-card rounded-3xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-medium text-zinc-100">
              Oura Sleep &amp; HRV vs. Reactivity Correlation
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Comparing nightly physiological recovery against next-day anxiety &amp; linguistic reactivity
            </p>
          </div>
          <span className="rounded-full border border-[var(--border-strong)] bg-white/[0.03] px-3.5 py-1 text-xs font-mono text-zinc-400">
            {data.sleepCorrelation.length} matched days
          </span>
        </div>

        <div className="h-80">
          {data.sleepCorrelation.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data.sleepCorrelation}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(239,234,225,0.06)" />
                <XAxis dataKey="date" stroke="#8e8376" fontSize={11} />
                <YAxis yAxisId="left" domain={[0, 100]} stroke="#b4c0c6" fontSize={11} />
                <YAxis yAxisId="right" orientation="right" domain={[0, 10]} stroke="#c88e7f" fontSize={11} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Bar
                  yAxisId="left"
                  dataKey="sleepScore"
                  name="Sleep Score"
                  fill="rgba(180, 192, 198, 0.28)"
                  stroke="#b4c0c6"
                  radius={[6, 6, 0, 0]}
                  barSize={24}
                />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="hrvMs"
                  name="HRV (ms)"
                  stroke="#a8b19d"
                  strokeWidth={2}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="anxiety"
                  name="Anxiety (1-10)"
                  stroke="#c88e7f"
                  strokeWidth={2.2}
                />
              </ComposedChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-zinc-500">
              Import Oura Ring CSV/JSON data in Local Vault to see physiological correlations.
            </div>
          )}
        </div>
      </div>
      )}

      {/* Row 3: Trigger/Context Heatmap + Somatic Tension Heatmap */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Context Tag Reactivity Heatmap */}
        <div className="lg:col-span-7 mirror-card rounded-2xl p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">
              Context &amp; Triggers
            </h2>
            <p className="text-xs text-zinc-500">
              Average anxiety, defensiveness, and restraint by passive context tag
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {data.tagHeatmap.length > 0 ? (
              data.tagHeatmap.map((item) => {
                const hot = item.avgAnxiety >= 6.5;
                const warm = item.avgAnxiety >= 5 && item.avgAnxiety < 6.5;
                return (
                  <div
                    key={item.tag}
                    className={`rounded-xl border p-3.5 space-y-2 ${
                      hot
                        ? "border-rose-500/30 bg-rose-500/[0.08]"
                        : warm
                          ? "border-amber-500/25 bg-amber-500/[0.06]"
                          : "border-emerald-500/20 bg-emerald-500/[0.05]"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold capitalize text-zinc-100">
                        {item.label}
                      </span>
                      <span className="font-mono text-[11px] text-zinc-400">
                        {item.count}x
                      </span>
                    </div>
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
                  </div>
                );
              })
            ) : (
              <div className="sm:col-span-2 flex h-28 items-center justify-center text-xs text-zinc-500">
                Add context tags during Daily Pulse to see which days feel calmest.
              </div>
            )}
          </div>
        </div>

        {/* Somatic Body Tension Frequency + Practiced Markers */}
        <div className="lg:col-span-5 space-y-5">
          <div className="mirror-card rounded-2xl p-5 space-y-3">
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">
                Somatic Tension Hotspots
              </h2>
              <p className="text-xs text-zinc-500">
                Where stress consistently lands in your body
              </p>
            </div>
            <div className="h-44">
              {data.tensionHeatmap.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.tensionHeatmap.map((t) => ({
                      ...t,
                      name: regionLabel(t.region),
                    }))}
                    layout="vertical"
                  >
                    <XAxis type="number" hide />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={118}
                      stroke="var(--text-secondary)"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar
                      dataKey="totalIntensity"
                      name="Cumulative Intensity"
                      fill="#c59b7c"
                      radius={[0, 6, 6, 0]}
                      barSize={14}
                    />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center text-center text-xs text-zinc-500 px-4">
                  Log where tension lands during My Reflection to see your body&apos;s patterns over time.
                </div>
              )}
            </div>
          </div>

          <div className="mirror-card rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-zinc-100">
                  Feelings Named Lately
                </h2>
                <p className="text-xs text-zinc-500">
                  Emotional vocabulary you&apos;ve noticed in Daily Pulse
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
                Tap optional feeling words during Daily Pulse to see what shows up most.
              </div>
            )}
          </div>

          <div className="mirror-card rounded-2xl p-5 space-y-3">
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
