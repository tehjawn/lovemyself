"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { SPRING_PILL, TRANSITION_PAGE, TRANSITION_TAB } from "@/lib/motion";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Compass,
  Copy,
  Dumbbell,
  Feather,
  FlaskConical,
  MessageCircleHeart,
} from "lucide-react";
import { PatternStatusGlyph } from "@/components/PatternStatusGlyph";
import { DimensionIcon, FrameworkIcon } from "@/components/SemanticIcons";
import { SpeakButton } from "@/components/SpeakButton";
import { audioSanctuary } from "@/lib/audioController";
import { sfx } from "@/lib/sfx";
import { showCalmToast } from "@/lib/toastStore";
import {
  FRAMEWORK_DEFS,
  LENS_CATEGORIES,
  type FrameworkIconKey,
} from "@/modules/assessment/frameworks";
import { ASSESSMENT_DIMENSIONS } from "@/modules/assessment/questions";
import { evaluateAssessment } from "@/modules/assessment/scoring";
import { loadAssessmentAttempts } from "@/modules/assessment/storage";
import type { AssessmentAttempt } from "@/modules/assessment/types";
import { LENS_GUIDES, LENS_ORDER } from "@/modules/lenses/lensGuides";
import type { SoftSpotStage } from "@/types/mirror";

type GuideTab = "philosophy" | "science" | "practice";

const TABS: { id: GuideTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "philosophy", label: "The Idea", icon: Compass },
  { id: "science", label: "The Science", icon: FlaskConical },
  { id: "practice", label: "Try It Today", icon: Feather },
];

function statusToStage(status: "strong" | "moderate" | "growth"): SoftSpotStage {
  if (status === "strong") return "softening";
  if (status === "moderate") return "noticing";
  return "tender";
}

function statusMeta(status: "strong" | "moderate" | "growth") {
  if (status === "strong") {
    return {
      label: "Steady strength",
      badgeClass: "border-emerald-400/30 bg-emerald-500/12 text-emerald-200",
      iconBg: "bg-emerald-500/14 text-emerald-300",
      barClass: "bg-emerald-400/80",
    };
  }
  if (status === "moderate") {
    return {
      label: "Finding its rhythm",
      badgeClass: "border-amber-400/30 bg-amber-500/12 text-amber-200",
      iconBg: "bg-amber-500/14 text-amber-200",
      barClass: "bg-amber-300/75",
    };
  }
  return {
    label: "Gentle growth edge",
    badgeClass: "border-rose-400/30 bg-rose-500/12 text-rose-200",
    iconBg: "bg-rose-400/14 text-rose-200",
    barClass: "bg-rose-300/70",
  };
}

export function LensDetailView({ lensId }: { lensId: FrameworkIconKey }) {
  const [tab, setTab] = useState<GuideTab>("philosophy");
  const [attempts, setAttempts] = useState<AssessmentAttempt[]>([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    loadAssessmentAttempts()
      .then((list) => setAttempts(list))
      .finally(() => setLoading(false));
    return () => audioSanctuary.stopSpeaking();
  }, []);

  const def = FRAMEWORK_DEFS.find((f) => f.id === lensId) ?? FRAMEWORK_DEFS[0];
  const guide = LENS_GUIDES[def.id];
  const categoryMeta = LENS_CATEGORIES.find((c) => c.id === def.category);

  const evaluation = useMemo(() => {
    const latest = attempts[0];
    if (!latest) return null;
    return evaluateAssessment(latest.answers);
  }, [attempts]);

  const personalReading = useMemo(() => {
    if (!evaluation) return null;
    return evaluation.frameworks.find((f) => f.id === def.id) ?? null;
  }, [evaluation, def.id]);

  const primaryDimMeta = ASSESSMENT_DIMENSIONS.find((d) => d.id === def.primary);
  const secondaryDimMeta = def.secondary
    ? ASSESSMENT_DIMENSIONS.find((d) => d.id === def.secondary)
    : null;
  const primaryDimScore = evaluation?.dimensions.find((d) => d.dimension === def.primary)?.percent;
  const secondaryDimScore = def.secondary
    ? evaluation?.dimensions.find((d) => d.dimension === def.secondary)?.percent
    : undefined;

  const orderIndex = LENS_ORDER.indexOf(def.id);
  const prevId = LENS_ORDER[(orderIndex - 1 + LENS_ORDER.length) % LENS_ORDER.length];
  const nextId = LENS_ORDER[(orderIndex + 1) % LENS_ORDER.length];
  const prevDef = FRAMEWORK_DEFS.find((f) => f.id === prevId)!;
  const nextDef = FRAMEWORK_DEFS.find((f) => f.id === nextId)!;

  const tone = personalReading
    ? statusMeta(personalReading.status)
    : {
        label: "Explore",
        badgeClass: "border-[var(--border-subtle)] bg-white/[0.04] text-zinc-300",
        iconBg: "bg-white/[0.06] text-zinc-200",
        barClass: "bg-zinc-400/60",
      };

  const copyPhrase = async () => {
    try {
      await navigator.clipboard.writeText(guide.practice.phrase);
      setCopied(true);
      sfx.tick(580);
      showCalmToast({
        message: "Practice phrase copied",
        tone: "sage",
        durationMs: 2200,
      });
      setTimeout(() => setCopied(false), 1800);
    } catch {
      showCalmToast({
        message: "Could not access clipboard",
        tone: "amber",
        durationMs: 2800,
      });
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={TRANSITION_PAGE}
      className="max-w-3xl mx-auto space-y-8 pb-8"
    >
      {/* Top quiet breadcrumb */}
      <div className="flex items-center justify-between gap-4 text-xs">
        <Link
          href="/"
          onClick={() => sfx.tick(460)}
          className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-zinc-100 transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Summary
        </Link>

        <span className="text-zinc-500">
          Lens {orderIndex + 1} of {LENS_ORDER.length}
        </span>
      </div>

      {/* 1. Calm Visual Hero */}
      <header className="space-y-3 sm:space-y-4 pb-5 sm:pb-6 border-b border-[var(--border-subtle)]">
        <div className="flex items-start gap-3 sm:gap-4">
          <div
            className={`flex h-11 w-11 sm:h-14 sm:w-14 items-center justify-center rounded-2xl sm:rounded-3xl shrink-0 ${tone.iconBg}`}
          >
            <FrameworkIcon id={def.id} className="h-5 w-5 sm:h-7 sm:w-7" />
          </div>

          <div className="space-y-1 sm:space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs text-zinc-500">
              <span>{categoryMeta?.label}</span>
              <span aria-hidden>·</span>
              <span className="text-zinc-400">{def.name}</span>
            </div>
            <h1 className="font-serif-soft text-2xl sm:text-4xl text-zinc-50 leading-tight">
              {def.plainTitle}
            </h1>
            <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed max-w-2xl">
              {guide.oneLiner}
            </p>
          </div>
        </div>
      </header>

      {/* 2. Personal Mirror Card - How This Relates to You */}
      {!loading && (
        <section className="mirror-card rounded-3xl p-5 sm:p-6 space-y-4">
          {personalReading ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <PatternStatusGlyph
                    stage={statusToStage(personalReading.status)}
                    className="h-6 w-6"
                    showTooltip={false}
                  />
                  <div>
                    <div className="text-xs text-zinc-500">How this shows up for you</div>
                    <div className="text-sm font-medium text-zinc-100">
                      {personalReading.signal}
                    </div>
                  </div>
                </div>

                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${tone.badgeClass}`}
                >
                  {tone.label} · {personalReading.score}%
                </span>
              </div>

              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                <div
                  style={{ width: `${Math.max(8, personalReading.score)}%` }}
                  className={`h-full rounded-full ${tone.barClass} transition-[width] duration-700`}
                />
              </div>

              <p className="text-sm text-zinc-300 leading-relaxed">
                {guide.forYou[personalReading.status]}
              </p>

              {/* Connected core dimensions */}
              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                <span className="text-zinc-500">Draws from:</span>
                {primaryDimMeta && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] px-3 py-1 text-zinc-200">
                    <DimensionIcon dimension={primaryDimMeta.id} className="h-3.5 w-3.5 text-zinc-400" />
                    <span>{primaryDimMeta.shortLabel}</span>
                    {primaryDimScore !== undefined && (
                      <span className="font-mono text-zinc-400">{primaryDimScore}%</span>
                    )}
                  </span>
                )}
                {secondaryDimMeta && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] px-3 py-1 text-zinc-200">
                    <DimensionIcon dimension={secondaryDimMeta.id} className="h-3.5 w-3.5 text-zinc-400" />
                    <span>{secondaryDimMeta.shortLabel}</span>
                    {secondaryDimScore !== undefined && (
                      <span className="font-mono text-zinc-400">{secondaryDimScore}%</span>
                    )}
                  </span>
                )}
              </div>
            </>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-sm font-medium text-zinc-100">
                  See how this lens reflects you
                </div>
                <p className="text-xs text-zinc-400">
                  Take a calm 2-minute Short Deep Reflection anytime to unlock your personal reading here.
                </p>
              </div>
              <Link
                href="/assessment"
                onClick={() => sfx.tick(560)}
                className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-2 text-xs font-medium transition shrink-0 self-start sm:self-center"
              >
                Deep Reflection <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </section>
      )}

      {/* 3. Bite-Sized Interactive Tabs: The Idea · The Science · Try It Today */}
      <section className="space-y-4 sm:space-y-5">
        <div className="flex flex-nowrap overflow-x-auto no-scrollbar items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] p-1 text-xs max-w-full sm:w-fit">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  sfx.tick(530);
                }}
                className={`relative shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 rounded-full px-3 sm:px-4 py-1.5 sm:py-2 font-medium transition-colors cursor-pointer ${
                  active ? "text-zinc-950" : "text-zinc-400 hover:text-zinc-100"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="lens-guide-tab"
                    transition={SPRING_PILL}
                    className="absolute inset-0 rounded-full bg-zinc-100"
                  />
                )}
                <Icon className="relative z-10 h-3.5 w-3.5" />
                <span className="relative z-10">{t.label}</span>
              </button>
            );
          })}
        </div>

        <AnimatePresence mode="wait">
          {tab === "philosophy" && (
            <motion.div
              key="tab-philosophy"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={TRANSITION_TAB}
              className="space-y-5"
            >
              <div className="mirror-card rounded-3xl p-6 space-y-2.5">
                <div className="text-[11px] uppercase tracking-[0.14em] text-zinc-500">
                  The big idea
                </div>
                <p className="text-sm sm:text-base text-zinc-200 leading-relaxed">
                  {guide.philosophy.bigIdea}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                {guide.philosophy.pillars.map((pillar, idx) => (
                  <div
                    key={pillar.title}
                    className="mirror-card rounded-2xl p-5 space-y-2.5"
                  >
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/[0.06] text-[11px] font-mono text-zinc-300">
                        {idx + 1}
                      </span>
                      <h3 className="font-serif-soft text-base text-zinc-100">
                        {pillar.title}
                      </h3>
                    </div>
                    <p className="text-xs text-zinc-400 leading-relaxed">
                      {pillar.line}
                    </p>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {tab === "science" && (
            <motion.div
              key="tab-science"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={TRANSITION_TAB}
              className="mirror-card rounded-3xl p-6 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] uppercase tracking-[0.14em] text-zinc-500">
                  Why it works
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs text-zinc-400">
                  <BookOpen className="h-3.5 w-3.5 text-zinc-500" />
                  {guide.origin}
                </span>
              </div>

              <p className="text-sm sm:text-base text-zinc-200 leading-relaxed">
                {guide.science.whyItWorks}
              </p>

              <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
                {guide.science.keyFindings.map((finding, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2.5 text-xs sm:text-sm text-zinc-300 leading-relaxed"
                  >
                    <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-emerald-400/80 shrink-0" />
                    <span>{finding}</span>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {tab === "practice" && (
            <motion.div
              key="tab-practice"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={TRANSITION_TAB}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="mirror-card rounded-2xl p-5 space-y-2">
                  <div className="text-[11px] uppercase tracking-[0.14em] text-amber-300/90">
                    When to spot it
                  </div>
                  <p className="text-sm text-zinc-200 leading-relaxed">
                    {guide.practice.spotIt}
                  </p>
                </div>

                <div className="mirror-card rounded-2xl p-5 space-y-2">
                  <div className="text-[11px] uppercase tracking-[0.14em] text-emerald-300/90">
                    One 30-second rep
                  </div>
                  <p className="text-sm text-zinc-200 leading-relaxed">
                    {guide.practice.microRep}
                  </p>
                </div>
              </div>

              {/* Everyday Phrase Card */}
              <div className="mirror-card rounded-3xl p-6 space-y-4">
                <div className="text-[11px] uppercase tracking-[0.14em] text-zinc-500">
                  A gentle phrase you can borrow
                </div>
                <p className="font-serif-soft text-lg sm:text-xl text-zinc-100 leading-relaxed border-l-2 border-emerald-400/50 pl-4">
                  &ldquo;{guide.practice.phrase}&rdquo;
                </p>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-3 text-xs">
                    <button
                      type="button"
                      onClick={copyPhrase}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.06] px-3.5 py-1.5 text-zinc-300 hover:text-zinc-100 transition cursor-pointer"
                    >
                      {copied ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" /> Copy phrase
                        </>
                      )}
                    </button>

                    <SpeakButton
                      text={guide.practice.phrase}
                      variant="pill"
                      className="py-1.5"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Link
                      href="/practice"
                      onClick={() => sfx.tick(540)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-1.5 font-medium transition"
                    >
                      <Dumbbell className="h-3.5 w-3.5" /> Practice reps
                    </Link>
                    <Link
                      href="/talk"
                      onClick={() => sfx.tick(520)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] px-3.5 py-1.5 text-zinc-200 hover:bg-white/[0.05] transition"
                    >
                      <MessageCircleHeart className="h-3.5 w-3.5 text-emerald-300" /> Talk it through
                    </Link>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* 4. Quiet Next / Previous Lens Navigation */}
      <nav
        aria-label="Browse other lenses"
        className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-[var(--border-subtle)] pt-6"
      >
        <Link
          href={`/lenses/${prevDef.id}`}
          onClick={() => sfx.tick(480)}
          className="group mirror-card rounded-2xl px-4 py-3.5 hover:border-[var(--border-strong)] transition flex items-center gap-3"
        >
          <ArrowLeft className="h-4 w-4 text-zinc-500 group-hover:text-zinc-200 group-hover:-translate-x-0.5 transition shrink-0" />
          <div className="min-w-0">
            <div className="text-[11px] text-zinc-500">Previous lens</div>
            <div className="font-serif-soft text-sm text-zinc-200 group-hover:text-zinc-50 truncate">
              {prevDef.plainTitle}{" "}
              <span className="font-sans text-xs text-zinc-500">· {prevDef.shortTag}</span>
            </div>
          </div>
        </Link>

        <Link
          href={`/lenses/${nextDef.id}`}
          onClick={() => sfx.tick(520)}
          className="group mirror-card rounded-2xl px-4 py-3.5 hover:border-[var(--border-strong)] transition flex items-center justify-between gap-3 text-right"
        >
          <div className="min-w-0 flex-1">
            <div className="text-[11px] text-zinc-500">Next lens</div>
            <div className="font-serif-soft text-sm text-zinc-200 group-hover:text-zinc-50 truncate">
              {nextDef.plainTitle}{" "}
              <span className="font-sans text-xs text-zinc-500">· {nextDef.shortTag}</span>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-zinc-500 group-hover:text-zinc-200 group-hover:translate-x-0.5 transition shrink-0" />
        </Link>
      </nav>
    </motion.div>
  );
}
