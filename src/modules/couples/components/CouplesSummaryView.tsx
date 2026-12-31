"use client";

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Check,
  ClipboardCheck,
  Copy,
  HeartHandshake,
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
import {
  ArchetypeIcon,
  getArchetypeIconToneClass,
} from "@/components/ArchetypeIcons";
import { OurselvesVennMark } from "@/components/BrandSpaceSwitcher";
import { TermTooltip } from "@/components/TermTooltip";
import { WinSticker } from "@/components/WinStickers";
import {
  formatPartnerLabels,
  getPersonalNames,
  isOurselvesHidden,
  speakerDisplayName,
  subscribeActiveCouplesSpaceId,
  subscribeOurselvesHidden,
  subscribePersonalNames,
  type PersonalNames,
} from "@/lib/appSpace";
import {
  getWorkspacePrefs,
  subscribeWorkspacePrefs,
  updateWorkspacePrefs,
} from "@/lib/workspacePrefs";
import { SpeakButton } from "@/components/SpeakButton";
import {
  createCouplesSpace,
  loadCouplesData,
  syncPersonalNamesEverywhere,
} from "@/lib/couplesStore";
import { isTodayEntry } from "@/lib/dateUtils";
import { sfx } from "@/lib/sfx";
import { getDimensionBand } from "@/modules/assessment/frameworks";
import {
  COUPLES_PILLARS,
  evaluateCouplesCheckIn,
  getPillarBarClass,
  type CouplesPillarId,
} from "@/modules/couples/pillars";
import type { CouplesDataBundle } from "@/modules/couples/types";

function formatWarmCouplesUpdated(iso?: string): string {
  if (!iso) return "Updated recently";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Updated recently";
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) return "Updated today";
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (
    d.getFullYear() === y.getFullYear() &&
    d.getMonth() === y.getMonth() &&
    d.getDate() === y.getDate()
  ) {
    return "Updated yesterday";
  }
  return `Updated ${d.toLocaleDateString(undefined, { month: "short", day: "numeric" })}`;
}

function connectionWordForScore(score: number): string {
  if (score >= 5) return "Close";
  if (score === 4) return "Warm";
  if (score === 3) return "Steady";
  if (score === 2) return "Tender";
  return "Distant";
}

function HarmonyRing({ score, delta }: { score: number; delta: number | null }) {
  const size = 126;
  const stroke = 6.5;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.min(100, Math.max(0, score)) / 100) * circumference;

  return (
    <div className="relative flex h-[126px] w-[126px] items-center justify-center shrink-0">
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
        {delta !== null && delta > 0 && (
          <span className="text-[10px] mt-1 font-medium text-emerald-400">+{delta}%</span>
        )}
      </div>
    </div>
  );
}

let couplesSummaryMemoryCache: CouplesDataBundle | null = null;

export function CouplesSummaryView() {
  const [bundle, setBundle] = useState<CouplesDataBundle | null>(
    () => couplesSummaryMemoryCache
  );
  const [names, setNames] = useState<PersonalNames>({ myName: "", partnerName: "" });
  const [draftMe, setDraftMe] = useState("");
  const [draftPartner, setDraftPartner] = useState("");
  const [editingNames, setEditingNames] = useState(false);
  const [selectedPillar, setSelectedPillar] = useState<CouplesPillarId | null>(null);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(() => couplesSummaryMemoryCache === null);
  const [hidden, setHidden] = useState(false);
  const [newPartnerName, setNewPartnerName] = useState("");
  const [startingChapter, setStartingChapter] = useState(false);
  const [showScores, setShowScores] = useState(false);
  const [showMobileRadar, setShowMobileRadar] = useState(false);

  useEffect(() => {
    const initial = getPersonalNames();
    setNames(initial);
    setDraftMe(initial.myName);
    setDraftPartner(initial.partnerName);
    setHidden(isOurselvesHidden());
    setShowScores(getWorkspacePrefs().showScores);
    const unsubNames = subscribePersonalNames((n) => {
      setNames(n);
      setDraftMe(n.myName);
      setDraftPartner(n.partnerName);
    });
    const unsubHidden = subscribeOurselvesHidden(setHidden);
    const unsubPrefs = subscribeWorkspacePrefs(() => {
      setShowScores(getWorkspacePrefs().showScores);
    });
    const refresh = () => {
      loadCouplesData()
        .then((data) => {
          couplesSummaryMemoryCache = data;
          setBundle(data);
        })
        .finally(() => setLoading(false));
    };
    refresh();
    const unsubSpaceId = subscribeActiveCouplesSpaceId(() => {
      refresh();
    });

    return () => {
      unsubNames();
      unsubHidden();
      unsubPrefs();
      unsubSpaceId();
    };
  }, []);

  const labels = formatPartnerLabels(names);
  const latestAssessment = bundle?.assessments[0] ?? null;
  const previousAssessment = bundle?.assessments[1] ?? null;

  const evaluation = useMemo(() => {
    if (!latestAssessment) return null;
    return evaluateCouplesCheckIn(latestAssessment.answers);
  }, [latestAssessment]);

  const handleSaveInlineNames = async (e: React.FormEvent) => {
    e.preventDefault();
    await syncPersonalNamesEverywhere({ myName: draftMe, partnerName: draftPartner });
    setEditingNames(false);
    sfx.chime();
  };

  const copyScript = async (script: string) => {
    try {
      await navigator.clipboard.writeText(script.replace(/^"|"$/g, ""));
      setCopied(true);
      sfx.tick(580);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleStartFreshChapter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (startingChapter) return;
    setStartingChapter(true);
    try {
      const state = await createCouplesSpace({
        partnerName: newPartnerName.trim(),
        makeActive: true,
      });
      couplesSummaryMemoryCache = state.bundle;
      setBundle(state.bundle);
      setHidden(false);
      setNewPartnerName("");
      sfx.chime();
    } finally {
      setStartingChapter(false);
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

  if (hidden || !bundle?.spaceId) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-xl mx-auto py-12 text-center space-y-6"
      >
        <div className="mx-auto flex h-16 w-20 items-center justify-center rounded-3xl border border-[var(--border-subtle)] bg-white/[0.025]">
          <OurselvesVennMark />
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl sm:text-3xl text-zinc-50">LoveOurselves is paused</h1>
          <p className="text-sm text-zinc-400 leading-relaxed">
            There&apos;s no active shared chapter right now. Your personal LoveMyself space stays
            completely unaffected, and any past chapters you archived remain tucked quietly in
            Settings.
          </p>
        </div>

        <form
          onSubmit={handleStartFreshChapter}
          className="mirror-card rounded-3xl p-5 space-y-3 text-left"
        >
          <div className="text-xs font-medium text-zinc-200">Start a fresh chapter</div>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={newPartnerName}
              onChange={(e) => setNewPartnerName(e.target.value)}
              placeholder="Partner's first name (optional)"
              maxLength={32}
              className="mirror-input flex-1 rounded-full px-4 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={startingChapter}
              className="rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2 text-xs font-medium transition cursor-pointer disabled:opacity-50 shrink-0"
            >
              {startingChapter ? "Starting..." : "Begin chapter"}
            </button>
          </div>
        </form>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <Link
            href="/"
            className="rounded-full border border-[var(--border-strong)] px-5 py-2.5 text-xs text-zinc-200 hover:bg-white/[0.05] transition"
          >
            Return to LoveMyself
          </Link>
          <Link
            href="/vault#spaces"
            className="rounded-full px-4 py-2.5 text-xs text-zinc-400 hover:text-zinc-100 transition"
          >
            Manage chapters in Settings
          </Link>
        </div>
      </motion.div>
    );
  }

  const latestPulse = bundle?.pulses[0] ?? null;
  const todayPulses = (bundle?.pulses || []).filter((p) => isTodayEntry(p.entryDate));
  const pulseToday = todayPulses.length > 0;
  const latestAppreciation = bundle?.appreciations[0] ?? null;

  // Warm Name Personalization Banner (shown cleanly until both first names are set or when editing)
  const nameSetupBar = (!labels.hasBoth || editingNames) && (
    <form
      onSubmit={handleSaveInlineNames}
      className="mirror-card rounded-2xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
    >
      <div className="flex items-center gap-2.5 text-xs text-zinc-300 shrink-0">
        <OurselvesVennMark compact />
        <span>Personalize your names</span>
      </div>
      <div className="flex flex-wrap items-center gap-2 flex-1 sm:justify-end">
        <input
          type="text"
          value={draftMe}
          onChange={(e) => setDraftMe(e.target.value)}
          placeholder="Your first name"
          maxLength={32}
          className="mirror-input rounded-full px-3.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 w-36"
        />
        <span className="text-xs text-zinc-500">&amp;</span>
        <input
          type="text"
          value={draftPartner}
          onChange={(e) => setDraftPartner(e.target.value)}
          placeholder="Partner's first name"
          maxLength={32}
          className="mirror-input rounded-full px-3.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 w-40"
        />
        <button
          type="submit"
          className="rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-1.5 text-xs font-medium transition cursor-pointer"
        >
          Save
        </button>
      </div>
    </form>
  );

  // Welcoming First-Run State when no Couples Check-in yet
  if (!evaluation) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-5xl mx-auto space-y-9"
      >
        {nameSetupBar}

        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 pb-8 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-5">
            <div className="flex h-20 w-24 items-center justify-center rounded-3xl border border-[var(--border-subtle)] bg-white/[0.025] shrink-0">
              <OurselvesVennMark />
            </div>
            <div className="space-y-1.5">
              <div className="text-xs text-zinc-500">LoveOurselves · {labels.pairTitle}</div>
              <h1 className="text-2xl sm:text-3xl text-zinc-50 leading-tight">
                A calm space for the two of you
              </h1>
              <p className="text-sm text-zinc-400 max-w-lg leading-relaxed">
                Check in together, celebrate small appreciations, untangle recurring loops, and
                practice kind repair - 100% separate from your personal notes.
              </p>
            </div>
          </div>

          <Link
            href="/us/check-in"
            onClick={() => sfx.tick(580)}
            className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 px-5 py-2.5 text-xs font-medium hover:bg-white transition shrink-0 self-start sm:self-center"
          >
            Start Couples Deep Reflection <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </section>

        {/* 3-Step Shared Rhythm */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Link
            href="/us/check-in"
            onClick={() => sfx.tick(560)}
            className="group mirror-card rounded-3xl p-6 hover:border-[var(--border-strong)] transition flex flex-col justify-between gap-5"
          >
            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-300">
                  <ClipboardCheck className="h-5.5 w-5.5" />
                </div>
                <span className="rounded-full bg-emerald-500/12 text-emerald-300 px-2.5 py-0.5 text-[11px] font-medium">
                  3 min
                </span>
              </div>
              <div className="space-y-1">
                <h2 className="font-serif-soft text-xl text-zinc-100 group-hover:text-zinc-50">
                  Couples Deep Reflection
                </h2>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Map your 6 shared pillars together.
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 text-xs text-zinc-300 group-hover:text-zinc-50 font-medium">
              Begin <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
            </span>
          </Link>

          <Link
            href="/us/today"
            onClick={() => sfx.tick(540)}
            className="group mirror-card rounded-3xl p-6 hover:border-[var(--border-strong)] transition flex flex-col justify-between gap-5"
          >
            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-500/12 text-amber-200">
                  <PlusCircle className="h-5.5 w-5.5" />
                </div>
                {pulseToday ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 text-emerald-300 px-2.5 py-0.5 text-[11px] font-medium">
                    <Check className="h-3 w-3" /> {todayPulses.length} today
                  </span>
                ) : (
                  <span className="rounded-full bg-amber-500/12 text-amber-200 px-2.5 py-0.5 text-[11px] font-medium">
                    20s
                  </span>
                )}
              </div>
              <div className="space-y-1">
                <h2 className="font-serif-soft text-xl text-zinc-100 group-hover:text-zinc-50">
                  Together Pulse
                </h2>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Share how connected you feel.
                </p>
              </div>
            </div>
            <span
              className={`inline-flex items-center gap-1 text-xs font-medium ${
                pulseToday
                  ? "text-emerald-300/90 group-hover:text-emerald-200"
                  : "text-zinc-300 group-hover:text-zinc-50"
              }`}
            >
              {pulseToday ? (
                <>
                  <Check className="h-3.5 w-3.5" /> Check in again
                </>
              ) : (
                "Check in"
              )}{" "}
              <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
            </span>
          </Link>

          <Link
            href="/us/appreciations"
            onClick={() => sfx.tick(520)}
            className="group mirror-card rounded-3xl p-6 hover:border-[var(--border-strong)] transition flex flex-col justify-between gap-5"
          >
            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/[0.06] text-amber-200">
                  <Sparkles className="h-5.5 w-5.5" />
                </div>
                <span className="rounded-full bg-white/[0.06] text-zinc-300 px-2.5 py-0.5 text-[11px] font-medium">
                  Anytime
                </span>
              </div>
              <div className="space-y-1">
                <h2 className="font-serif-soft text-xl text-zinc-100 group-hover:text-zinc-50">
                  Appreciations
                </h2>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Keep small moments you love.
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 text-xs text-zinc-300 group-hover:text-zinc-50 font-medium">
              Open <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
            </span>
          </Link>
        </section>

        {/* Quiet 6-Pillar Preview */}
        <section className="space-y-3 pt-1">
          <div className="text-xs text-zinc-500">
            6 shared pillars you&apos;ll nurture together (hover any to preview)
          </div>
          <div className="flex flex-wrap gap-2">
            {COUPLES_PILLARS.map((p) => (
              <div
                key={p.id}
                className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-1.5 text-xs text-zinc-300"
              >
                <HeartHandshake className="h-3.5 w-3.5 text-zinc-400" />
                <TermTooltip title={p.label} definition={p.tooltip}>
                  <span>{p.shortLabel}</span>
                </TermTooltip>
              </div>
            ))}
          </div>
        </section>
      </motion.div>
    );
  }

  const overallDelta =
    latestAssessment && previousAssessment
      ? latestAssessment.overallScore - previousAssessment.overallScore
      : null;

  const radarData = evaluation.pillars.map((p) => ({
    pillar: p.shortLabel,
    score: p.percent,
    previous: previousAssessment?.pillarScores[p.id] ?? null,
  }));

  const timelineData = [...(bundle?.assessments || [])]
    .reverse()
    .map((a, idx) => ({
      label: `#${idx + 1}`,
      score: a.overallScore,
    }));

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-5xl mx-auto space-y-10"
    >
      {nameSetupBar}

      {/* Hero */}
      <section className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-6 pb-8 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-6 min-w-0">
          {showScores && (
            <HarmonyRing score={evaluation.overallScore} delta={overallDelta} />
          )}
          <div className="space-y-1.5 min-w-0">
            <div className="text-xs text-zinc-500">
              {labels.pairTitle} · {formatWarmCouplesUpdated(latestAssessment?.createdAt)}
            </div>
            <h1 className="inline-flex items-center gap-2.5 text-2xl sm:text-3xl text-zinc-50 leading-tight">
              <ArchetypeIcon
                name={evaluation.archetype.name}
                className={`h-6 w-6 sm:h-7 sm:w-7 ${getArchetypeIconToneClass(evaluation.archetype.name)}`}
              />
              <span>{evaluation.archetype.name}</span>
            </h1>
            <div className="text-sm text-zinc-400">
              Shared focus · <span className="text-zinc-200">{evaluation.focusPillar.label}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <Link
            href="/us/today"
            onClick={() => sfx.tick(560)}
            title={
              pulseToday
                ? "Log another Together Pulse anytime today"
                : "Log your Together Pulse"
            }
            className={
              pulseToday
                ? "inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.04] text-zinc-100 px-4 py-2.5 text-xs font-medium hover:bg-white/[0.08] transition"
                : "inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 px-5 py-2.5 text-xs font-medium hover:bg-white transition"
            }
          >
            <Plus className="h-3.5 w-3.5" /> Together Pulse
          </Link>
          <Link
            href="/us/check-in"
            onClick={() => sfx.tick(540)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] px-4 py-2.5 text-xs text-zinc-300 hover:text-zinc-50 hover:bg-white/[0.04] transition"
          >
            Deep Reflection
          </Link>
        </div>
      </section>

      {/* Living Shared Strip (only show today's pulse card once logged today) */}
      <section
        className={`grid grid-cols-1 ${
          pulseToday ? "sm:grid-cols-2" : ""
        } gap-3.5 -mt-3`}
      >
        {pulseToday && latestPulse && (
          <Link
            href="/us/today"
            onClick={() => sfx.tick(520)}
            className="group mirror-card rounded-2xl px-4 py-3.5 hover:border-[var(--border-strong)] transition flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl shrink-0 bg-emerald-500/15 text-emerald-300">
                <Check className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-medium text-zinc-100">
                  {todayPulses.length >= 2
                    ? `${todayPulses.length} shared pulses today`
                    : "1 shared pulse today"}
                </div>
                <div className="text-xs text-zinc-400 truncate">
                  {showScores
                    ? `Connection ${latestPulse.connectionScore}/5`
                    : `Feeling ${connectionWordForScore(latestPulse.connectionScore).toLowerCase()}`}{" "}
                  · {speakerDisplayName(latestPulse.speaker, names)}
                </div>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-zinc-500 group-hover:text-zinc-200 group-hover:translate-x-0.5 transition shrink-0" />
          </Link>
        )}

        <Link
          href="/us/appreciations"
          onClick={() => sfx.tick(520)}
          className="group mirror-card rounded-2xl px-4 py-3.5 hover:border-[var(--border-strong)] transition flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400/12 shrink-0">
              {latestAppreciation ? (
                <WinSticker id={latestAppreciation.sticker} className="h-7 w-7" />
              ) : (
                <HeartHandshake className="h-4 w-4 text-amber-300" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-medium text-zinc-100">
                {latestAppreciation ? "Latest appreciation" : "Appreciations jar"}
              </div>
              <div className="text-xs text-zinc-400 truncate">
                {latestAppreciation
                  ? latestAppreciation.title
                  : "Leave a small thank-you note for each other"}
              </div>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-zinc-500 group-hover:text-zinc-200 group-hover:translate-x-0.5 transition shrink-0" />
        </Link>
      </section>

      {/* 6 Pillars Radar & Calm Bars (mobile radar is opt-in) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
        <div className="lg:hidden flex items-center justify-between">
          <span className="text-xs uppercase tracking-[0.14em] text-zinc-500">
            6 Shared Pillars
          </span>
          <button
            type="button"
            onClick={() => {
              sfx.tick(500);
              setShowMobileRadar((v) => !v);
            }}
            className="rounded-full border border-[var(--border-subtle)] px-3 py-1 text-xs text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
          >
            {showMobileRadar ? "Hide radar" : "Show radar"}
          </button>
        </div>

        <div
          className={`${
            showMobileRadar ? "block" : "hidden lg:block"
          } lg:col-span-5 h-72 sm:h-80`}
        >
          <CalmRadarChart
            data={radarData}
            angleKey="pillar"
            showPrevious={Boolean(previousAssessment)}
            hideNumericValues={!showScores}
          />
        </div>

        <div className="lg:col-span-7 space-y-4">
          {evaluation.pillars.map((p) => {
            const prev = previousAssessment?.pillarScores[p.id];
            const delta = prev !== undefined ? p.percent - prev : null;
            const expanded = selectedPillar === p.id;
            const meta = COUPLES_PILLARS.find((m) => m.id === p.id);

            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setSelectedPillar(expanded ? null : p.id);
                  sfx.tick(520);
                }}
                className="w-full text-left group space-y-2 cursor-pointer"
              >
                <div className="flex items-center justify-between text-sm">
                  <TermTooltip title={p.label} definition={meta?.tooltip || ""}>
                    <span className="text-zinc-200 group-hover:text-zinc-50 transition">
                      {p.label}
                    </span>
                  </TermTooltip>
                  <div className="flex items-center gap-2">
                    {showScores && delta !== null && delta > 0 && (
                      <span className="text-xs text-emerald-400">+{delta}%</span>
                    )}
                    <span className="text-xs text-zinc-400 tabular-nums">
                      {showScores ? `${p.percent}%` : getDimensionBand(p.percent).label}
                    </span>
                  </div>
                </div>
                <div className="h-[6px] w-full overflow-hidden rounded-full bg-white/[0.06]">
                  <div
                    style={{ width: `${p.percent}%` }}
                    className={`h-full rounded-full ${getPillarBarClass(p.percent)} transition-all duration-500`}
                  />
                </div>
                {expanded && <p className="text-xs text-zinc-400 pt-0.5">{p.cue}</p>}
              </button>
            );
          })}
          {!selectedPillar && (
            <div className="text-[11px] text-zinc-500 pt-1">
              Tap any pillar for a gentle cue
            </div>
          )}
        </div>
      </section>

      {/* Shared Focus Script + Over Time Sparkline */}
      <section className="grid grid-cols-1 md:grid-cols-12 gap-8 border-t border-[var(--border-subtle)] pt-10">
        <div className="md:col-span-6 rounded-3xl mirror-card p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-zinc-500">
              <span>This Week&apos;s Shared Focus</span>
              <span className="text-amber-300">{evaluation.focusPillar.shortLabel}</span>
            </div>
            <div className="font-serif-soft text-lg text-zinc-100 leading-snug">
              {evaluation.focusTitle}
            </div>
            <p className="text-sm text-zinc-300 leading-relaxed border-l-2 border-emerald-400/50 pl-3.5 py-0.5">
              {evaluation.focusScript}
            </p>
          </div>

          <div className="flex items-center justify-between pt-2 text-xs">
            <div className="flex items-center gap-3.5">
              <button
                type="button"
                onClick={() => void copyScript(evaluation.focusScript)}
                className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" /> Copy
                  </>
                )}
              </button>
              <SpeakButton
                text={evaluation.focusScript.replace(/^"|"$/g, "")}
                variant="ghost"
                title="Listen to script"
              />
            </div>
            <Link
              href="/us/practice"
              onClick={() => sfx.tick(560)}
              className="inline-flex items-center gap-1 text-zinc-200 hover:text-zinc-50 transition"
            >
              Repair Practice <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <div className="md:col-span-6 rounded-3xl mirror-card p-6 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between text-xs">
            <span className="text-zinc-500">Over Time</span>
            <Link
              href="/us/journey"
              className="text-zinc-400 hover:text-zinc-100 inline-flex items-center gap-1 transition"
            >
              Our Journey <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          <div className="h-32 w-full">
            {timelineData.length > 0 ? (
              <CalmSparklineChart
                data={timelineData}
                gradientId="couplesTrendGrad"
                seriesName={showScores ? "Harmony %" : "Harmony"}
                hideNumericValues={!showScores}
              />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-zinc-500">
                Your shared curve will appear as you check in together.
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] text-zinc-500">
            <div className="flex flex-wrap items-center gap-3">
              {(bundle?.pulses.length ?? 0) > 0 && (
                <span>
                  {bundle?.pulses.length}{" "}
                  {bundle?.pulses.length === 1 ? "pulse" : "pulses"}
                </span>
              )}
              {(bundle?.appreciations.length ?? 0) > 0 && (
                <span>
                  {bundle?.appreciations.length}{" "}
                  {bundle?.appreciations.length === 1 ? "appreciation" : "appreciations"}
                </span>
              )}
              {(bundle?.practiceSessions.length ?? 0) > 0 && (
                <span>{bundle?.practiceSessions.length} practiced</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                sfx.tick(500);
                updateWorkspacePrefs({ showScores: !showScores });
              }}
              className="hover:text-zinc-200 transition cursor-pointer"
            >
              {showScores ? "Hide numbers" : "Show numbers"}
            </button>
          </div>
        </div>
      </section>
    </motion.div>
  );
}
