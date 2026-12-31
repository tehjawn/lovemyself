"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { EASE_PEACE, TRANSITION_PAGE, TRANSITION_TAB } from "@/lib/motion";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  Copy,
  Dumbbell,
  Sparkles,
} from "lucide-react";
import {
  ArchetypeIcon,
  getArchetypeIconToneClass,
} from "@/components/ArchetypeIcons";
import {
  HEADER_SEGMENTED_TAB_BASE_CLASS,
  PageHeader,
} from "@/components/PageHeader";
import { PatternStatusGlyph } from "@/components/PatternStatusGlyph";
import { ReflectionArchetypesMap } from "@/components/ReflectionArchetypesMap";
import { DimensionIcon, FrameworkIcon } from "@/components/SemanticIcons";
import { SpeakButton } from "@/components/SpeakButton";
import { GlossaryTerm } from "@/components/TermTooltip";
import { audioSanctuary } from "@/lib/audioController";
import { sfx } from "@/lib/sfx";
import { showCalmToast } from "@/lib/toastStore";
import { FRAMEWORK_DEFS } from "@/modules/assessment/frameworks";
import { ASSESSMENT_DIMENSIONS } from "@/modules/assessment/questions";
import { computeEmotionalMaturityAge } from "@/modules/assessment/scoring";
import { loadAssessmentAttempts } from "@/modules/assessment/storage";
import type { AssessmentAttempt } from "@/modules/assessment/types";
import {
  AGE_COMPARISON_SCENARIOS,
  EMOTIONAL_AGE_STAGES,
  getStageForEmotionalAge,
  type EmotionalAgeBandId,
} from "@/modules/emotional-age/ageStages";

function getBarColor(level: number): string {
  if (level >= 78) return "bg-emerald-400/80";
  if (level >= 55) return "bg-amber-300/75";
  return "bg-rose-300/65";
}

type MaturityMapTab = "stages" | "archetypes";

export function EmotionalAgeView() {
  const [attempts, setAttempts] = useState<AssessmentAttempt[]>([]);
  const [activeTab, setActiveTab] = useState<MaturityMapTab>("stages");
  const [selectedStageId, setSelectedStageId] = useState<EmotionalAgeBandId>("30_37");
  const [scenarioId, setScenarioId] = useState<string>(AGE_COMPARISON_SCENARIOS[0].id);
  const [compareFromId, setCompareFromId] = useState<EmotionalAgeBandId>("18_23");
  const [compareToId, setCompareToId] = useState<EmotionalAgeBandId>("38_45");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      const tabParam = sp.get("tab");
      if (tabParam === "archetypes" || window.location.hash === "#archetypes") {
        setActiveTab("archetypes");
      }
    }
    loadAssessmentAttempts().then((list) => {
      setAttempts(list);
      const latest = list[0];
      if (latest) {
        const age = computeEmotionalMaturityAge(latest.overallScore);
        const stageId = getStageForEmotionalAge(age.years);
        setSelectedStageId(stageId);
        setCompareFromId(stageId === "46_plus" ? "24_29" : stageId);
        setCompareToId(stageId === "38_45" || stageId === "46_plus" ? "46_plus" : "38_45");
      }
    });
    return () => audioSanctuary.stopSpeaking();
  }, []);

  const selectMapTab = (next: MaturityMapTab) => {
    setActiveTab(next);
    sfx.tick(next === "archetypes" ? 560 : 500);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (next === "archetypes") url.searchParams.set("tab", "archetypes");
      else url.searchParams.delete("tab");
      url.hash = "";
      window.history.replaceState({}, "", url.pathname + url.search);
    }
  };

  const latestAttempt = attempts[0] ?? null;
  const userAge = useMemo(() => {
    if (!latestAttempt) return null;
    return computeEmotionalMaturityAge(latestAttempt.overallScore);
  }, [latestAttempt]);
  const latestArchetypeName = latestAttempt?.archetypeName ?? null;

  const userStageId = userAge ? getStageForEmotionalAge(userAge.years) : null;

  const activeStage =
    EMOTIONAL_AGE_STAGES.find((s) => s.id === selectedStageId) ??
    EMOTIONAL_AGE_STAGES[2];

  const activeScenario =
    AGE_COMPARISON_SCENARIOS.find((s) => s.id === scenarioId) ??
    AGE_COMPARISON_SCENARIOS[0];

  const fromStage =
    EMOTIONAL_AGE_STAGES.find((s) => s.id === compareFromId) ??
    EMOTIONAL_AGE_STAGES[0];
  const toStage =
    EMOTIONAL_AGE_STAGES.find((s) => s.id === compareToId) ??
    EMOTIONAL_AGE_STAGES[3];

  const fromResponse = activeScenario.responses[fromStage.id];
  const toResponse = activeScenario.responses[toStage.id];

  const handleCopySteadier = async () => {
    try {
      await navigator.clipboard.writeText(toResponse.outerResponse.replace(/^'|'$/g, ""));
      setCopied(true);
      sfx.tick(580);
      showCalmToast({
        message: "Response copied",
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
      className="max-w-5xl mx-auto space-y-10 pb-8"
    >
      {/* Top Breadcrumb */}
      <div className="flex items-center justify-between gap-4 text-xs">
        <Link
          href="/"
          onClick={() => sfx.tick(460)}
          className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-zinc-100 transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Summary
        </Link>

        {userAge && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-200">
            {latestArchetypeName ? (
              <ArchetypeIcon
                name={latestArchetypeName}
                className={`h-3.5 w-3.5 ${getArchetypeIconToneClass(latestArchetypeName)}`}
              />
            ) : (
              <Sparkles className="h-3 w-3 text-emerald-300" />
            )}
            <span>
              {latestArchetypeName ? `${latestArchetypeName} · ` : "Your latest: "}
              Age {userAge.display}
            </span>
          </span>
        )}
      </div>

      {/* 1. Calm Header + Tab Switcher (Age Stages | 7 Archetypes) */}
      <PageHeader
        stackActionsOnMobile
        eyebrow="Emotional Maturity Map · 18 to 50+"
        title={
          activeTab === "archetypes"
            ? "Reflection Archetypes"
            : "How steadier emotional ages show up"
        }
        subtitle={
          activeTab === "archetypes" ? (
            "Snapshots of how you are responding right now across all 7 growth styles - never fixed personality labels."
          ) : (
            <>
              Not a grade or fixed label - just a gentle visual guide to how{" "}
              <GlossaryTerm id="emotional_maturity">emotional maturity</GlossaryTerm> feels
              across everyday moments, dimensions, and psychological lenses.
            </>
          )
        }
        actions={
          <div
            role="tablist"
            aria-label="Emotional maturity map view"
            className="grid grid-cols-2 sm:inline-flex h-9 items-center gap-0.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] p-1 text-xs shrink-0 w-full sm:w-auto"
          >
            {(
              [
                { id: "stages", label: "Age Stages" },
                { id: "archetypes", label: "7 Archetypes" },
              ] as const
            ).map((item) => {
              const selected = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => selectMapTab(item.id)}
                  className={`${HEADER_SEGMENTED_TAB_BASE_CLASS} ${
                    selected
                      ? "bg-zinc-100 text-zinc-950"
                      : "text-zinc-400 hover:text-zinc-100"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        }
      />

      {activeTab === "archetypes" ? (
        <motion.div
          key="maturity-archetypes-tab"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={TRANSITION_TAB}
          className="space-y-8"
        >
          <ReflectionArchetypesMap
            currentArchetypeName={latestArchetypeName}
            layout="page"
          />

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-6 text-xs">
            <button
              type="button"
              onClick={() => selectMapTab("stages")}
              className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Explore Age Stages (18 to 50+)
            </button>
            <div className="flex items-center gap-4">
              <Link
                href="/assessment"
                onClick={() => sfx.tick(540)}
                className="inline-flex items-center gap-1.5 text-emerald-200 hover:text-emerald-100 font-medium transition"
              >
                Take Deep Reflection <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/practice"
                onClick={() => sfx.tick(540)}
                className="inline-flex items-center gap-1.5 text-zinc-300 hover:text-zinc-100 transition"
              >
                <Dumbbell className="h-3.5 w-3.5" />
                Scenarios
              </Link>
            </div>
          </div>
        </motion.div>
      ) : (
        <div className="space-y-10">

      {/* 2. Interactive 5-Stage Stepping-Stone Selector */}
      <section className="space-y-4">
        <div className="flex flex-nowrap overflow-x-auto no-scrollbar -mx-1 px-1 pb-1 sm:mx-0 sm:px-0 sm:pb-0 sm:grid sm:grid-cols-5 gap-2 sm:gap-2.5">
          {EMOTIONAL_AGE_STAGES.map((stage) => {
            const active = stage.id === selectedStageId;
            const isUserStage = stage.id === userStageId;
            return (
              <button
                key={stage.id}
                type="button"
                onClick={() => {
                  setSelectedStageId(stage.id);
                  sfx.tick(520);
                }}
                aria-pressed={active}
                className={`relative shrink-0 w-[132px] sm:w-auto rounded-2xl border p-3 sm:p-3.5 text-left transition cursor-pointer flex flex-col justify-between gap-2 sm:gap-2.5 ${
                  active
                    ? "border-emerald-400/50 bg-emerald-500/[0.09] text-zinc-50"
                    : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-300 hover:bg-white/[0.05] hover:border-[var(--border-strong)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <PatternStatusGlyph
                    stage={stage.glyphStage}
                    className="h-5 w-5"
                    showTooltip={false}
                  />
                  {isUserStage && (
                    <span className="rounded-full bg-emerald-400/20 px-2 py-0.5 text-[10px] font-medium text-emerald-200">
                      You
                    </span>
                  )}
                </div>
                <div className="space-y-0.5">
                  <div className="font-serif-soft text-lg text-zinc-50 leading-none">
                    {stage.rangeLabel}
                  </div>
                  <div className="text-[11px] text-zinc-400 leading-snug">
                    {stage.title}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* 3. Selected Stage Visual Snapshot */}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeStage.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={TRANSITION_TAB}
            className="mirror-card rounded-3xl p-6 sm:p-7 space-y-7"
          >
            {/* Stage Overview */}
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-5 border-b border-[var(--border-subtle)] pb-6">
              <div className="space-y-2 max-w-xl">
                <div className="flex items-center gap-2.5">
                  <PatternStatusGlyph
                    stage={activeStage.glyphStage}
                    className="h-6 w-6"
                    showTooltip={false}
                  />
                  <span className="text-xs font-mono text-zinc-400">
                    Ages {activeStage.rangeLabel}
                  </span>
                </div>
                <h2 className="font-serif-soft text-2xl sm:text-3xl text-zinc-50">
                  {activeStage.title}
                </h2>
                <p className="text-sm text-zinc-300 leading-relaxed">
                  {activeStage.feltSense}
                </p>
              </div>

              <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-4 md:max-w-xs space-y-1 shrink-0">
                <div className="text-[11px] uppercase tracking-[0.12em] text-emerald-300/90">
                  What grows next
                </div>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  {activeStage.nextShift}
                </p>
              </div>
            </div>

            {/* 6 Dimensions Silhouette */}
            <div className="space-y-3.5">
              <div className="text-xs text-zinc-500">
                How the 6 core skills typically look at {activeStage.rangeLabel}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4">
                {ASSESSMENT_DIMENSIONS.map((dim) => {
                  const snap = activeStage.dimensions[dim.id];
                  return (
                    <div key={dim.id} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-2 text-zinc-200 font-medium">
                          <DimensionIcon dimension={dim.id} className="h-3.5 w-3.5 text-zinc-400" />
                          {dim.shortLabel}
                        </span>
                        <span className="font-mono text-[11px] text-zinc-500">
                          ~{snap.level}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${snap.level}%` }}
                          transition={{ duration: 0.72, ease: EASE_PEACE }}
                          className={`h-full rounded-full ${getBarColor(snap.level)}`}
                        />
                      </div>
                      <p className="text-xs text-zinc-400 leading-snug">
                        {snap.cue}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Key Lenses at This Stage (Clickable to /lenses/[id]) */}
            <div className="space-y-3 border-t border-[var(--border-subtle)] pt-6">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-zinc-500">
                  Key lenses standing out here (tap any to learn more)
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {activeStage.featuredLenses.map((item) => {
                  const def = FRAMEWORK_DEFS.find((f) => f.id === item.id);
                  if (!def) return null;
                  return (
                    <Link
                      key={item.id}
                      href={`/lenses/${def.id}`}
                      onClick={() => sfx.tick(540)}
                      className="group rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.045] hover:border-[var(--border-strong)] p-4 transition space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/[0.06] text-zinc-200 shrink-0">
                            <FrameworkIcon id={def.id} className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <div className="font-serif-soft text-sm text-zinc-100 group-hover:text-zinc-50 truncate">
                              {def.plainTitle}
                            </div>
                            <div className="text-[10px] text-zinc-500">
                              {def.shortTag}
                            </div>
                          </div>
                        </div>
                        <ArrowUpRight className="h-3.5 w-3.5 text-zinc-500 group-hover:text-zinc-200 shrink-0" />
                      </div>
                      <p className="text-xs text-zinc-400 leading-relaxed">
                        {item.howItShowsUp}
                      </p>
                    </Link>
                  );
                })}
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </section>

      {/* 4. Same Moment, Different Emotional Ages (Interactive Comparison) */}
      <section className="space-y-5 border-t border-[var(--border-subtle)] pt-8">
        <div className="space-y-1.5">
          <div className="text-xs uppercase tracking-[0.14em] text-zinc-500">
            Everyday Contrast
          </div>
          <h2 className="font-serif-soft text-2xl sm:text-3xl text-zinc-50">
            Same moment, different emotional ages
          </h2>
          <p className="text-xs text-zinc-400">
            Pick an everyday situation to see how an earlier reflex compares with a steadier response.
          </p>
        </div>

        {/* Scenario Pills */}
        <div className="flex flex-wrap gap-2">
          {AGE_COMPARISON_SCENARIOS.map((sc) => {
            const active = sc.id === activeScenario.id;
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => {
                  setScenarioId(sc.id);
                  sfx.tick(520);
                }}
                className={`rounded-full px-3.5 py-1.5 text-xs transition cursor-pointer ${
                  active
                    ? "bg-zinc-100 text-zinc-950 font-medium"
                    : "border border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-100"
                }`}
              >
                {sc.label}
              </button>
            );
          })}
        </div>

        {/* Scene Setup Banner */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <p className="font-serif-soft text-base text-zinc-100 leading-snug">
            {activeScenario.setup}
          </p>
          <span className="text-[11px] text-zinc-500 shrink-0">
            {activeScenario.dimensionLabel}
          </span>
        </div>

        {/* Side-by-Side Comparison Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Left: Earlier / Current Footing */}
          <div className="mirror-card rounded-3xl p-5 sm:p-6 space-y-4 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <PatternStatusGlyph
                    stage={fromStage.glyphStage}
                    className="h-5 w-5"
                    showTooltip={false}
                  />
                  <span className="text-xs font-medium text-zinc-200">
                    Earlier reflex
                  </span>
                </div>
                <select
                  aria-label="Compare from emotional age"
                  value={compareFromId}
                  onChange={(e) => {
                    setCompareFromId(e.target.value as EmotionalAgeBandId);
                    sfx.tick(500);
                  }}
                  className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 text-xs text-zinc-200 focus:outline-none cursor-pointer"
                >
                  {EMOTIONAL_AGE_STAGES.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.rangeLabel} · {st.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-3">
                <div className="space-y-1">
                  <div className="text-[11px] uppercase tracking-[0.12em] text-zinc-500">
                    Inside
                  </div>
                  <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                    {fromResponse.innerReflex}
                  </p>
                </div>

                <div className="space-y-1">
                  <div className="text-[11px] uppercase tracking-[0.12em] text-zinc-500">
                    Out loud
                  </div>
                  <p className="text-sm text-zinc-200 leading-relaxed border-l-2 border-[var(--border-strong)] pl-3.5">
                    {fromResponse.outerResponse}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Steadier Emotional Age */}
          <div className="rounded-3xl border border-emerald-400/25 bg-emerald-500/[0.04] p-5 sm:p-6 space-y-4 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <PatternStatusGlyph
                    stage={toStage.glyphStage}
                    className="h-5 w-5"
                    showTooltip={false}
                  />
                  <span className="text-xs font-medium text-emerald-200">
                    Steadier response
                  </span>
                </div>
                <select
                  aria-label="Compare to emotional age"
                  value={compareToId}
                  onChange={(e) => {
                    setCompareToId(e.target.value as EmotionalAgeBandId);
                    sfx.tick(560);
                  }}
                  className="rounded-full border border-emerald-400/30 bg-[var(--bg-surface)] px-3 py-1 text-xs text-emerald-100 focus:outline-none cursor-pointer"
                >
                  {EMOTIONAL_AGE_STAGES.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.rangeLabel} · {st.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-3">
                <div className="space-y-1">
                  <div className="text-[11px] uppercase tracking-[0.12em] text-emerald-300/80">
                    Inside
                  </div>
                  <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                    {toResponse.innerReflex}
                  </p>
                </div>

                <div className="space-y-1">
                  <div className="text-[11px] uppercase tracking-[0.12em] text-emerald-300/80">
                    Out loud
                  </div>
                  <p className="font-serif-soft text-base text-zinc-50 leading-relaxed border-l-2 border-emerald-400/55 pl-3.5">
                    {toResponse.outerResponse}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-emerald-400/15 pt-3.5 text-xs">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleCopySteadier}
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
                  text={toResponse.outerResponse.replace(/^'|'$/g, "")}
                  variant="ghost"
                  title="Listen softly"
                />
              </div>

              <Link
                href="/practice"
                onClick={() => sfx.tick(540)}
                className="inline-flex items-center gap-1.5 text-emerald-200 hover:text-emerald-100 font-medium transition"
              >
                <Dumbbell className="h-3.5 w-3.5" />
                Practice reps <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>
        </div>
      )}
    </motion.div>
  );
}
