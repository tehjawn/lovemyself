"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Check,
  Copy,
  HeartHandshake,
  Plus,
  Sparkles,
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
  YAxis,
} from "recharts";
import { OurselvesVennMark } from "@/components/BrandSpaceSwitcher";
import { TermTooltip } from "@/components/TermTooltip";
import { WinSticker } from "@/components/WinStickers";
import {
  formatPartnerLabels,
  getPersonalNames,
  speakerDisplayName,
  subscribePersonalNames,
  type PersonalNames,
} from "@/lib/appSpace";
import { audioSanctuary } from "@/lib/audioController";
import { loadCouplesData, syncPersonalNamesEverywhere } from "@/lib/couplesStore";
import { sfx } from "@/lib/sfx";
import { isWebMode } from "@/lib/webStore";
import {
  COUPLES_PILLARS,
  evaluateCouplesCheckIn,
  getPillarBarClass,
  type CouplesPillarId,
} from "@/modules/couples/pillars";
import type { CouplesDataBundle } from "@/modules/couples/types";

function HarmonyRing({ score, delta }: { score: number; delta: number | null }) {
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
        {delta !== null && delta > 0 && (
          <span className="text-[10px] mt-1 font-medium text-emerald-400">+{delta}%</span>
        )}
      </div>
    </div>
  );
}

export function CouplesSummaryView() {
  const [bundle, setBundle] = useState<CouplesDataBundle | null>(null);
  const [names, setNames] = useState<PersonalNames>({ myName: "", partnerName: "" });
  const [draftMe, setDraftMe] = useState("");
  const [draftPartner, setDraftPartner] = useState("");
  const [editingNames, setEditingNames] = useState(false);
  const [selectedPillar, setSelectedPillar] = useState<CouplesPillarId | null>(null);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const initial = getPersonalNames();
    setNames(initial);
    setDraftMe(initial.myName);
    setDraftPartner(initial.partnerName);
    const unsub = subscribePersonalNames((n) => {
      setNames(n);
      setDraftMe(n.myName);
      setDraftPartner(n.partnerName);
    });

    loadCouplesData()
      .then((data) => setBundle(data))
      .finally(() => setLoading(false));

    return unsub;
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

  const now = new Date();
  const todayUtc = now.toISOString().slice(0, 10);
  const todayLocal = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;
  const latestPulse = bundle?.pulses[0] ?? null;
  const pulseToday = Boolean(
    latestPulse &&
      (latestPulse.entryDate === todayLocal || latestPulse.entryDate === todayUtc)
  );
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
            Start Couples Check-in <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </section>

        {/* 3-Step Shared Rhythm */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Link
            href="/us/check-in"
            onClick={() => sfx.tick(560)}
            className="group mirror-card rounded-3xl p-5 hover:border-[var(--border-strong)] transition flex flex-col justify-between gap-4"
          >
            <div className="space-y-2">
              <span className="inline-flex rounded-full bg-emerald-500/12 text-emerald-300 px-2.5 py-0.5 text-[11px] font-medium">
                Step 1 · 3 min
              </span>
              <h2 className="font-serif-soft text-lg text-zinc-100 group-hover:text-zinc-50">
                Couples Check-in
              </h2>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Map your 6 relationship pillars together and get one calm weekly focus script.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs text-zinc-300 group-hover:text-zinc-50 font-medium">
              Begin <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
            </span>
          </Link>

          <Link
            href="/us/today"
            onClick={() => sfx.tick(540)}
            className="group mirror-card rounded-3xl p-5 hover:border-[var(--border-strong)] transition flex flex-col justify-between gap-4"
          >
            <div className="space-y-2">
              {pulseToday ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 text-emerald-300 px-2.5 py-0.5 text-[11px] font-medium">
                  <Check className="h-3 w-3" /> Done today
                </span>
              ) : (
                <span className="inline-flex rounded-full bg-amber-500/12 text-amber-200 px-2.5 py-0.5 text-[11px] font-medium">
                  Step 2 · 20 sec
                </span>
              )}
              <h2 className="font-serif-soft text-lg text-zinc-100 group-hover:text-zinc-50">
                Together Pulse
              </h2>
              <p className="text-xs text-zinc-400 leading-relaxed">
                {pulseToday
                  ? "Today's shared pulse is logged - tap to add another note anytime."
                  : "Share how connected you feel right now, plus one appreciation or tiny need."}
              </p>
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
                  <Check className="h-3.5 w-3.5" /> Logged today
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
            className="group mirror-card rounded-3xl p-5 hover:border-[var(--border-strong)] transition flex flex-col justify-between gap-4"
          >
            <div className="space-y-2">
              <span className="inline-flex rounded-full bg-white/[0.06] text-zinc-300 px-2.5 py-0.5 text-[11px] font-medium">
                Step 3 · Anytime
              </span>
              <h2 className="font-serif-soft text-lg text-zinc-100 group-hover:text-zinc-50">
                Appreciations Jar
              </h2>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Keep little moments you love about each other in one warm shared place.
              </p>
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
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 pb-8 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-6">
          <HarmonyRing score={evaluation.overallScore} delta={overallDelta} />
          <div className="space-y-1.5">
            <div className="text-xs text-zinc-500">
              {labels.pairTitle} · Updated {latestAssessment?.createdAt.slice(0, 10)}
            </div>
            <h1 className="text-2xl sm:text-3xl text-zinc-50 leading-tight">
              {evaluation.archetype.name}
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
                ? "Today's shared pulse is logged - tap to add another note"
                : "Log your Together Pulse"
            }
            className={
              pulseToday
                ? "inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/10 text-emerald-200 px-4 py-2.5 text-xs font-medium hover:bg-emerald-500/15 transition"
                : "inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 px-5 py-2.5 text-xs font-medium hover:bg-white transition"
            }
          >
            {pulseToday ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-300" /> Pulse logged
              </>
            ) : (
              <>
                <Plus className="h-3.5 w-3.5" /> Together Pulse
              </>
            )}
          </Link>
          <Link
            href="/us/check-in"
            onClick={() => sfx.tick(540)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] px-4 py-2.5 text-xs text-zinc-300 hover:text-zinc-50 hover:bg-white/[0.04] transition"
          >
            Check in
          </Link>
        </div>
      </section>

      {/* Living Shared Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 -mt-3">
        <Link
          href="/us/today"
          onClick={() => sfx.tick(520)}
          className="group mirror-card rounded-2xl px-4 py-3.5 hover:border-[var(--border-strong)] transition flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-xl shrink-0 ${
                pulseToday
                  ? "bg-emerald-500/15 text-emerald-300"
                  : "bg-amber-500/12 text-amber-200"
              }`}
            >
              {pulseToday ? <Check className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-medium text-zinc-100">
                {pulseToday ? "Today's shared pulse logged" : "Ready for a Together Pulse"}
              </div>
              <div className="text-xs text-zinc-400 truncate">
                {latestPulse
                  ? `Connection ${latestPulse.connectionScore}/5 · ${speakerDisplayName(
                      latestPulse.speaker,
                      names
                    )}`
                  : "20 seconds to check in on how you're feeling together"}
              </div>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-zinc-500 group-hover:text-zinc-200 group-hover:translate-x-0.5 transition shrink-0" />
        </Link>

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

      {/* 6 Pillars Radar & Calm Bars */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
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
                dataKey="pillar"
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
              {previousAssessment && (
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
                    {delta !== null && delta > 0 && (
                      <span className="text-xs text-emerald-400">+{delta}%</span>
                    )}
                    <span className="text-zinc-400 tabular-nums">{p.percent}%</span>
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
              {!isWebMode() && (
                <button
                  type="button"
                  onClick={() =>
                    audioSanctuary.speak(evaluation.focusScript.replace(/^"|"$/g, ""), {
                      force: true,
                    })
                  }
                  className="inline-flex items-center gap-1 text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
                >
                  <Volume2 className="h-3.5 w-3.5" /> Listen
                </button>
              )}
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
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={timelineData}
                  margin={{ top: 8, right: 12, bottom: 0, left: 12 }}
                >
                  <defs>
                    <linearGradient id="couplesTrendGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#99a78d" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#99a78d" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <XAxis
                    dataKey="label"
                    stroke="var(--text-muted)"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    interval="preserveStartEnd"
                    padding={{ left: 6, right: 6 }}
                  />
                  <YAxis hide domain={[0, 100]} />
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
                    name="Harmony %"
                    stroke="#99a78d"
                    strokeWidth={2}
                    fill="url(#couplesTrendGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-zinc-500">
                Your shared curve will appear as you check in together.
              </div>
            )}
          </div>

          <div className="flex items-center gap-4 text-[11px] text-zinc-500">
            <span>{bundle?.pulses.length ?? 0} pulses</span>
            <span>·</span>
            <span>{bundle?.appreciations.length ?? 0} appreciations</span>
            <span>·</span>
            <span>{bundle?.practiceSessions.length ?? 0} practiced</span>
          </div>
        </div>
      </section>
    </motion.div>
  );
}
