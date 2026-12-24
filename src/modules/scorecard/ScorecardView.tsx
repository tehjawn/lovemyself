"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Plus,
  Volume2,
} from "lucide-react";
import {
  Area,
  AreaChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from "recharts";
import { audioSanctuary } from "@/lib/audioController";
import { sfx } from "@/lib/sfx";
import { isWebMode, webComputeAnalytics, webListPractice } from "@/lib/webStore";
import { DimensionIcon, FrameworkIcon } from "@/components/SemanticIcons";
import { TermTooltip } from "@/components/TermTooltip";
import { evaluateAssessment } from "@/modules/assessment/scoring";
import {
  DIMENSION_TOOLTIPS,
  getDimensionBand,
  getDimensionCue,
} from "@/modules/assessment/frameworks";
import { ASSESSMENT_DIMENSIONS } from "@/modules/assessment/questions";
import { loadAssessmentAttempts } from "@/modules/assessment/storage";
import type {
  AssessmentAttempt,
  DimensionId,
} from "@/modules/assessment/types";
import type { PracticeSessionRecord } from "@/modules/practice/types";

interface AnalyticsSnapshot {
  summary: {
    totalCheckIns: number;
    avgSleepScore: number;
    avgHrvMs: number;
  };
  timeline: { label: string; maturitySignal: number }[];
}

/** Soft, organic circular maturity ring */
function MaturityRing({
  score,
  delta,
}: {
  score: number;
  delta: number | null;
}) {
  const size = 126;
  const stroke = 6.5;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.min(100, Math.max(0, score)) / 100) * circumference;

  return (
    <div className="relative flex h-[126px] w-[126px] items-center justify-center shrink-0">
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--border-strong)"
          strokeWidth={stroke}
          opacity={0.45}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#99a78d"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-serif-soft text-4xl text-zinc-50 leading-none">
          {score}
          <span className="text-lg text-zinc-500">%</span>
        </span>
        {delta !== null && delta !== 0 && (
          <span
            className={`text-[10px] mt-1 font-medium ${
              delta > 0 ? "text-emerald-400" : "text-rose-400"
            }`}
          >
            {delta > 0 ? `+${delta}%` : `${delta}%`}
          </span>
        )}
      </div>
    </div>
  );
}

export function ScorecardView() {
  const [attempts, setAttempts] = useState<AssessmentAttempt[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsSnapshot | null>(null);
  const [practiceSessions, setPracticeSessions] = useState<PracticeSessionRecord[]>([]);
  const [selectedDim, setSelectedDim] = useState<DimensionId | null>(null);
  const [showDeepLenses, setShowDeepLenses] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (isWebMode()) {
      loadAssessmentAttempts()
        .then((att) => {
          setAttempts(att);
          setAnalytics(webComputeAnalytics());
          setPracticeSessions(webListPractice());
        })
        .finally(() => setLoading(false));
      return;
    }

    Promise.all([
      loadAssessmentAttempts(),
      fetch("/api/analytics").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/practice").then((r) => (r.ok ? r.json() : { sessions: [] })),
    ])
      .then(([att, aData, pData]) => {
        setAttempts(att);
        setAnalytics(aData);
        setPracticeSessions(pData.sessions || []);
      })
      .finally(() => setLoading(false));
  }, []);

  const latestAttempt = attempts[0] ?? null;
  const previousAttempt = attempts[1] ?? null;

  const evaluation = useMemo(() => {
    if (latestAttempt) return evaluateAssessment(latestAttempt.answers);
    return null;
  }, [latestAttempt]);

  const overallDelta =
    latestAttempt && previousAttempt
      ? latestAttempt.overallScore - previousAttempt.overallScore
      : null;

  const copyScript = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text.replace(/^"|"$/g, ""));
      setCopiedId(id);
      sfx.tick(580);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore
    }
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto space-y-8 animate-pulse">
        <div className="h-28 rounded-3xl bg-white/[0.03]" />
        <div className="h-64 rounded-3xl bg-white/[0.03]" />
      </div>
    );
  }

  // Honest, serene empty state when the user has not completed a Weekly Quiz yet
  if (!evaluation) {
    const emptyRadar = ASSESSMENT_DIMENSIONS.map((d) => ({
      dimension: d.shortLabel,
      score: 0,
    }));

    return (
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="max-w-5xl mx-auto space-y-12"
      >
        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 pb-8 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-6">
            <div className="relative flex h-28 w-28 items-center justify-center shrink-0">
              <svg width={112} height={112} className="-rotate-90">
                <circle
                  cx={56}
                  cy={56}
                  r={53}
                  fill="none"
                  stroke="var(--border-strong)"
                  strokeWidth={5}
                  strokeDasharray="4 6"
                  opacity={0.7}
                />
              </svg>
              <span className="absolute font-serif-soft text-2xl text-zinc-500"> - </span>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs text-zinc-500">Emotional Maturity Scorecard</div>
              <h1 className="text-2xl sm:text-3xl text-zinc-50 leading-tight">
                Begin your baseline
              </h1>
              <p className="text-sm text-zinc-400 max-w-md">
                Take a calm 4-minute Weekly Quiz to see your strengths, growth areas, and
                everyday scripts.
              </p>
              <p className="text-[11px] text-zinc-500 pt-1">
                100% private - everything you enter stays only on your device.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              href="/assessment"
              onClick={() => sfx.tick(580)}
              className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 px-5 py-2.5 text-xs font-medium hover:bg-white transition"
            >
              Take Weekly Quiz <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/check-in"
              onClick={() => sfx.tick(520)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] px-4 py-2.5 text-xs text-zinc-300 hover:text-zinc-50 hover:bg-white/[0.04] transition"
            >
              <Plus className="h-3.5 w-3.5" /> Daily Pulse
            </Link>
          </div>
        </section>

        {/* Preview of the 6 dimensions waiting to be filled */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center opacity-75">
          <div className="lg:col-span-5 h-60">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart
                data={emptyRadar}
                cx="50%"
                cy="50%"
                outerRadius="64%"
                margin={{ top: 8, right: 24, bottom: 8, left: 24 }}
              >
                <PolarGrid stroke="var(--border-strong)" strokeOpacity={0.55} />
                <PolarAngleAxis
                  dataKey="dimension"
                  tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                />
                <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
              </RadarChart>
            </ResponsiveContainer>
          </div>

          <div className="lg:col-span-7 space-y-4">
            {ASSESSMENT_DIMENSIONS.map((dim) => (
              <div key={dim.id} className="space-y-2">
                <div className="flex items-center justify-between text-xs text-zinc-500">
                  <span className="inline-flex items-center gap-2">
                    <DimensionIcon dimension={dim.id} className="h-3.5 w-3.5 text-zinc-500" />
                    <TermTooltip title={dim.label} definition={DIMENSION_TOOLTIPS[dim.id]}>
                      <span>{dim.shortLabel}</span>
                    </TermTooltip>
                  </span>
                  <span> - </span>
                </div>
                <div className="h-[5px] w-full rounded-full bg-white/[0.06]" />
              </div>
            ))}
          </div>
        </section>
      </motion.div>
    );
  }

  const radarData = evaluation.dimensions.map((d) => ({
    dimension: d.shortLabel,
    score: d.percent,
    previous: previousAttempt ? previousAttempt.dimensionScores[d.dimension] ?? null : null,
  }));

  const timelineData =
    attempts.length >= 2
      ? [...attempts].reverse().map((a, i) => ({
          label: `#${i + 1}`,
          score: a.overallScore,
        }))
      : (analytics?.timeline || []).map((t) => ({
          label: t.label,
          score: t.maturitySignal,
        }));

  const activeDimDetail = selectedDim
    ? evaluation.dimensions.find((d) => d.dimension === selectedDim)
    : null;

  const strongFrameworksCount = evaluation.frameworks.filter(
    (f) => f.status === "strong"
  ).length;
  const moderateFrameworksCount = evaluation.frameworks.filter(
    (f) => f.status === "moderate"
  ).length;
  const growthFrameworksCount = evaluation.frameworks.filter(
    (f) => f.status === "growth"
  ).length;

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="max-w-5xl mx-auto space-y-12"
    >
      {/* 1. SERENE HERO - Visual Ring + Soft Serif Archetype + 2 Calm CTAs */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 pb-8 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-6">
          <MaturityRing score={evaluation.overallScore} delta={overallDelta} />

          <div className="space-y-1.5">
            <div className="text-xs text-zinc-500">
              {latestAttempt
                ? `Updated ${latestAttempt.createdAt.slice(0, 10)}`
                : "Starter baseline"}
            </div>
            <h1 className="text-2xl sm:text-3xl text-zinc-50 leading-tight">
              {evaluation.archetype.name}
            </h1>
            <div className="text-sm text-zinc-400">
              Focus · <span className="text-zinc-200">{evaluation.focusHeadline}</span>
            </div>
          </div>
        </div>

        {/* Just 2 uncluttered actions */}
        <div className="flex items-center gap-2.5 shrink-0">
          <Link
            href="/check-in"
            onClick={() => sfx.tick(560)}
            className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 px-5 py-2.5 text-xs font-medium hover:bg-white transition"
          >
            <Plus className="h-3.5 w-3.5" /> Daily Pulse
          </Link>
          <Link
            href="/assessment"
            onClick={() => sfx.tick(540)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] px-4 py-2.5 text-xs text-zinc-300 hover:text-zinc-50 hover:bg-white/[0.04] transition"
          >
            {latestAttempt ? "Retake Quiz" : "Weekly Quiz"}
          </Link>
        </div>
      </section>

      {/* 2. VISUAL CORE - 6-Axis Radar + Clean Hairline Bars (Minimal Words!) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        {/* Visual Radar */}
        <div className="lg:col-span-5 h-72 sm:h-80">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart
              data={radarData}
              cx="50%"
              cy="50%"
              outerRadius="68%"
              margin={{ top: 10, right: 28, bottom: 10, left: 28 }}
            >
              <PolarGrid stroke="var(--border-strong)" strokeOpacity={0.55} />
              <PolarAngleAxis
                dataKey="dimension"
                tick={{ fill: "var(--text-secondary)", fontSize: 12.5 }}
              />
              <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "var(--tooltip-bg)",
                  border: "1px solid var(--tooltip-border)",
                  borderRadius: "12px",
                  fontSize: "12px",
                  color: "var(--tooltip-text)",
                }}
              />
              {previousAttempt && (
                <Radar
                  name="Previous"
                  dataKey="previous"
                  stroke="#9a9085"
                  strokeDasharray="3 3"
                  fill="#9a9085"
                  fillOpacity={0.08}
                />
              )}
              <Radar
                name="Current"
                dataKey="score"
                stroke="#99a78d"
                strokeWidth={1.8}
                fill="#99a78d"
                fillOpacity={0.24}
              />
            </RadarChart>
          </ResponsiveContainer>
        </div>

        {/* 6 Crisp Scannable Bars - Tap any bar to peek its 1-line cue */}
        <div className="lg:col-span-7 space-y-4">
          {evaluation.dimensions.map((dim) => {
            const band = getDimensionBand(dim.percent);
            const prev = previousAttempt?.dimensionScores[dim.dimension];
            const delta = prev !== undefined ? dim.percent - prev : null;
            const expanded = selectedDim === dim.dimension;

            return (
              <button
                key={dim.dimension}
                type="button"
                onClick={() => {
                  setSelectedDim(expanded ? null : dim.dimension);
                  sfx.tick(520);
                }}
                className="w-full text-left group space-y-2 cursor-pointer"
              >
                <div className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2.5 text-zinc-200 group-hover:text-zinc-50 transition">
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full ${
                        dim.percent >= 75
                          ? "bg-emerald-500/12 text-emerald-400"
                          : dim.percent >= 55
                            ? "bg-white/[0.06] text-zinc-300"
                            : "bg-amber-500/12 text-amber-300"
                      }`}
                    >
                      <DimensionIcon dimension={dim.dimension} className="h-3.5 w-3.5" />
                    </span>
                    <TermTooltip
                      title={dim.label}
                      definition={DIMENSION_TOOLTIPS[dim.dimension]}
                    >
                      <span>{dim.shortLabel}</span>
                    </TermTooltip>
                  </span>
                  <div className="flex items-center gap-2">
                    {delta !== null && delta !== 0 && (
                      <span
                        className={`text-xs ${
                          delta > 0 ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {delta > 0 ? `+${delta}%` : `${delta}%`}
                      </span>
                    )}
                    <span className="text-zinc-400 tabular-nums">{dim.percent}%</span>
                  </div>
                </div>
                <div className="h-[6px] w-full overflow-hidden rounded-full bg-white/[0.06]">
                  <div
                    style={{ width: `${dim.percent}%` }}
                    className={`h-full rounded-full ${band.barClass} transition-all duration-500`}
                  />
                </div>
                {expanded && (
                  <p className="text-xs text-zinc-500 pt-0.5">
                    {getDimensionCue(dim.dimension, dim.percent)}
                  </p>
                )}
              </button>
            );
          })}

          {!activeDimDetail && (
            <div className="text-[11px] text-zinc-600 pt-1">
              Tap any dimension for a quick cue
            </div>
          )}
        </div>
      </section>

      {/* 3. ONE CALM FOCUS + GROWTH CURVE (Balanced 2-Column Visual Pair) */}
      <section className="grid grid-cols-1 md:grid-cols-12 gap-8 border-t border-[var(--border-subtle)] pt-10">
        {/* Single Focus Script (replaces 8 noisy cards) */}
        <div className="md:col-span-6 rounded-3xl mirror-card p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-zinc-500">
              <span>This Week&apos;s Focus</span>
              <span className="text-amber-300">
                {evaluation.lowestDimensions[0].shortLabel}
              </span>
            </div>

            <div className="font-serif-soft text-lg text-zinc-100 leading-snug">
              {evaluation.patterns[0].title}
            </div>

            <p className="text-sm text-zinc-300 leading-relaxed border-l-2 border-emerald-400/50 pl-3.5 py-0.5">
              {evaluation.playbook[0].script}
            </p>
          </div>

          <div className="flex items-center justify-between pt-2 text-xs">
            <div className="flex items-center gap-3.5">
              <button
                type="button"
                onClick={() => copyScript("focus", evaluation.playbook[0].script)}
                className="inline-flex items-center gap-1.5 text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
              >
                {copiedId === "focus" ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" /> Copy
                  </>
                )}
              </button>
              {!isWebMode() && (
                <button
                  type="button"
                  onClick={() =>
                    audioSanctuary.speak(
                      evaluation.playbook[0].script.replace(/^"|"$/g, ""),
                      { force: true }
                    )
                  }
                  className="inline-flex items-center gap-1 text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
                  title="Listen to script"
                >
                  <Volume2 className="h-3.5 w-3.5" /> Listen
                </button>
              )}
            </div>

            <Link
              href="/practice"
              onClick={() => sfx.tick(560)}
              className="inline-flex items-center gap-1 text-zinc-200 hover:text-zinc-50 transition"
            >
              Practice rep <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {/* Soft Growth Sparkline */}
        <div className="md:col-span-6 rounded-3xl mirror-card p-6 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between text-xs">
            <span className="text-zinc-500">Over Time</span>
            <Link
              href="/insights"
              className="text-zinc-400 hover:text-zinc-100 inline-flex items-center gap-1 transition"
            >
              Trends <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          <div className="h-32 w-full">
            {timelineData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={timelineData}>
                  <defs>
                    <linearGradient id="softTrendGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#99a78d" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#99a78d" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <XAxis
                    dataKey="label"
                    stroke="var(--text-muted)"
                    fontSize={10}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--tooltip-bg)",
                      border: "1px solid var(--tooltip-border)",
                      borderRadius: "10px",
                      fontSize: "12px",
                      color: "var(--tooltip-text)",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="score"
                    name="Maturity %"
                    stroke="#99a78d"
                    strokeWidth={2}
                    fill="url(#softTrendGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-zinc-600">
                Your growth curve will appear after your first check-in or quiz.
              </div>
            )}
          </div>

          <div className="flex items-center gap-4 text-[11px] text-zinc-500">
            <span>{analytics?.summary.totalCheckIns ?? 0} logs</span>
            <span>·</span>
            <span>{practiceSessions.length} reps</span>
            {analytics?.summary.avgSleepScore ? (
              <>
                <span>·</span>
                <span>Sleep {analytics.summary.avgSleepScore}</span>
              </>
            ) : null}
          </div>
        </div>
      </section>

      {/* 4. QUIET EXPANDABLE DRAWER: 14 Clinical Frameworks + Full Playbook */}
      <section className="border-t border-[var(--border-subtle)] pt-6">
        <button
          type="button"
          onClick={() => {
            setShowDeepLenses((v) => !v);
            sfx.tick(520);
          }}
          className="flex w-full items-center justify-between py-2 text-left group cursor-pointer"
        >
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-zinc-300 group-hover:text-zinc-100 transition">
              14 Psychological Lenses &amp; Scripts
            </span>
            {/* Visual dot summary - zero clutter */}
            <span className="inline-flex items-center gap-2 text-[11px] text-zinc-500">
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                {strongFrameworksCount}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-zinc-400" />
                {moderateFrameworksCount}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                {growthFrameworksCount}
              </span>
            </span>
          </div>

          <span className="inline-flex items-center gap-1 text-xs text-zinc-500 group-hover:text-zinc-200 transition">
            {showDeepLenses ? (
              <>
                Hide <ChevronUp className="h-3.5 w-3.5" />
              </>
            ) : (
              <>
                Expand <ChevronDown className="h-3.5 w-3.5" />
              </>
            )}
          </span>
        </button>

        <AnimatePresence>
          {showDeepLenses && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="pt-6 space-y-8">
                {/* 14 Lenses - Subtle Meaningful Icons + Dotted-Underline Hover Tooltips */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-6 gap-y-4">
                  {evaluation.frameworks.map((fw) => (
                    <div key={fw.id} className="space-y-1">
                      <div className="flex items-center gap-2 text-xs text-zinc-200">
                        <span
                          className={`inline-flex h-5 w-5 items-center justify-center rounded-full shrink-0 ${
                            fw.status === "strong"
                              ? "bg-emerald-500/12 text-emerald-400"
                              : fw.status === "moderate"
                                ? "bg-white/[0.06] text-zinc-400"
                                : "bg-amber-500/12 text-amber-300"
                          }`}
                        >
                          <FrameworkIcon id={fw.id} className="h-3 w-3" />
                        </span>
                        <TermTooltip title={fw.name} definition={fw.tooltip}>
                          <span>{fw.name}</span>
                        </TermTooltip>
                      </div>
                      <div className="text-[11px] text-zinc-500 pl-7">
                        {fw.signal}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Full 4-Script Playbook */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-[var(--border-subtle)] pt-6">
                  {evaluation.playbook.map((item) => (
                    <div key={item.id} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs text-zinc-500">
                        <span>{item.situation}</span>
                        <button
                          type="button"
                          onClick={() => copyScript(item.id, item.script)}
                          className="text-zinc-500 hover:text-zinc-200 cursor-pointer"
                          title="Copy"
                        >
                          {copiedId === item.id ? (
                            <Check className="h-3 w-3 text-emerald-400" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                      </div>
                      <p className="text-xs text-zinc-200 leading-relaxed border-l border-emerald-400/40 pl-3">
                        {item.script}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    </motion.div>
  );
}
