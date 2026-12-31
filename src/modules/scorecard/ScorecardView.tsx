"use client";

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { radialGlow } from "@/lib/glow";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Check,
  ChevronDown,
  ClipboardCheck,
  Copy,
  Feather,
  FileSearch,
  FileText,
  MessageCircle,
  Plus,
  PlusCircle,
  Sparkles,
} from "lucide-react";

const CalmRadarChart = dynamic(
  () => import("@/components/CalmCharts").then((m) => m.CalmRadarChart),
  {
    ssr: false,
    loading: () => <div className="h-full w-full rounded-3xl mirror-shimmer" />,
  }
);
const CalmSparklineChart = dynamic(
  () => import("@/components/CalmCharts").then((m) => m.CalmSparklineChart),
  {
    ssr: false,
    loading: () => <div className="h-full w-full rounded-2xl mirror-shimmer" />,
  }
);
import { SpeakButton } from "@/components/SpeakButton";
import { getPersonalNames, subscribePersonalNames } from "@/lib/appSpace";
import { isTodayEntry } from "@/lib/dateUtils";
import { EASE_PEACE, EASE_SILK } from "@/lib/motion";
import { openWelcomeTour } from "@/lib/onboarding";
import {
  getWorkspacePrefs,
  subscribeWorkspacePrefs,
  updateWorkspacePrefs,
} from "@/lib/workspacePrefs";
import { sfx } from "@/lib/sfx";
import { showCalmToast } from "@/lib/toastStore";
import {
  isWebMode,
  webComputeAnalytics,
  webListCheckIns,
  webListEpiphanies,
  webListPractice,
  webListSoftSpots,
  webListWins,
} from "@/lib/webStore";
import {
  buildGentleEchoPool,
  checkWarmReturnState,
  computeGentlePresence,
  isEchoDismissedToday,
} from "@/lib/gentlePresence";
import {
  ArchetypeIcon,
  getArchetypeIconToneClass,
} from "@/components/ArchetypeIcons";
import { GentleEchoCard, WeeklyRhythmStrip } from "@/components/GentlePresence";
import { DimensionIcon } from "@/components/SemanticIcons";

const ArchetypeGuideModal = dynamic(
  () =>
    import("@/components/ArchetypeGuideModal").then(
      (m) => m.ArchetypeGuideModal
    ),
  { ssr: false }
);
const LensesGrid = dynamic(
  () => import("@/components/LensesGrid").then((m) => m.LensesGrid),
  {
    ssr: false,
    loading: () => <div className="h-48 w-full rounded-3xl mirror-shimmer" />,
  }
);
import { TermTooltip } from "@/components/TermTooltip";
import { WinSticker } from "@/components/WinStickers";
import type {
  CheckInRecord,
  EpiphanyRecord,
  SmallWinRecord,
  SoftSpotRecord,
} from "@/types/mirror";
import { getArchetypeGuide } from "@/modules/assessment/archetypes";
import {
  computeEmotionalMaturityAge,
  evaluateAssessment,
} from "@/modules/assessment/scoring";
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

interface ScorecardCacheSnapshot {
  attempts: AssessmentAttempt[];
  analytics: AnalyticsSnapshot | null;
  practiceSessions: PracticeSessionRecord[];
  recentCheckIns: CheckInRecord[];
  wins: SmallWinRecord[];
  epiphanies: EpiphanyRecord[];
  softSpots: SoftSpotRecord[];
}

let scorecardMemoryCache: ScorecardCacheSnapshot | null = null;

/** Soft, organic circular maturity ring */
function MaturityRing({ score, compact = false }: { score: number; compact?: boolean }) {
  const size = compact ? 88 : 128;
  const stroke = compact ? 5.5 : 6.5;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.min(100, Math.max(0, score)) / 100) * circumference;

  return (
    <div
      style={{ width: size, height: size }}
      className="relative flex items-center justify-center shrink-0"
    >
      <svg width={size} height={size} className="-rotate-90 overflow-visible">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--border-strong)"
          strokeWidth={stroke}
          opacity={0.45}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--theme-accent)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.95, ease: EASE_PEACE }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span
          className={`font-serif-soft text-zinc-50 leading-none tabular-nums ${
            compact ? "text-[1.7rem]" : "text-4xl"
          }`}
        >
          {score}
          <span className={compact ? "text-xs text-zinc-500" : "text-lg text-zinc-500"}>
            %
          </span>
        </span>
      </div>
    </div>
  );
}

function formatWarmUpdatedLabel(iso?: string): string {
  if (!iso) return "Starting point";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return `Updated ${iso.slice(0, 10)}`;
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startThen = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((startToday - startThen) / 86_400_000);
  if (diffDays === 0) return "Updated today";
  if (diffDays === 1) return "Updated yesterday";
  const formatted = d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return `Updated ${formatted}`;
}

function getTimeOfDayGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export function ScorecardView() {
  const [attempts, setAttempts] = useState<AssessmentAttempt[]>(
    () => scorecardMemoryCache?.attempts ?? []
  );
  const [analytics, setAnalytics] = useState<AnalyticsSnapshot | null>(
    () => scorecardMemoryCache?.analytics ?? null
  );
  const [practiceSessions, setPracticeSessions] = useState<PracticeSessionRecord[]>(
    () => scorecardMemoryCache?.practiceSessions ?? []
  );
  const [recentCheckIns, setRecentCheckIns] = useState<CheckInRecord[]>(
    () => scorecardMemoryCache?.recentCheckIns ?? []
  );
  const [wins, setWins] = useState<SmallWinRecord[]>(
    () => scorecardMemoryCache?.wins ?? []
  );
  const [epiphanies, setEpiphanies] = useState<EpiphanyRecord[]>(
    () => scorecardMemoryCache?.epiphanies ?? []
  );
  const [softSpots, setSoftSpots] = useState<SoftSpotRecord[]>(
    () => scorecardMemoryCache?.softSpots ?? []
  );
  const [selectedDim, setSelectedDim] = useState<DimensionId | null>(null);
  const [myName, setMyName] = useState("");
  const [greeting, setGreeting] = useState("");
  const [isWarmReturn, setIsWarmReturn] = useState(false);
  const [echoDismissedToday, setEchoDismissedToday] = useState(false);
  const [showDeepLenses, setShowDeepLenses] = useState(false);
  const [showMobileRadar, setShowMobileRadar] = useState(false);
  const [archetypeModalOpen, setArchetypeModalOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showScores, setShowScores] = useState(false);
  const [therapyCopied, setTherapyCopied] = useState(false);
  const [loading, setLoading] = useState(() => scorecardMemoryCache === null);

  useEffect(() => {
    let cancelled = false;
    setMyName(getPersonalNames().myName);
    setShowScores(getWorkspacePrefs().showScores);
    setGreeting(getTimeOfDayGreeting());
    setIsWarmReturn(checkWarmReturnState());
    setEchoDismissedToday(isEchoDismissedToday());
    const unsubNames = subscribePersonalNames((n) => setMyName(n.myName));
    const unsubPrefs = subscribeWorkspacePrefs((p) => setShowScores(p.showScores));

    const applySnapshot = (snap: ScorecardCacheSnapshot) => {
      scorecardMemoryCache = snap;
      setAttempts(snap.attempts);
      setAnalytics(snap.analytics);
      setPracticeSessions(snap.practiceSessions);
      setRecentCheckIns(snap.recentCheckIns);
      setWins(snap.wins);
      setEpiphanies(snap.epiphanies);
      setSoftSpots(snap.softSpots);
    };

    if (isWebMode()) {
      loadAssessmentAttempts()
        .then((att) => {
          if (cancelled) return;
          applySnapshot({
            attempts: att,
            analytics: webComputeAnalytics(),
            practiceSessions: webListPractice(),
            recentCheckIns: webListCheckIns(60),
            wins: webListWins(),
            epiphanies: webListEpiphanies(),
            softSpots: webListSoftSpots(),
          });
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
      return () => {
        cancelled = true;
        unsubNames();
        unsubPrefs();
      };
    }

    Promise.all([
      loadAssessmentAttempts(),
      fetch("/api/analytics").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/practice").then((r) => (r.ok ? r.json() : { sessions: [] })),
      fetch("/api/check-ins?limit=60").then((r) => (r.ok ? r.json() : { checkIns: [] })),
      fetch("/api/wins").then((r) => (r.ok ? r.json() : { wins: [] })),
      fetch("/api/epiphanies").then((r) => (r.ok ? r.json() : { epiphanies: [] })),
      fetch("/api/soft-spots").then((r) => (r.ok ? r.json() : { softSpots: [] })),
    ])
      .then(([att, aData, pData, cData, wData, eData, sData]) => {
        if (cancelled) return;
        applySnapshot({
          attempts: att,
          analytics: aData,
          practiceSessions: pData.sessions || [],
          recentCheckIns: cData?.checkIns || [],
          wins: wData?.wins || [],
          epiphanies: eData?.epiphanies || [],
          softSpots: sData?.softSpots || [],
        });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      unsubNames();
      unsubPrefs();
    };
  }, []);

  const latestWin = wins[0] ?? null;

  const presence = useMemo(
    () =>
      computeGentlePresence({
        checkIns: recentCheckIns,
        wins,
        epiphanies,
        attempts,
        practiceSessions,
      }),
    [recentCheckIns, wins, epiphanies, attempts, practiceSessions]
  );

  const echoPool = useMemo(() => {
    const raw = buildGentleEchoPool(wins, epiphanies);
    if (!latestWin) return raw;
    return raw.filter((item) => item.id !== `win-${latestWin.id}`);
  }, [wins, epiphanies, latestWin]);

  const latestAttempt = attempts[0] ?? null;
  const previousAttempt = attempts[1] ?? null;

  const evaluation = useMemo(() => {
    if (latestAttempt) return evaluateAssessment(latestAttempt.answers);
    return null;
  }, [latestAttempt]);

  const copyScript = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text.replace(/^"|"$/g, ""));
      setCopiedId(id);
      sfx.tick(580);
      showCalmToast({
        message: "Script copied",
        tone: "sage",
        durationMs: 2200,
      });
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      showCalmToast({
        message: "Could not access clipboard",
        tone: "amber",
        durationMs: 2800,
      });
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="h-32 rounded-3xl mirror-shimmer" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="h-16 rounded-2xl mirror-shimmer" />
          <div className="h-16 rounded-2xl mirror-shimmer" />
        </div>
        <div className="h-72 rounded-3xl mirror-shimmer" />
      </div>
    );
  }

  const todayPulses = recentCheckIns.filter((c) => isTodayEntry(c.entryDate));
  const latestTodayPulse = todayPulses[0] ?? null;
  const firstTodayPulse = todayPulses[todayPulses.length - 1] ?? null;
  const pulseLoggedToday = todayPulses.length > 0;

  const personalMomentsCount = recentCheckIns.length + practiceSessions.length;
  const medallionCount =
    personalMomentsCount > 0 ? personalMomentsCount : presence.totalDaysPresent;
  const medallionLabel =
    personalMomentsCount > 0
      ? personalMomentsCount === 1
        ? "moment"
        : "moments"
      : presence.totalDaysPresent === 1
        ? "day"
        : "days";
  const medallionRatio = Math.min(1, medallionCount / 7);
  const medallionR = 36;
  const medallionCirc = 2 * Math.PI * medallionR;
  const medallionArc = medallionRatio * medallionCirc;

  const latestSevenCheckIns = recentCheckIns.slice(0, 7).reverse();
  const recentMoodDots = Array.from({ length: 7 }, (_, idx) => {
    const entry = latestSevenCheckIns[idx];
    if (!entry) {
      return {
        filled: false,
        cls: "border border-[var(--border-strong)] bg-transparent opacity-70",
      };
    }
    const score = entry.moodScore ?? 6;
    if (score >= 7) return { filled: true, cls: "bg-emerald-400/80" };
    if (score >= 5) return { filled: true, cls: "bg-amber-300/80" };
    return { filled: true, cls: "bg-cyan-300/75" };
  });

  const sisterFooter = (
    <footer className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4 pb-1 text-[12.5px] text-zinc-500">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <span>Saved privately on this device.</span>
        <span aria-hidden className="text-zinc-600">·</span>
        <Link
          href="/privacy"
          onClick={() => sfx.tick(500)}
          className="hover:text-zinc-200 transition"
        >
          Privacy
        </Link>
        <span aria-hidden className="text-zinc-600">·</span>
        <Link
          href="/terms"
          onClick={() => sfx.tick(500)}
          className="hover:text-zinc-200 transition"
        >
          Terms
        </Link>
      </div>
      <div className="flex flex-wrap items-center gap-5">
        <Link
          href="/emotional-age"
          onClick={() => sfx.tick(500)}
          className="hover:text-zinc-200 transition"
        >
          Maturity Map
        </Link>
        <Link
          href="/us"
          onClick={() => sfx.tick(500)}
          className="hover:text-zinc-200 transition"
        >
          LoveOurselves
        </Link>
      </div>
    </footer>
  );

  // Warm, inviting first-run starting path when the user hasn't completed a Self-Check yet
  if (!evaluation) {
    return (
      <div className="w-full mx-auto flex flex-col min-h-[calc(100dvh-9rem)] lg:min-h-[calc(100dvh-4.75rem)] gap-7 sm:gap-9">
        <div className="space-y-6 sm:space-y-7">
        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 sm:gap-6 pb-5 sm:pb-6 border-b border-[var(--border-subtle)]">
          <div className="flex flex-row items-center gap-4 sm:gap-5 min-w-0">
            {/* Hero Medallion: Circular dotted ring matching MyMori 88px scale */}
            <div className="relative flex h-[74px] w-[74px] sm:h-[88px] sm:w-[88px] items-center justify-center shrink-0">
              <motion.div
                aria-hidden
                animate={{ scale: [0.95, 1.04, 0.95], opacity: [0.38, 0.72, 0.38] }}
                transition={{ duration: 4.8, repeat: Infinity, ease: "easeInOut" }}
                style={{
                  background: radialGlow("153,167,141", 0.3),
                }}
                className="pointer-events-none absolute -inset-2 rounded-full"
              />
              <svg
                viewBox="0 0 104 104"
                className="h-full w-full -rotate-90 overflow-visible"
                aria-hidden
              >
                <circle
                  cx={52}
                  cy={52}
                  r={46}
                  fill="none"
                  stroke="var(--border-strong)"
                  strokeWidth={3.5}
                  strokeDasharray="4 6"
                  opacity={0.75}
                />
                {medallionCount > 0 && (
                  <>
                    <circle
                      cx={52}
                      cy={52}
                      r={medallionR}
                      fill="none"
                      stroke="var(--border-subtle)"
                      strokeWidth={3.2}
                    />
                    <circle
                      cx={52}
                      cy={52}
                      r={medallionR}
                      fill="none"
                      stroke="var(--theme-accent)"
                      strokeWidth={3.6}
                      strokeLinecap="round"
                      strokeDasharray={`${Math.max(10, medallionArc)} ${medallionCirc}`}
                    />
                  </>
                )}
              </svg>
              {medallionCount > 0 ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-serif-soft text-[19px] sm:text-[24px] leading-none text-zinc-50 tabular-nums">
                    {medallionCount}
                  </span>
                  <span className="mt-0.5 text-[10px] sm:text-[11px] leading-none text-zinc-400">
                    {medallionLabel}
                  </span>
                </div>
              ) : (
                <Sparkles
                  strokeWidth={1.6}
                  className="absolute h-4.5 w-4.5 sm:h-5 sm:w-5 text-emerald-300/90"
                />
              )}
            </div>

            <div className="space-y-1.5 min-w-0">
              <div className="text-[12.5px] font-medium text-zinc-500">Summary</div>
              <h1 className="font-serif-soft font-medium text-[32px] sm:text-[44px] text-zinc-50 leading-[1.08] tracking-[-0.015em]">
                {greeting
                  ? myName
                    ? `${greeting}, ${myName}`
                    : `${greeting}`
                  : myName
                    ? `Welcome back, ${myName}`
                    : "Welcome to your quiet space"}
              </h1>
              <p className="hidden sm:block text-[14.5px] sm:text-[15px] text-zinc-400 max-w-xl leading-[1.5]">
                {isWarmReturn && !presence.presentToday
                  ? "Good to see you again. No catching up needed - start right where today finds you."
                  : "Start wherever feels easiest today. Everything stays 100% private on your device."}
              </p>
              {presence.totalDaysPresent > 0 && (
                <div className="hidden sm:block pt-1">
                  <WeeklyRhythmStrip presence={presence} />
                </div>
              )}
            </div>
          </div>

          <p className="sm:hidden text-[15px] text-zinc-400 leading-[1.5]">
            {isWarmReturn && !presence.presentToday
              ? "Good to see you again. No catching up needed - start right where today finds you."
              : "Start wherever feels easiest today. Everything stays 100% private on your device."}
          </p>

          <div className="flex items-center gap-2 shrink-0">
            {presence.totalDaysPresent > 0 && (
              <div className="sm:hidden">
                <WeeklyRhythmStrip presence={presence} />
              </div>
            )}
            <button
              type="button"
              onClick={() => openWelcomeTour()}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.06] px-4 text-[13px] font-medium text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
            >
              30s tour
            </button>
          </div>
        </section>

        {/* Warm 3-Step Starting Rhythm (Promoted #1 Primary Card + 2 Calm Visual-Forward Cards) */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
          {/* Card 1 (#1 Recommended Action): Text Scenarios */}
          <div className="group mirror-card rounded-[20px] border-[var(--border-strong)] p-6 transition flex flex-col justify-between gap-5 sm:min-h-[252px]">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-300">
                  <MessageCircle strokeWidth={1.6} className="h-[18px] w-[18px]" />
                </div>
                <span className="rounded-full bg-emerald-500/12 text-emerald-300 px-3 py-1 text-[12px] font-medium">
                  {practiceSessions.length > 0
                    ? `${practiceSessions.length} rehearsed`
                    : "45s · Start here"}
                </span>
              </div>
              <div className="space-y-1.5">
                <h2 className="font-serif-soft text-[23px] sm:text-[24px] leading-tight text-zinc-100">
                  Text Scenarios
                </h2>
                <p className="text-[14px] text-zinc-400 leading-[1.5]">
                  Rehearse calm, honest replies to real texts.
                </p>
              </div>
            </div>

            <Link
              href="/practice"
              onClick={() => sfx.tick(560)}
              className="inline-flex min-h-[46px] sm:min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white active:scale-[0.99] px-5 text-[14.5px] font-medium transition"
            >
              <span>Practice a scenario</span>
              <ArrowRight strokeWidth={1.6} className="h-4 w-4" />
            </Link>
          </div>

          {/* Card 2: Quick Check-in with minimalist recent mood dots */}
          <Link
            href="/check-in"
            onClick={() => sfx.tick(540)}
            className="group mirror-card rounded-[20px] p-6 hover:border-[var(--border-strong)] transition flex flex-col justify-between gap-5 sm:min-h-[252px]"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-500/12 text-amber-200">
                  <PlusCircle strokeWidth={1.6} className="h-[18px] w-[18px]" />
                </div>
                {pulseLoggedToday ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 text-emerald-300 px-3 py-1 text-[12px] font-medium">
                    <Check strokeWidth={1.8} className="h-3.5 w-3.5" /> {todayPulses.length} today
                  </span>
                ) : (
                  <span className="rounded-full bg-amber-500/12 text-amber-200 px-3 py-1 text-[12px] font-medium">
                    2 taps
                  </span>
                )}
              </div>
              <div className="space-y-1.5">
                <h2 className="font-serif-soft text-[23px] sm:text-[24px] leading-tight text-zinc-100 group-hover:text-zinc-50">
                  Quick Check-in
                </h2>
                <p className="text-[14px] text-zinc-400 leading-[1.5]">
                  Notice how you feel in seconds.
                </p>
              </div>

              {/* Minimalist 7-dot mood pulse strip */}
              <div
                aria-hidden="true"
                className="flex items-center gap-2 pt-1"
              >
                {recentCheckIns.length > 0
                  ? recentMoodDots.map((dot, idx) => (
                      <span
                        key={idx}
                        className={`h-2.5 w-2.5 rounded-full transition-colors ${dot.cls}`}
                      />
                    ))
                  : [0, 1, 2, 3, 4, 5, 6].map((idx) => (
                      <span
                        key={idx}
                        className={`h-2.5 w-2.5 rounded-full ${
                          idx === 6
                            ? "bg-amber-300/80"
                            : "border border-[var(--border-strong)] opacity-70"
                        }`}
                      />
                    ))}
              </div>
            </div>

            <span
              className={`inline-flex items-center gap-1.5 text-[14px] font-medium ${
                pulseLoggedToday
                  ? "text-emerald-300/90 group-hover:text-emerald-200"
                  : "text-zinc-300 group-hover:text-zinc-50"
              }`}
            >
              {pulseLoggedToday ? (
                <>
                  <Check strokeWidth={1.6} className="h-4 w-4" /> Check in again
                </>
              ) : (
                "Check in"
              )}{" "}
              <ArrowRight strokeWidth={1.6} className="h-4 w-4 group-hover:translate-x-0.5 transition-transform" />
            </span>
          </Link>

          {/* Card 3: Deep Reflection with minimalist 6-segment skill balance bar */}
          <Link
            href="/assessment"
            onClick={() => sfx.tick(520)}
            className="group mirror-card rounded-[20px] p-6 hover:border-[var(--border-strong)] transition flex flex-col justify-between gap-5 sm:min-h-[252px]"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/[0.06] text-zinc-200">
                  <ClipboardCheck strokeWidth={1.6} className="h-[18px] w-[18px]" />
                </div>
                <span className="rounded-full bg-white/[0.06] text-zinc-300 px-3 py-1 text-[12px] font-medium">
                  ~2 min
                </span>
              </div>
              <div className="space-y-1.5">
                <h2 className="font-serif-soft text-[23px] sm:text-[24px] leading-tight text-zinc-100 group-hover:text-zinc-50">
                  Deep Reflection
                </h2>
                <p className="text-[14px] text-zinc-400 leading-[1.5]">
                  Map your 6 everyday emotional skills.
                </p>
              </div>

              {/* Minimalist 6-segment skill balance bar preview (theme-adaptive across Light & Dark) */}
              <div
                aria-hidden="true"
                className="flex items-center gap-1.5 pt-1"
              >
                {[
                  "bg-emerald-400/70",
                  "bg-emerald-400/50",
                  "bg-[var(--border-strong)]",
                  "bg-amber-400/60",
                  "bg-[var(--border-strong)]",
                  "bg-emerald-400/45",
                ].map((tone, idx) => (
                  <span
                    key={idx}
                    className={`h-2 flex-1 rounded-full ${tone}`}
                  />
                ))}
              </div>
            </div>

            <span className="inline-flex items-center gap-1.5 text-[14px] text-zinc-300 group-hover:text-zinc-50 font-medium">
              Begin <ArrowRight strokeWidth={1.6} className="h-4 w-4 group-hover:translate-x-0.5 transition-transform" />
            </span>
          </Link>
        </section>

        {/* Quiet Draft Check Doorway */}
        <div className="flex items-center justify-center sm:justify-start">
          <Link
            href="/talk?tab=draft"
            onClick={() => sfx.tick(520)}
            className="inline-flex items-center gap-2 text-[14px] text-zinc-400 hover:text-zinc-100 transition py-0.5"
          >
            <FileSearch strokeWidth={1.6} className="h-4 w-4 text-emerald-300/80" />
            <span>Or check a tricky text before you send it</span>
            <ArrowRight strokeWidth={1.6} className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Gentle Echo - Quiet personal memory if the user has logged past wins or epiphanies */}
        {echoPool.length > 0 && (
          <GentleEchoCard
            pool={echoPool}
            initiallyDismissed={echoDismissedToday}
          />
        )}

        {/* Quiet preview of the 6 everyday skills */}
        <section className="space-y-3 pt-2">
          <div className="text-[13.5px] text-zinc-500">
            6 everyday skills you can practice at your own pace
          </div>
          <div className="flex flex-wrap gap-2.5">
            {ASSESSMENT_DIMENSIONS.map((dim) => (
              <div
                key={dim.id}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] px-4 py-2 text-[14px] text-zinc-200 hover:border-[var(--border-strong)] hover:bg-white/[0.04] transition"
              >
                <DimensionIcon dimension={dim.id} className="h-4 w-4 text-zinc-400" />
                <TermTooltip title={dim.label} definition={DIMENSION_TOOLTIPS[dim.id]}>
                  <span>{dim.shortLabel}</span>
                </TermTooltip>
              </div>
            ))}
          </div>
        </section>
        </div>

        {/* Quiet Sister Footer */}
        {sisterFooter}
      </div>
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

  const emotionalAge = computeEmotionalMaturityAge(evaluation.overallScore);
  const updatedLabel = formatWarmUpdatedLabel(latestAttempt?.createdAt);
  const archetypeGuide = getArchetypeGuide(evaluation.archetype.name);

  const handleCopyTherapySummary = async () => {
    const recent = recentCheckIns.slice(0, 7);
    const recentWinLines = wins
      .slice(0, 5)
      .map((w) => `- ${w.title}${w.note ? `: ${w.note}` : ""}`)
      .join("\n");
    const softSpotLines = softSpots
      .slice(0, 5)
      .map(
        (s) =>
          `- ${s.title}${s.gentleAnchor ? ` (anchor: ${s.gentleAnchor})` : ""}`
      )
      .join("\n");
    const practiceLines = practiceSessions
      .slice(0, 5)
      .map(
        (p) =>
          `- ${p.scenarioTitle} (${p.groundedChoices}/${p.totalSteps} calm${p.feeling ? `, felt ${p.feeling}` : ""})`
      )
      .join("\n");
    const dimLines = evaluation.dimensions
      .map((d) => `- ${d.label}: ${getDimensionBand(d.percent).label}`)
      .join("\n");
    const feelingSummary =
      recent.length > 0
        ? recent
            .map((c) => {
              const steadiness =
                typeof c.moodScore === "number"
                  ? c.moodScore
                  : Math.max(1, 10 - c.anxietyScore);
              const words = (c.feelingWords || []).join(", ");
              const label = words
                ? `${words} (steadiness ${steadiness}/10)`
                : `steadiness ${steadiness}/10`;
              return `- ${c.entryDate}: ${label}${c.journalText ? ` - "${c.journalText.slice(0, 120)}"` : ""}`;
            })
            .join("\n")
        : "- No recent check-ins logged yet.";

    const md = [
      `# Therapy Session Summary (${new Date().toLocaleDateString()})`,
      `Generated privately on-device from LoveMyself (not a clinical diagnosis).`,
      ``,
      `## Current Reflection`,
      `- Pattern style: ${evaluation.archetype.name}`,
      `- Active focus areas: ${evaluation.focusHeadline}`,
      ``,
      `## Skill Snapshot`,
      dimLines,
      softSpotLines ? `\n## Active Patterns / Soft Spots\n${softSpotLines}` : "",
      practiceLines ? `\n## Recent Scenarios Practiced\n${practiceLines}` : "",
      ``,
      `## Recent Check-ins (Last ${recent.length})`,
      feelingSummary,
      recentWinLines ? `\n## Recent Small Wins\n${recentWinLines}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    try {
      await navigator.clipboard.writeText(md);
      setTherapyCopied(true);
      sfx.chime();
      showCalmToast({
        message: "Therapy summary copied to clipboard",
        tone: "sage",
        durationMs: 2800,
      });
      setTimeout(() => setTherapyCopied(false), 2600);
    } catch {
      // Fallback: download as Markdown file
      const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `lovemyself-therapy-summary-${new Date().toISOString().slice(0, 10)}.md`;
      a.click();
      URL.revokeObjectURL(url);
      setTherapyCopied(true);
      sfx.chime();
      showCalmToast({
        message: "Therapy summary downloaded (.md)",
        tone: "sage",
        durationMs: 2800,
      });
      setTimeout(() => setTherapyCopied(false), 2600);
    }
  };

  return (
    <div className="w-full mx-auto space-y-6 sm:space-y-9">
      {/* 1. WARM ARRIVAL + SERENE HERO */}
      <div className="space-y-4 sm:space-y-6 pb-5 sm:pb-7 border-b border-[var(--border-subtle)]">
        {(greeting || presence.totalDaysPresent > 0) && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-3">
              {greeting ? (
                <p className="font-serif-soft font-medium text-[32px] sm:text-[44px] text-zinc-50 tracking-[-0.015em] leading-[1.08] min-w-0">
                  {myName ? `${greeting}, ${myName}.` : `${greeting}.`}
                </p>
              ) : (
                <span />
              )}

              {presence.totalDaysPresent > 0 && (
                <WeeklyRhythmStrip presence={presence} />
              )}
            </div>
            {isWarmReturn && !presence.presentToday && (
              <p className="text-[14.5px] sm:text-[15px] text-zinc-400">
                Good to see you again. No catching up needed - start right where today finds you.
              </p>
            )}
          </div>
        )}

        {/* MOBILE HERO (< sm): Spacious, Uncluttered Sanctuary Card + 1 Clean Action Row */}
        <section className="sm:hidden space-y-4">
          <div className="mirror-card rounded-3xl px-5 py-4.5 flex items-center gap-4">
            {showScores && (
              <button
                type="button"
                onClick={() => {
                  sfx.tick(540);
                  setArchetypeModalOpen(true);
                }}
                aria-label={`View maturity scale (${evaluation.overallScore}%)`}
                className="shrink-0 cursor-pointer focus:outline-none active:scale-[0.98] transition-transform"
              >
                <MaturityRing score={evaluation.overallScore} compact />
              </button>
            )}

            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-zinc-500">
                {showScores && (
                  <>
                    <Link
                      href="/emotional-age"
                      onClick={() => sfx.tick(540)}
                      className="text-zinc-400 underline decoration-dotted underline-offset-[3px] decoration-zinc-500/70 hover:text-zinc-100 transition"
                    >
                      Age {emotionalAge.display}
                    </Link>
                    <span aria-hidden className="text-zinc-600">·</span>
                  </>
                )}
                <span>{updatedLabel}</span>
              </div>

              <h1 className="font-serif-soft text-[1.6rem] text-zinc-50 leading-snug">
                <button
                  type="button"
                  onClick={() => {
                    sfx.tick(540);
                    setArchetypeModalOpen(true);
                  }}
                  className="inline-flex items-center gap-2 text-left text-zinc-50 active:opacity-80 transition cursor-pointer focus:outline-none"
                >
                  <ArchetypeIcon
                    name={evaluation.archetype.name}
                    className={`h-6 w-6 ${getArchetypeIconToneClass(evaluation.archetype.name)}`}
                  />
                  <span>{evaluation.archetype.name}</span>
                </button>
              </h1>

              <div className="text-xs text-zinc-400">
                Focus · <span className="text-zinc-200">{evaluation.focusHeadline}</span>
              </div>
            </div>
          </div>

          {/* One calm primary row - unmistakable #1 CTA */}
          <div className="grid grid-cols-2 gap-2.5">
            <Link
              href="/check-in"
              onClick={() => sfx.tick(560)}
              className={
                pulseLoggedToday
                  ? "inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.025] text-zinc-200 active:scale-[0.99] px-4 text-[15px] font-medium transition"
                  : "inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 active:scale-[0.99] px-4 text-[15px] font-medium transition"
              }
            >
              <Plus strokeWidth={1.6} className="h-4 w-4" />
              <span>Check in</span>
            </Link>
            <Link
              href="/practice"
              onClick={() => sfx.tick(540)}
              className={
                pulseLoggedToday
                  ? "inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 active:scale-[0.99] px-4 text-[15px] font-medium transition"
                  : "inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.025] text-zinc-200 active:scale-[0.99] px-4 text-[15px] font-medium transition"
              }
            >
              Scenarios
            </Link>
          </div>

          {/* Whisper-quiet secondary text links (no extra bordered pills) */}
          <div className="flex items-center justify-center gap-3 pt-0.5 text-xs text-zinc-400">
            <Link
              href="/talk?tab=draft"
              onClick={() => sfx.tick(540)}
              className="inline-flex items-center gap-1.5 hover:text-zinc-100 transition py-1"
            >
              <FileSearch className="h-3.5 w-3.5 text-emerald-300/80" />
              <span>Check a draft</span>
            </Link>
            <span aria-hidden className="text-zinc-600">·</span>
            <Link
              href="/assessment"
              onClick={() => sfx.tick(520)}
              className="hover:text-zinc-100 transition py-1"
            >
              Deep reflection
            </Link>
          </div>
        </section>

        {/* DESKTOP HERO (sm+) */}
        <section className="hidden sm:flex flex-row flex-wrap items-center justify-between gap-6">
          <div className="flex flex-row items-center gap-6 min-w-0">
            {showScores && <MaturityRing score={evaluation.overallScore} />}

            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-zinc-500">
                <span>
                  {!greeting && myName ? `${myName} · ` : ""}
                  {updatedLabel}
                </span>
                {showScores && (
                  <>
                    <span aria-hidden>·</span>
                    <TermTooltip
                      title={`Emotional Maturity Age (${emotionalAge.display})`}
                      definition={`${emotionalAge.tooltip} Tap to see how each emotional age shows up in everyday moments.`}
                    >
                      <Link
                        href="/emotional-age"
                        onClick={() => sfx.tick(540)}
                        className="text-zinc-400 hover:text-zinc-100 transition"
                      >
                        Emotional age {emotionalAge.display}
                      </Link>
                    </TermTooltip>
                  </>
                )}
              </div>
              <h1 className="text-[34px] text-zinc-50 leading-tight">
                <TermTooltip
                  title={
                    archetypeGuide
                      ? archetypeGuide.name
                      : evaluation.archetype.name
                  }
                  definition={archetypeGuide?.summary || evaluation.archetype.tagline}
                  cue="Click to see all 7 growth styles & example behaviors"
                  className="decoration-zinc-600/60 hover:decoration-zinc-300"
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      sfx.tick(540);
                      setArchetypeModalOpen(true);
                    }}
                    className="inline-flex items-center gap-2.5 text-left text-zinc-50 hover:text-white transition-colors cursor-pointer focus:outline-none"
                  >
                    <ArchetypeIcon
                      name={evaluation.archetype.name}
                      className={`h-7 w-7 ${getArchetypeIconToneClass(evaluation.archetype.name)}`}
                    />
                    <span>{evaluation.archetype.name}</span>
                  </button>
                </TermTooltip>
              </h1>
              <div className="text-[0.95rem] text-zinc-400">
                Focus · <span className="text-zinc-200">{evaluation.focusHeadline}</span>
              </div>
            </div>
          </div>

          {/* Uncluttered primary actions (1 unmistakable #1 CTA + 1 quiet secondary) */}
          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              href="/check-in"
              onClick={() => sfx.tick(560)}
              title={
                pulseLoggedToday
                  ? "Log another quick Pulse anytime today"
                  : "Log a quick 2-tap Pulse"
              }
              className={
                pulseLoggedToday
                  ? "inline-flex min-h-[46px] items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.03] text-zinc-200 px-5 text-[15px] font-medium hover:bg-white/[0.07] hover:text-zinc-50 transition"
                  : "inline-flex min-h-[46px] items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 px-6 text-[15px] font-medium hover:bg-white transition"
              }
            >
              <Plus strokeWidth={1.6} className="h-4 w-4" /> Check in
            </Link>
            <Link
              href="/practice"
              onClick={() => sfx.tick(540)}
              className={
                pulseLoggedToday
                  ? "inline-flex min-h-[46px] items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 px-6 text-[15px] font-medium hover:bg-white transition"
                  : "inline-flex min-h-[46px] items-center gap-1.5 rounded-full border border-[var(--border-strong)] px-5 text-[15px] font-medium text-zinc-200 hover:text-zinc-50 hover:bg-white/[0.04] transition"
              }
            >
              Scenarios
            </Link>
          </div>
        </section>
      </div>

      {/* 1.5 QUIET DAILY ANCHOR - Today's Wave (only if logged) + Latest Small Win (zero duplicate Pulse CTA) */}
      <section
        className={`grid grid-cols-1 ${
          pulseLoggedToday ? "sm:grid-cols-2" : ""
        } gap-3 sm:gap-4 sm:-mt-3`}
      >
        {pulseLoggedToday && (
          <Link
            href="/check-in"
            onClick={() => sfx.tick(520)}
            className="group mirror-card rounded-2xl px-4 py-3.5 sm:px-5 sm:py-4 hover:border-[var(--border-strong)] transition flex items-center justify-between gap-3.5 sm:gap-4"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="flex h-11 w-11 items-center justify-center rounded-full shrink-0 bg-emerald-500/15 text-emerald-300">
                <Check strokeWidth={1.6} className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0 space-y-0.5">
                <div className="text-[15px] font-medium text-zinc-100">
                  {todayPulses.length >= 2
                    ? `${todayPulses.length} pulses today`
                    : "1 pulse today"}
                </div>
                <div className="text-[14px] text-zinc-400 truncate">
                  {(() => {
                    const moodWord = (m: number | null | undefined) => {
                      if (m == null) return "Noticed";
                      if (m >= 8) return "Grounded";
                      if (m >= 6) return "Steady";
                      if (m >= 5) return "Mixed";
                      if (m >= 3) return "Stirred";
                      return "Heavy";
                    };
                    if (showScores) {
                      return todayPulses.length >= 2 && firstTodayPulse && latestTodayPulse
                        ? `Steadiness ${firstTodayPulse.moodScore ?? "-"} → ${latestTodayPulse.moodScore ?? "-"}/10 · Today's wave`
                        : `Steadiness ${latestTodayPulse?.moodScore ?? "-"}/10 · Check in anytime`;
                    }
                    if (todayPulses.length >= 2 && firstTodayPulse && latestTodayPulse) {
                      const firstW = moodWord(firstTodayPulse.moodScore);
                      const lastW = moodWord(latestTodayPulse.moodScore);
                      return firstW === lastW
                        ? `Feeling ${lastW.toLowerCase()} · Today's wave`
                        : `${firstW} → ${lastW} · Today's wave`;
                    }
                    return `Feeling ${moodWord(latestTodayPulse?.moodScore).toLowerCase()} · Check in anytime`;
                  })()}
                </div>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-zinc-500 group-hover:text-zinc-200 group-hover:translate-x-0.5 transition shrink-0" />
          </Link>
        )}

        <Link
          href="/wins"
          onClick={() => sfx.tick(520)}
          className="group mirror-card rounded-2xl px-4 py-3.5 sm:px-5 sm:py-4 hover:border-[var(--border-strong)] transition flex items-center justify-between gap-3.5 sm:gap-4"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-amber-400/12 shrink-0">
              {latestWin ? (
                <WinSticker id={latestWin.sticker} className="h-7 w-7" />
              ) : (
                <Feather strokeWidth={1.6} className="h-4.5 w-4.5 text-amber-300" />
              )}
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="text-[15px] font-medium text-zinc-100">
                {latestWin ? "Latest small win" : "My small wins"}
              </div>
              <div className="text-[14px] text-zinc-400 truncate">
                {latestWin
                  ? latestWin.title
                  : "Save one tiny moment you're proud of today"}
              </div>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-zinc-500 group-hover:text-zinc-200 group-hover:translate-x-0.5 transition shrink-0" />
        </Link>
      </section>

      {/* 2. VISUAL CORE - 6-Axis Radar + Clean Hairline Bars (On mobile, radar is opt-in to avoid duplicating the 6 bars) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
        {/* Mobile toggle to reveal optional Radar Chart */}
        <div className="lg:hidden flex items-center justify-between">
          <span className="text-xs uppercase tracking-[0.14em] text-zinc-500">
            6 Core Strengths
          </span>
          <button
            type="button"
            onClick={() => {
              setShowMobileRadar((v) => !v);
              sfx.tick(500);
            }}
            className="text-xs text-zinc-400 hover:text-zinc-100 transition cursor-pointer py-1 px-2 rounded-full border border-[var(--border-subtle)] bg-white/[0.02]"
          >
            {showMobileRadar ? "Hide radar" : "Show radar"}
          </button>
        </div>

        {/* Visual Radar */}
        <div
          className={`${
            showMobileRadar ? "block" : "hidden"
          } lg:block lg:col-span-5 h-64 sm:h-72 lg:h-80`}
        >
          <CalmRadarChart
            data={radarData}
            angleKey="dimension"
            showPrevious={Boolean(previousAttempt)}
            hideNumericValues={!showScores}
          />
        </div>

        {/* 6 Crisp Scannable Bars - Respects "Show numbers" preference so default view stays gentle */}
        <div className="lg:col-span-7 space-y-4">
          {evaluation.dimensions.map((dim, dimIdx) => {
            const band = getDimensionBand(dim.percent);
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
                <div className="flex items-center justify-between text-[0.94rem]">
                  <span className="flex items-center gap-2.5 text-zinc-200 group-hover:text-zinc-50 transition">
                    <span
                      className={`inline-flex h-6.5 w-6.5 items-center justify-center rounded-full ${
                        dim.percent >= 75
                          ? "bg-emerald-500/12 text-emerald-400"
                          : dim.percent >= 60
                            ? "bg-white/[0.06] text-zinc-300"
                            : dim.percent >= 42
                              ? "bg-amber-500/12 text-amber-300"
                              : "bg-cyan-500/12 text-cyan-300"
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
                  <span className="text-xs sm:text-sm text-zinc-400 tabular-nums">
                    {showScores ? `${dim.percent}%` : band.label}
                  </span>
                </div>
                <div className="h-[5px] w-full overflow-hidden rounded-full bg-white/[0.06]">
                  <motion.div
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: Math.min(1, Math.max(0, dim.percent / 100)) }}
                    transition={{
                      duration: 0.78,
                      delay: 0.08 + dimIdx * 0.055,
                      ease: EASE_PEACE,
                    }}
                    style={{ transformOrigin: "left" }}
                    className={`h-full w-full rounded-full ${band.barClass}`}
                  />
                </div>
                <AnimatePresence initial={false}>
                  {expanded && (
                    <motion.p
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.34, ease: EASE_SILK }}
                      className="overflow-hidden text-sm text-zinc-400 pt-0.5 leading-relaxed"
                    >
                      {getDimensionCue(dim.dimension, dim.percent)}
                    </motion.p>
                  )}
                </AnimatePresence>
              </button>
            );
          })}

          {!activeDimDetail && (
            <div className="text-xs text-zinc-500 pt-1">
              Tap any strength for a gentle cue
            </div>
          )}
        </div>
      </section>

      {/* 3. ONE CALM FOCUS + GROWTH CURVE (Balanced 2-Column Visual Pair) */}
      <section className="grid grid-cols-1 md:grid-cols-12 gap-8 border-t border-[var(--border-subtle)] pt-10">
        {/* Single Focus Script (replaces 8 noisy cards) */}
        <div className="md:col-span-6 rounded-3xl mirror-card p-6 sm:p-7 flex flex-col justify-between space-y-5">
          <div className="space-y-3.5">
            <div className="flex items-center justify-between text-sm text-zinc-500">
              <span>This Week&apos;s Focus</span>
              <span className="text-amber-300">
                {evaluation.lowestDimensions[0].shortLabel}
              </span>
            </div>

            <div className="font-serif-soft text-[22px] sm:text-[24px] text-zinc-100 leading-snug">
              {evaluation.patterns[0].title}
            </div>

            <p className="text-[15px] text-zinc-300 leading-[1.58] border-l-2 border-emerald-400/50 pl-4 py-0.5">
              {evaluation.playbook[0].script}
            </p>
          </div>

          <div className="flex items-center justify-between pt-2 text-sm">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => copyScript("focus", evaluation.playbook[0].script)}
                className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
              >
                {copiedId === "focus" ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-400" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" /> Copy
                  </>
                )}
              </button>
              <SpeakButton
                text={evaluation.playbook[0].script.replace(/^"|"$/g, "")}
                variant="ghost"
                title="Listen to script"
              />
            </div>

            <Link
              href="/practice"
              onClick={() => sfx.tick(560)}
              className="inline-flex items-center gap-1.5 text-zinc-200 hover:text-zinc-50 transition"
            >
              Practice <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {/* Soft Growth Sparkline */}
        <div className="md:col-span-6 rounded-3xl mirror-card p-6 sm:p-7 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between text-sm">
            <span className="text-zinc-500">Over Time</span>
            <Link
              href="/insights?tab=trends"
              className="text-zinc-400 hover:text-zinc-100 inline-flex items-center gap-1 transition"
            >
              Trends <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="h-36 w-full">
            {timelineData.length > 0 ? (
              <CalmSparklineChart
                data={timelineData}
                gradientId="softTrendGrad"
                seriesName={showScores ? "Maturity %" : "Steadiness"}
                hideNumericValues={!showScores}
              />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-zinc-500">
                Your growth curve will appear after your first check-in.
              </div>
            )}
          </div>

          <div className="flex items-center gap-4 text-xs text-zinc-500">
            <span>{analytics?.summary.totalCheckIns ?? 0} notes</span>
            <span>·</span>
            <span>{practiceSessions.length} practiced</span>
          </div>
        </div>
      </section>

      {/* 3.5 GENTLE ECHO - Quiet personal memory from earlier */}
      {echoPool.length > 0 && (
        <GentleEchoCard
          pool={echoPool}
          initiallyDismissed={echoDismissedToday}
        />
      )}

      {/* 4. QUIET EXPANDABLE DRAWER: 14 Lenses + Scripts + Quiet Session Utilities */}
      <section className="border-t border-[var(--border-subtle)] pt-6 space-y-4">
        <button
          type="button"
          onClick={() => {
            setShowDeepLenses((v) => !v);
            sfx.tick(520);
          }}
          className="flex w-full items-center justify-between py-2 text-left group cursor-pointer"
        >
          <div className="flex flex-wrap items-center gap-3.5">
            <span className="text-base text-zinc-200 group-hover:text-zinc-50 transition">
              14 Lenses &amp; Scripts
            </span>
            {/* Visual dot summary - zero clutter */}
            <span className="inline-flex items-center gap-3 text-xs text-zinc-400">
              <span className="inline-flex items-center gap-1.5" title="Steady strengths">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                {strongFrameworksCount}
              </span>
              <span className="inline-flex items-center gap-1.5" title="Finding rhythm">
                <span className="h-2 w-2 rounded-full bg-amber-300" />
                {moderateFrameworksCount}
              </span>
              <span className="inline-flex items-center gap-1.5" title="Growing edges">
                <span className="h-2 w-2 rounded-full bg-rose-300" />
                {growthFrameworksCount}
              </span>
            </span>
          </div>

          <span className="inline-flex items-center gap-1.5 text-sm text-zinc-400 group-hover:text-zinc-100 transition">
            <span>{showDeepLenses ? "Hide" : "Expand"}</span>
            <ChevronDown
              className={`h-4 w-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                showDeepLenses ? "rotate-180" : "rotate-0"
              }`}
            />
          </span>
        </button>

        <AnimatePresence>
          {showDeepLenses && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.44, ease: EASE_PEACE }}
              className="overflow-hidden -mx-1.5 px-1.5 pb-1"
            >
              <div className="pt-4 space-y-8">
                {/* 14 Lenses - Visual-Forward Plain-English Cards linking to /lenses/[id] */}
                <LensesGrid frameworks={evaluation.frameworks} />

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

        {/* Quiet pre-session & reflection utility row (out of the daily hero's way) */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]/70 text-xs text-zinc-500">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <button
              type="button"
              onClick={() => void handleCopyTherapySummary()}
              title="Copy a private Markdown summary of recent pulses, patterns, and wins to bring to therapy"
              className="inline-flex items-center gap-1.5 hover:text-zinc-200 transition py-1 cursor-pointer"
            >
              {therapyCopied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-300" />
                  <span className="text-emerald-300">Therapy summary copied</span>
                </>
              ) : (
                <>
                  <FileText className="h-3.5 w-3.5 text-zinc-400" />
                  <span>Copy therapy summary</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                sfx.tick(520);
                updateWorkspacePrefs({ showScores: !showScores });
              }}
              className="hover:text-zinc-200 transition py-1 cursor-pointer"
            >
              {showScores ? "Hide numbers" : "Show numbers"}
            </button>
          </div>

          <Link
            href="/assessment"
            onClick={() => sfx.tick(520)}
            className="inline-flex items-center gap-1 hover:text-zinc-200 transition py-1"
          >
            <span>Retake deep reflection</span>
            <ArrowRight strokeWidth={1.6} className="h-3 w-3" />
          </Link>
        </div>
      </section>

      {/* Quiet Sister Footer */}
      {sisterFooter}

      {archetypeModalOpen && (
        <ArchetypeGuideModal
          open={archetypeModalOpen}
          onClose={() => setArchetypeModalOpen(false)}
          currentArchetypeName={evaluation.archetype.name}
        />
      )}
    </div>
  );
}
