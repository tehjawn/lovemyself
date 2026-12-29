"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  EASE_SILK,
  TRANSITION_BACKDROP,
  TRANSITION_CARD,
  TRANSITION_MODAL,
  TRANSITION_PAGE,
} from "@/lib/motion";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  Feather,
  Heart,
  Layers,
  MessageCircleHeart,
  RotateCcw,
  Shuffle,
  Sparkles,
  Sun,
  Trash2,
  Wind,
  X,
} from "lucide-react";
import { SpeakButton } from "@/components/SpeakButton";
import { audioSanctuary } from "@/lib/audioController";
import {
  handleActionModEnter,
  useSubmitShortcutLabel,
} from "@/lib/keyboardShortcuts";
import { sfx } from "@/lib/sfx";
import {
  isWebMode,
  webListPractice,
  webSavePractice,
  webSetPracticeFeeling,
} from "@/lib/webStore";
import { DimensionIcon } from "@/components/SemanticIcons";
import { TermTooltip } from "@/components/TermTooltip";
import { ScenarioVignette } from "./ScenarioVignette";
import { TextThreadsPlayer } from "./TextThreadsPlayer";
import { DIMENSION_TOOLTIPS } from "@/modules/assessment/frameworks";
import { loadAssessmentAttempts } from "@/modules/assessment/storage";
import { evaluateAssessment } from "@/modules/assessment/scoring";
import { ASSESSMENT_DIMENSIONS } from "@/modules/assessment/questions";
import type { DimensionId } from "@/modules/assessment/types";
import type { SoftSpotRecord } from "@/types/mirror";
import { FEATURED_SCENARIOS } from "../scenarios";
import {
  EXTRA_SCENARIO_CATALOG,
  loadExtraScenarioById,
  prefetchExtraScenarioChunk,
  type ExtraScenarioMeta,
} from "../scenarioCatalog";
import type {
  PracticeFeeling,
  PracticeSessionRecord,
  ScenarioChain,
  ScenarioChoice,
} from "../types";

const POST_PRACTICE_FEELINGS: {
  id: PracticeFeeling;
  label: string;
  note: string;
  icon: typeof Feather;
  activeRing: string;
  iconTone: string;
}[] = [
  {
    id: "steadier",
    label: "Steadier",
    note: "That calm muscle gets stronger every time you rehearse it.",
    icon: Feather,
    activeRing: "border-emerald-400/60 bg-emerald-500/14 text-emerald-100",
    iconTone: "text-emerald-400",
  },
  {
    id: "clearer",
    label: "Clearer",
    note: "Seeing what lands makes real-life conversations feel much lighter.",
    icon: Sun,
    activeRing: "border-amber-400/55 bg-amber-500/14 text-amber-100",
    iconTone: "text-amber-400",
  },
  {
    id: "challenging",
    label: "Challenging",
    note: "The tricky moments are where the deepest growth lives.",
    icon: Wind,
    activeRing: "border-cyan-400/55 bg-cyan-500/14 text-cyan-100",
    iconTone: "text-cyan-400",
  },
  {
    id: "tender",
    label: "Tender",
    note: "Be gentle with yourself - showing up to practice counts.",
    icon: Heart,
    activeRing: "border-rose-400/55 bg-rose-500/14 text-rose-100",
    iconTone: "text-rose-400",
  },
];

export function PracticeStudio() {
  const submitShortcut = useSubmitShortcutLabel();
  const [studioTab, setStudioTab] = useState<"threads" | "scenes">("threads");
  const [sessions, setSessions] = useState<PracticeSessionRecord[]>([]);
  const [recommendedDims, setRecommendedDims] = useState<DimensionId[]>([
    "non_reactive",
    "repair",
  ]);
  const [activeScenario, setActiveScenario] = useState<ScenarioChain | null>(null);
  const [currentNodeId, setCurrentNodeId] = useState<string>("t1");
  const [pickedChoice, setPickedChoice] = useState<ScenarioChoice | null>(null);
  const [stepHistory, setStepHistory] = useState<
    { step: number; choice: ScenarioChoice }[]
  >([]);
  const [completed, setCompleted] = useState(false);
  const [showTurnRecap, setShowTurnRecap] = useState(false);
  const [lastSessionId, setLastSessionId] = useState<string | null>(null);
  const [postFeeling, setPostFeeling] = useState<PracticeFeeling | null>(null);

  // Optional local Ollama custom scenario builder & saved custom scenarios
  const [customScenarios, setCustomScenarios] = useState<ScenarioChain[]>([]);
  const [softSpots, setSoftSpots] = useState<SoftSpotRecord[]>([]);
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [customSituation, setCustomSituation] = useState("");
  const [customDim, setCustomDim] = useState<DimensionId>("non_reactive");
  const [selectedSoftSpot, setSelectedSoftSpot] = useState<SoftSpotRecord | null>(null);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [dimensionFilter, setDimensionFilter] = useState<DimensionId | "all">("all");
  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(true);
  const reactionCardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    setMounted(true);
    try {
      const params = new URLSearchParams(window.location.search);
      const dim = params.get("dimension") as DimensionId | null;
      if (dim && ASSESSMENT_DIMENSIONS.some((d) => d.id === dim)) {
        setDimensionFilter(dim);
      }
    } catch {
      // ignore
    }

    const loadPracticeData = async () => {
      try {
        const practiceTask = isWebMode()
          ? Promise.resolve({
              sessions: webListPractice(),
              customScenarios: [] as ScenarioChain[],
            })
          : fetch("/api/practice")
              .then((r) => (r.ok ? r.json() : null))
              .catch(() => null);

        const softSpotsTask = isWebMode()
          ? Promise.resolve(null)
          : fetch("/api/soft-spots")
              .then((r) => (r.ok ? r.json() : null))
              .catch(() => null);

        const assessmentsTask = loadAssessmentAttempts().catch(() => []);

        const [pData, sData, attempts] = await Promise.all([
          practiceTask,
          softSpotsTask,
          assessmentsTask,
        ]);

        if (!active) return;
        if (pData?.sessions) setSessions(pData.sessions);
        if (pData?.customScenarios) setCustomScenarios(pData.customScenarios);
        if (sData?.softSpots) setSoftSpots(sData.softSpots);

        if (attempts.length > 0) {
          const ev = evaluateAssessment(attempts[0].answers);
          const firstDim = ev.lowestDimensions[0].dimension;
          setRecommendedDims([firstDim, ev.lowestDimensions[1].dimension]);
          setCustomDim(firstDim);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadPracticeData();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!customModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !generating) setCustomModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [customModalOpen, generating]);

  // Auto-speak scenario spoken line gently after the turn card settles on screen
  useEffect(() => {
    if (!activeScenario || completed) {
      audioSanctuary.stopSpeaking();
      return;
    }
    const node = activeScenario.nodes.find((n) => n.id === currentNodeId);
    if (node) {
      const cleanLine = node.speakerLine.replace(/^["(]|[")]$/g, "");
      audioSanctuary.speak(cleanLine, { delayMs: 780 });
    }
    return () => {
      audioSanctuary.stopSpeaking();
    };
  }, [activeScenario, currentNodeId, completed]);

  const startScenario = (scenario: ScenarioChain) => {
    setActiveScenario(scenario);
    setCurrentNodeId(scenario.nodes[0].id);
    setPickedChoice(null);
    setStepHistory([]);
    setCompleted(false);
    setShowTurnRecap(false);
    setLastSessionId(null);
    setPostFeeling(null);
    setGenError(null);
    sfx.tick(560);
  };

  const startExtraScenario = async (meta: ExtraScenarioMeta) => {
    const loaded = await loadExtraScenarioById(meta.id, meta.chunk);
    if (loaded) startScenario(loaded);
  };

  const startRandomScenario = async () => {
    const allPool: (ScenarioChain | ExtraScenarioMeta)[] = [
      ...FEATURED_SCENARIOS,
      ...EXTRA_SCENARIO_CATALOG,
      ...customScenarios,
    ];
    const excludeId = activeScenario?.id ?? sessions[0]?.scenarioId;
    const pool = allPool.filter((s) => s.id !== excludeId);
    const source = pool.length > 0 ? pool : allPool;
    const picked = source[Math.floor(Math.random() * source.length)];
    if ("nodes" in picked) {
      startScenario(picked);
    } else {
      await startExtraScenario(picked);
    }
  };

  const handleChoose = (choice: ScenarioChoice) => {
    if (pickedChoice) return;
    setPickedChoice(choice);
    sfx.tick(choice.quality === "grounded" ? 640 : choice.quality === "mixed" ? 500 : 380);
    setTimeout(() => {
      reactionCardRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 120);
  };

  const handleAdvance = async () => {
    if (!activeScenario || !pickedChoice) return;
    const node = activeScenario.nodes.find((n) => n.id === currentNodeId);
    const nextHistory = [
      ...stepHistory,
      { step: node?.stepNumber ?? stepHistory.length + 1, choice: pickedChoice },
    ];
    setStepHistory(nextHistory);

    if (pickedChoice.nextNodeId) {
      setCurrentNodeId(pickedChoice.nextNodeId);
      setPickedChoice(null);
      sfx.tick(540);
      return;
    }

    // Finished chain - persist score locally
    setCompleted(true);
    setPickedChoice(null);
    sfx.chime();

    const avgScore = Math.round(
      nextHistory.reduce((s, h) => s + h.choice.points, 0) / nextHistory.length
    );
    const groundedCount = nextHistory.filter(
      (h) => h.choice.quality === "grounded"
    ).length;

    const tempSessionId = `temp-practice-${Date.now()}`;
    const optimisticSession: PracticeSessionRecord = {
      id: tempSessionId,
      createdAt: new Date().toISOString(),
      scenarioId: activeScenario.id,
      scenarioTitle: activeScenario.title,
      dimension: activeScenario.dimension,
      score: avgScore,
      groundedChoices: groundedCount,
      totalSteps: nextHistory.length,
      feeling: null,
    };

    try {
      if (isWebMode()) {
        const { session, sessions: updated } = webSavePractice({
          scenarioId: activeScenario.id,
          scenarioTitle: activeScenario.title,
          dimension: activeScenario.dimension,
          score: avgScore,
          groundedChoices: groundedCount,
          totalSteps: nextHistory.length,
        });
        setLastSessionId(session.id);
        setSessions(updated);
      } else {
        setSessions((prev) => [optimisticSession, ...prev]);
        const res = await fetch("/api/practice", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            scenarioId: activeScenario.id,
            scenarioTitle: activeScenario.title,
            dimension: activeScenario.dimension,
            score: avgScore,
            groundedChoices: groundedCount,
            totalSteps: nextHistory.length,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.id) setLastSessionId(data.id);
          setSessions(data.sessions || []);
        }
      }
    } catch {
      // non-fatal
    }
  };

  const handleSelectPostFeeling = async (feeling: PracticeFeeling) => {
    setPostFeeling(feeling);
    sfx.tick(feeling === "steadier" ? 640 : feeling === "clearer" ? 590 : 510);
    if (!lastSessionId) return;
    try {
      if (isWebMode()) {
        setSessions(webSetPracticeFeeling(lastSessionId, feeling));
      } else {
        const res = await fetch("/api/practice", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: lastSessionId, feeling }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.sessions) setSessions(data.sessions);
        }
      }
    } catch {
      // non-fatal
    }
  };

  const generateCustomScenario = async () => {
    setGenerating(true);
    setGenError(null);
    const targetDim = customDim || recommendedDims[0] || "non_reactive";
    const meta = ASSESSMENT_DIMENSIONS.find((d) => d.id === targetDim);
    sfx.tick(580);
    try {
      const res = await fetch("/api/practice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate",
          dimension: targetDim,
          dimensionLabel: meta?.shortLabel || "Non-Reactive",
          situation: customSituation.trim(),
          softSpotTitle: selectedSoftSpot?.title || "",
          softSpotAnchor: selectedSoftSpot?.gentleAnchor || "",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create scenario");
      if (data.customScenarios) setCustomScenarios(data.customScenarios);
      setCustomModalOpen(false);
      setCustomSituation("");
      setSelectedSoftSpot(null);
      startScenario(data.scenario);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : "Could not create scenario");
    } finally {
      setGenerating(false);
    }
  };

  const deleteCustomScenario = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    sfx.tick(340);
    const snapshot = customScenarios;
    setCustomScenarios((prev) => prev.filter((s) => s.id !== id));
    try {
      const res = await fetch(`/api/practice?customScenarioId=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        const data = await res.json();
        setCustomScenarios(data.customScenarios || []);
      } else {
        setCustomScenarios(snapshot);
      }
    } catch {
      setCustomScenarios(snapshot);
    }
  };

  // ==================== ACTIVE SCENARIO CHAIN ====================
  if (activeScenario && !completed) {
    const node =
      activeScenario.nodes.find((n) => n.id === currentNodeId) ??
      activeScenario.nodes[0];
    const progressPct = (node.stepNumber / 3) * 100;

    return (
      <motion.div
        key={`scenario-active-${activeScenario.id}`}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={TRANSITION_PAGE}
        className="max-w-3xl mx-auto space-y-3.5 sm:space-y-8 py-0.5 sm:py-2"
      >
        <div className="space-y-2 sm:space-y-3">
          <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-zinc-500">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => {
                  setActiveScenario(null);
                  sfx.tick(380);
                }}
                aria-label="Back to all scenarios"
                className="inline-flex h-7 w-7 sm:h-auto sm:w-auto items-center justify-center rounded-full border border-[var(--border-subtle)] sm:border-0 bg-white/[0.03] sm:bg-transparent text-zinc-400 hover:text-zinc-100 transition cursor-pointer shrink-0"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
              <span className="truncate">
                {activeScenario.title} · Turn {node.stepNumber} / 3
              </span>
            </div>
            <span className="shrink-0">{activeScenario.dimensionLabel}</span>
          </div>
          <div className="h-[2px] w-full overflow-hidden rounded-full bg-white/[0.08]">
            <div
              style={{ width: `${progressPct}%` }}
              className="h-full bg-zinc-100 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
            />
          </div>
        </div>

        {/* Hand-drawn 3-frame animated editorial vignette for this scenario */}
        <div className="flex justify-center pt-0 sm:pt-1">
          <ScenarioVignette
            scenarioId={activeScenario.id}
            dimension={activeScenario.dimension}
            size="sm"
            className="sm:hidden"
          />
          <ScenarioVignette
            scenarioId={activeScenario.id}
            dimension={activeScenario.dimension}
            size="md"
            className="hidden sm:inline-flex"
          />
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={node.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={TRANSITION_CARD}
            className="space-y-3.5 sm:space-y-6"
          >
            {/* Scene Context + Spoken Line */}
            <div className="space-y-2 sm:space-y-3">
              <p className="text-xs text-zinc-500 leading-relaxed">{node.context}</p>
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] px-3.5 py-3 sm:px-5 sm:py-4 flex items-start justify-between gap-2.5 sm:gap-3">
                <span className="font-serif-soft text-[17px] sm:text-xl text-zinc-100 leading-snug">
                  {node.speakerLine}
                </span>
                <SpeakButton
                  text={node.speakerLine.replace(/^["(]|[")]$/g, "")}
                  variant="subtle"
                  className="shrink-0"
                  title="Listen"
                />
              </div>
            </div>

            {/* Multiple-Choice Options */}
            <div className="space-y-2 sm:space-y-2.5">
              {node.choices.map((choice, idx) => {
                const isPicked = pickedChoice?.id === choice.id;
                const qualityRing =
                  choice.quality === "grounded"
                    ? "border-emerald-400/50 bg-emerald-500/10 text-emerald-50"
                    : choice.quality === "mixed"
                      ? "border-amber-400/45 bg-amber-500/10 text-amber-50"
                      : "border-rose-400/45 bg-rose-500/10 text-rose-50";

                return (
                  <button
                    key={choice.id}
                    type="button"
                    disabled={Boolean(pickedChoice)}
                    onClick={() => handleChoose(choice)}
                    className={`w-full rounded-2xl border px-3.5 py-2.5 sm:px-4 sm:py-3.5 text-left transition cursor-pointer ${
                      isPicked
                        ? qualityRing
                        : pickedChoice
                          ? "border-white/[0.04] bg-white/[0.01] text-zinc-600"
                          : "border-white/[0.07] bg-white/[0.015] text-zinc-200 hover:border-white/20 hover:bg-white/[0.04]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-[13px] sm:text-sm leading-snug sm:leading-relaxed">
                        {choice.label}
                      </span>
                      <span className="hidden sm:inline font-mono text-[11px] text-zinc-600 shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Immediate Branch Reaction & Concise Coaching Insight */}
            <AnimatePresence>
              {pickedChoice && (
                <motion.div
                  ref={reactionCardRef}
                  key={pickedChoice.id}
                  initial={{ opacity: 0, y: 8, scale: 0.99 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.36, ease: EASE_SILK }}
                  className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-2.5 sm:space-y-3"
                >
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span
                      className={
                        pickedChoice.quality === "grounded"
                          ? "text-emerald-400"
                          : pickedChoice.quality === "mixed"
                            ? "text-amber-300"
                            : "text-rose-400"
                      }
                    >
                      {pickedChoice.quality === "grounded"
                        ? "CALM"
                        : pickedChoice.quality === "mixed"
                          ? "CLOSER"
                          : "OLD HABIT"}
                    </span>
                  </div>
                  <p className="text-[13px] sm:text-sm text-zinc-200 leading-relaxed">
                    {pickedChoice.partnerReaction}
                  </p>
                  <p className="text-xs text-zinc-400 border-l border-white/15 pl-3">
                    {pickedChoice.insight}
                  </p>

                  <div className="pt-1.5 sm:pt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={handleAdvance}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 px-5 py-2.5 sm:py-2 text-xs font-medium hover:bg-white transition cursor-pointer"
                    >
                      {pickedChoice.nextNodeId ? "Next turn" : "Finish"}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </AnimatePresence>

        <div className="hidden sm:block border-t border-white/[0.06] pt-4">
          <button
            type="button"
            onClick={() => {
              setActiveScenario(null);
              sfx.tick(380);
            }}
            className="inline-flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-200 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> All scenarios
          </button>
        </div>
      </motion.div>
    );
  }

  // ==================== SCENARIO COMPLETE SUMMARY ====================
  if (activeScenario && completed) {
    const score = Math.round(
      stepHistory.reduce((s, h) => s + h.choice.points, 0) /
        Math.max(1, stepHistory.length)
    );
    const groundedCount = stepHistory.filter(
      (h) => h.choice.quality === "grounded"
    ).length;

    return (
      <motion.div
        key={`scenario-done-${activeScenario.id}`}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={TRANSITION_PAGE}
        className="max-w-3xl mx-auto space-y-5 sm:space-y-8 py-1 sm:py-4"
      >
        <div className="text-center space-y-2 sm:space-y-3">
          <div className="mx-auto flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full border border-emerald-500/25 bg-emerald-500/10 text-emerald-300">
            <Check className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
          </div>
          <div className="text-[11px] font-mono text-zinc-500">
            PRACTICE COMPLETE · {activeScenario.dimensionLabel.toUpperCase()}
          </div>
          <h1 className="text-3xl font-mono font-medium text-zinc-50">{score}%</h1>
          <p className="text-xs text-zinc-400">
            {groundedCount} of {stepHistory.length} calm choices · Saved privately
          </p>
        </div>

        {/* Icon-Forward Post-Practice Reflection */}
        <div className="mirror-card rounded-3xl p-4 sm:p-6 text-center space-y-3 sm:space-y-4">
          <div className="space-y-1">
            <h2 className="font-serif-soft text-base sm:text-lg text-zinc-100">
              How did you feel about that?
            </h2>
            <p className="text-xs text-zinc-500">
              Tap whatever fits - just a gentle check-in with yourself.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5">
            {POST_PRACTICE_FEELINGS.map((item) => {
              const Icon = item.icon;
              const active = postFeeling === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectPostFeeling(item.id)}
                  className={`flex flex-col items-center justify-center gap-1.5 sm:gap-2 rounded-2xl border px-3 py-3 sm:py-4 transition-all duration-200 cursor-pointer ${
                    active
                      ? `${item.activeRing} scale-[1.02]`
                      : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-300 hover:border-[var(--border-strong)] hover:bg-white/[0.04]"
                  }`}
                >
                  <span
                    className={`flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full bg-white/[0.04] ${item.iconTone}`}
                  >
                    <Icon className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
                  </span>
                  <span className="text-xs font-medium">{item.label}</span>
                </button>
              );
            })}
          </div>

          {postFeeling && (
            <motion.p
              key={postFeeling}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-xs text-zinc-300 pt-0.5"
            >
              {POST_PRACTICE_FEELINGS.find((f) => f.id === postFeeling)?.note}
            </motion.p>
          )}
        </div>

        {/* Collapsible 3-turn recap on mobile; expanded on desktop */}
        <div className="sm:hidden">
          <button
            type="button"
            onClick={() => {
              setShowTurnRecap((v) => !v);
              sfx.tick(520);
            }}
            className="w-full flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] px-4 py-3 text-xs text-zinc-300 cursor-pointer"
          >
            <span>Review your {stepHistory.length} turns</span>
            <ChevronDown
              className={`h-4 w-4 text-zinc-500 transition-transform duration-200 ${
                showTurnRecap ? "rotate-180" : ""
              }`}
            />
          </button>
          {showTurnRecap && (
            <div className="mt-2 divide-y divide-white/[0.06] rounded-2xl border border-[var(--border-subtle)] px-4">
              {stepHistory.map((h) => (
                <div key={h.step} className="py-3 space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="text-zinc-500">Turn {h.step}</span>
                    <span
                      className={
                        h.choice.quality === "grounded"
                          ? "text-emerald-400"
                          : h.choice.quality === "mixed"
                            ? "text-amber-300"
                            : "text-rose-400"
                      }
                    >
                      {h.choice.quality === "grounded"
                        ? "Calm"
                        : h.choice.quality === "mixed"
                          ? "Closer"
                          : "Old habit"}
                    </span>
                  </div>
                  <div className="text-xs text-zinc-200">{h.choice.label}</div>
                  <div className="text-[11px] text-zinc-500">{h.choice.insight}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="hidden sm:block divide-y divide-white/[0.06] border-y border-white/[0.06]">
          {stepHistory.map((h) => (
            <div key={h.step} className="py-4 space-y-1">
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="text-zinc-500">Turn {h.step}</span>
                <span
                  className={
                    h.choice.quality === "grounded"
                      ? "text-emerald-400"
                      : h.choice.quality === "mixed"
                        ? "text-amber-300"
                        : "text-rose-400"
                  }
                >
                  {h.choice.quality === "grounded"
                    ? "Calm"
                    : h.choice.quality === "mixed"
                      ? "Closer"
                      : "Old habit"}
                </span>
              </div>
              <div className="text-xs text-zinc-200">{h.choice.label}</div>
              <div className="text-[11px] text-zinc-500">{h.choice.insight}</div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={startRandomScenario}
            className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 px-5 py-2.5 sm:py-2 text-xs font-medium hover:bg-white cursor-pointer"
          >
            <Shuffle className="h-3.5 w-3.5" />
            <span className="sm:hidden">Next random</span>
            <span className="hidden sm:inline">Choose for me</span>
          </button>
          <button
            type="button"
            onClick={() => startScenario(activeScenario)}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-4 py-2.5 sm:py-2 text-xs text-zinc-200 hover:bg-white/[0.05] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Try again
          </button>
          <button
            type="button"
            onClick={() => setActiveScenario(null)}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-4 py-2.5 sm:py-2 text-xs text-zinc-200 hover:bg-white/[0.05] cursor-pointer"
          >
            All scenarios
          </button>
          <Link
            href="/"
            className="hidden sm:inline-block px-3 py-2 text-xs text-zinc-500 hover:text-zinc-200"
          >
            Summary
          </Link>
        </div>
      </motion.div>
    );
  }

  // ==================== SCENARIO PICKER ====================
  if (loading) {
    return (
      <div className="space-y-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2">
            <div className="h-8 w-36 rounded-xl mirror-shimmer" />
            <div className="h-4 w-80 max-w-full rounded-lg mirror-shimmer" />
          </div>
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-32 rounded-full mirror-shimmer" />
            <div className="h-9 w-36 rounded-full mirror-shimmer" />
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-40 rounded-2xl mirror-shimmer" />
          ))}
        </div>
      </div>
    );
  }

  const avgPracticeScore = sessions.length
    ? Math.round(sessions.reduce((s, r) => s + r.score, 0) / sessions.length)
    : null;

  const bestScoreByScenario = new Map<string, number>();
  for (const s of sessions) {
    const prev = bestScoreByScenario.get(s.scenarioId);
    if (prev === undefined || s.score > prev) {
      bestScoreByScenario.set(s.scenarioId, s.score);
    }
  }

  const featuredScenarios = [...FEATURED_SCENARIOS].sort((a, b) => {
    const aRec = recommendedDims.includes(a.dimension) ? 1 : 0;
    const bRec = recommendedDims.includes(b.dimension) ? 1 : 0;
    return bRec - aRec;
  });

  const orderedDimensions = [...ASSESSMENT_DIMENSIONS].sort((a, b) => {
    const aRec = recommendedDims.includes(a.id) ? 1 : 0;
    const bRec = recommendedDims.includes(b.id) ? 1 : 0;
    return bRec - aRec;
  });

  const visibleDimensionGroups = orderedDimensions
    .filter((dim) => dimensionFilter === "all" || dim.id === dimensionFilter)
    .map((dim) => ({
      dim,
      scenarios: EXTRA_SCENARIO_CATALOG.filter((s) => s.dimension === dim.id),
    }))
    .filter((group) => group.scenarios.length > 0);

  return (
    <div className="space-y-5 sm:space-y-10">
      {/* Mobile Compact Utility Row (eliminates duplicate title & 2-row stats wall) */}
      <div className="flex sm:hidden items-center justify-between gap-2">
        <div className="min-w-0 text-xs text-zinc-400 truncate">
          {sessions.length > 0 ? (
            <>
              <span className="font-mono text-zinc-100">{sessions.length}</span>{" "}
              <span>practiced</span>
              <span className="mx-1.5 text-zinc-600">·</span>
              <span className="font-mono text-emerald-300">{avgPracticeScore}%</span>{" "}
              <span>calm</span>
            </>
          ) : (
            <span>1-min everyday rehearsals</span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={startRandomScenario}
            className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-3 py-1.5 text-xs font-medium transition cursor-pointer shrink-0"
          >
            <Shuffle className="h-3.5 w-3.5" />
            Random
          </button>
          {!isWebMode() && (
            <button
              type="button"
              onClick={() => {
                setGenError(null);
                setCustomModalOpen(true);
                sfx.tick(560);
              }}
              aria-label="Build a Custom Scenario"
              title="Custom Scenario"
              className="inline-flex items-center justify-center rounded-full border border-white/12 bg-white/[0.04] hover:bg-white/[0.08] h-8 w-8 text-zinc-200 transition cursor-pointer shrink-0"
            >
              <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
            </button>
          )}
        </div>
      </div>

      {/* Desktop Header */}
      <div className="hidden sm:flex items-end justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <h1 className="font-sans font-medium text-2xl tracking-tight text-zinc-50">
            Scenarios
          </h1>
          <p className="text-sm text-zinc-500">
            One-minute everyday conversations to rehearse calm, honest responses.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={startRandomScenario}
            className="inline-flex items-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-2 text-xs font-medium transition cursor-pointer shrink-0"
          >
            <Shuffle className="h-3.5 w-3.5" />
            Choose for me
          </button>

          <Link
            href="/flashcards"
            onClick={() => sfx.tick(540)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.03] hover:bg-white/[0.08] px-4 py-2 text-xs text-zinc-200 transition shrink-0"
          >
            <Layers className="h-3.5 w-3.5 text-emerald-300/90" />
            Practice Deck
          </Link>

          {!isWebMode() && (
            <button
              type="button"
              onClick={() => {
                setGenError(null);
                setCustomModalOpen(true);
                sfx.tick(560);
              }}
              aria-label="Build a Custom Scenario"
              title="Custom Scenario"
              className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] hover:bg-white/[0.08] px-4 py-2 text-xs text-zinc-200 transition cursor-pointer shrink-0"
            >
              <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
              Custom Scenario
            </button>
          )}
        </div>
      </div>

      {/* Primary Practice Mode Switcher: 18 Natural Text Threads vs. Branching Scenes */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div
          role="tablist"
          aria-label="Scenario format"
          className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] p-1 text-xs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={studioTab === "threads"}
            onClick={() => {
              sfx.tick(520);
              setStudioTab("threads");
            }}
            className={`rounded-full px-3.5 py-1.5 font-medium transition cursor-pointer ${
              studioTab === "threads"
                ? "bg-zinc-100 text-zinc-950"
                : "text-zinc-400 hover:text-zinc-100"
            }`}
          >
            Text Threads (18)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={studioTab === "scenes"}
            onClick={() => {
              sfx.tick(560);
              setStudioTab("scenes");
            }}
            className={`rounded-full px-3.5 py-1.5 font-medium transition cursor-pointer ${
              studioTab === "scenes"
                ? "bg-zinc-100 text-zinc-950"
                : "text-zinc-400 hover:text-zinc-100"
            }`}
          >
            Branching Scenes
          </button>
        </div>
      </div>

      {studioTab === "threads" ? (
        <TextThreadsPlayer />
      ) : (
        <>

      {genError && (
        <div className="text-xs text-rose-300 border border-rose-500/20 bg-rose-500/10 rounded-xl px-4 py-2.5">
          {genError}
        </div>
      )}

      {/* Desktop Stats Bar */}
      {sessions.length > 0 && (
        <div className="hidden sm:flex flex-wrap items-center gap-6 border-y border-white/[0.06] py-4 text-xs">
          <div>
            <span className="text-zinc-500 mr-2">Practiced</span>
            <span className="font-mono text-zinc-100">{sessions.length}</span>
          </div>
          <div>
            <span className="text-zinc-500 mr-2">Calm avg</span>
            <span className="font-mono text-emerald-300">{avgPracticeScore}%</span>
          </div>
          <div>
            <span className="text-zinc-500 mr-2">Last</span>
            <span className="text-zinc-300">
              {sessions[0].scenarioTitle} ({sessions[0].score}%)
            </span>
          </div>
        </div>
      )}

      {/* 6 Featured Scenario Cards (Horizontal Snap Rail on Mobile, 2-Col Grid on Desktop) */}
      <section className="space-y-3 sm:space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-[11px] sm:text-xs uppercase tracking-[0.14em] text-zinc-500 font-medium">
            Featured
          </h2>
          <span className="md:hidden text-[11px] text-zinc-500">Swipe for more</span>
          <span className="hidden md:inline text-xs text-zinc-500">1 per skill</span>
        </div>

        <div className="flex md:grid md:grid-cols-2 gap-3 md:gap-4 overflow-x-auto md:overflow-visible snap-x snap-mandatory no-scrollbar -mx-4 px-4 md:mx-0 md:px-0 pb-1 md:pb-0">
          {featuredScenarios.map((scenario, idx) => {
            const isRecommended = recommendedDims.includes(scenario.dimension);
            const isTopPick = idx === 0 && isRecommended;
            const bestScore = bestScoreByScenario.get(scenario.id);

            return (
              <button
                key={scenario.id}
                type="button"
                onClick={() => startScenario(scenario)}
                className="group mirror-card rounded-2xl hover:border-[var(--border-strong)] md:hover:-translate-y-0.5 p-4 md:p-5 text-left transition duration-200 space-y-2.5 md:space-y-3 cursor-pointer flex flex-col justify-between w-[82vw] max-w-[296px] md:w-auto md:max-w-none shrink-0 snap-start"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1.5 sm:gap-2 text-zinc-400">
                      <span
                        className={`inline-flex h-5 w-5 items-center justify-center rounded-full ${
                          isRecommended
                            ? "bg-amber-500/15 text-amber-300"
                            : "bg-emerald-500/12 text-emerald-400"
                        }`}
                      >
                        <DimensionIcon dimension={scenario.dimension} className="h-3 w-3" />
                      </span>
                      <TermTooltip
                        title={scenario.dimensionLabel}
                        definition={DIMENSION_TOOLTIPS[scenario.dimension]}
                      >
                        <span>{scenario.dimensionLabel}</span>
                      </TermTooltip>
                    </span>

                    {/* Mobile compact right cue: Top pick on #1 only, otherwise score or ~1 min */}
                    <span className="md:hidden">
                      {isTopPick ? (
                        <span className="text-amber-300 font-medium">Top pick</span>
                      ) : bestScore !== undefined ? (
                        <span className="font-mono text-emerald-300">{bestScore}%</span>
                      ) : (
                        <span className="font-mono text-zinc-500">~1 min</span>
                      )}
                    </span>

                    {/* Desktop badge */}
                    {isRecommended && (
                      <span className="hidden md:inline text-amber-300 font-medium">
                        Suggested for you
                      </span>
                    )}
                  </div>

                  {/* Mobile layout: Title + Vignette paired cleanly, full-width 2-line hook underneath */}
                  <div className="md:hidden space-y-2">
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="font-serif-soft text-[17px] leading-snug text-zinc-50 min-w-0 flex-1">
                        {scenario.title}
                      </div>
                      <ScenarioVignette
                        scenarioId={scenario.id}
                        dimension={scenario.dimension}
                        size="sm"
                        className="shrink-0 opacity-85"
                      />
                    </div>
                    <p className="text-xs text-zinc-400 leading-relaxed line-clamp-2">
                      {scenario.hook}
                    </p>
                  </div>

                  {/* Desktop layout */}
                  <div className="hidden md:flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1.5 flex-1">
                      <div className="font-serif-soft text-lg text-zinc-50 group-hover:text-zinc-100 transition">
                        {scenario.title}
                      </div>
                      <p className="text-xs text-zinc-400 leading-relaxed">
                        {scenario.hook}
                      </p>
                    </div>
                    <ScenarioVignette
                      scenarioId={scenario.id}
                      dimension={scenario.dimension}
                      size="sm"
                      className="shrink-0 opacity-85 group-hover:opacity-100 transition-opacity"
                    />
                  </div>
                </div>

                {/* Desktop Footer (hidden on mobile since whole card is tappable & meta is up top) */}
                <div className="hidden md:flex items-center justify-between pt-2 text-xs text-zinc-500 border-t border-[var(--border-subtle)]">
                  <span className="font-mono text-[11px]">
                    {bestScore !== undefined ? `${bestScore}% calm` : scenario.durationLabel}
                  </span>
                  <span className="inline-flex items-center gap-1 text-zinc-200 font-medium transition">
                    Start{" "}
                    <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Saved Custom Scenarios (Local Mac) */}
      {customScenarios.length > 0 && (
        <section className="space-y-3 border-t border-[var(--border-subtle)] pt-5 sm:pt-8">
          <div className="flex items-center justify-between">
            <h2 className="text-[11px] sm:text-xs uppercase tracking-[0.14em] text-zinc-500 font-medium">
              Your Custom Scenarios
            </h2>
            <span className="text-xs text-zinc-500">
              {customScenarios.length} saved
            </span>
          </div>

          <div className="mirror-card rounded-2xl divide-y divide-[var(--border-subtle)] overflow-hidden">
            {customScenarios.map((scenario) => {
              const bestScore = bestScoreByScenario.get(scenario.id);
              return (
                <div
                  key={scenario.id}
                  className="group w-full px-4 py-3 sm:px-5 sm:py-4 hover:bg-white/[0.03] transition flex items-center justify-between gap-3 sm:gap-4"
                >
                  <button
                    type="button"
                    onClick={() => startScenario(scenario)}
                    className="min-w-0 flex-1 text-left space-y-0.5 sm:space-y-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-lg"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-serif-soft text-[15px] sm:text-base text-zinc-100 group-hover:text-zinc-50 transition">
                        {scenario.title}
                      </span>
                      <span className="rounded-full bg-white/[0.04] px-2 py-0.5 text-[10px] text-zinc-400">
                        {scenario.dimensionLabel}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400 leading-relaxed line-clamp-1 sm:line-clamp-none">
                      {scenario.hook}
                    </p>
                  </button>

                  <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
                    {bestScore !== undefined && (
                      <span className="rounded-full bg-emerald-500/12 text-emerald-300 font-mono text-[11px] px-2 py-0.5">
                        {bestScore}%
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={(e) => deleteCustomScenario(scenario.id, e)}
                      className="rounded-lg p-1.5 text-zinc-500 hover:text-rose-300 hover:bg-rose-500/10 transition cursor-pointer"
                      title="Delete custom scenario"
                      aria-label={`Delete ${scenario.title}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => startScenario(scenario)}
                      aria-label={`Start ${scenario.title}`}
                      className="rounded-lg p-1 text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
                    >
                      <ArrowRight className="h-4 w-4 group-hover:translate-x-0.5 transition" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* More Scenarios Grouped by Dimension */}
      <section className="space-y-4 sm:space-y-6 border-t border-[var(--border-subtle)] pt-5 sm:pt-9">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
          <div className="flex items-baseline justify-between sm:block sm:space-y-1">
            <h2 className="text-[11px] sm:text-xl uppercase sm:normal-case tracking-[0.14em] sm:tracking-normal font-medium sm:font-serif-soft text-zinc-500 sm:text-zinc-100">
              <span className="sm:hidden">By Skill</span>
              <span className="hidden sm:inline">More Scenarios</span>
            </h2>
            <p className="text-[11px] sm:text-xs text-zinc-500">
              {EXTRA_SCENARIO_CATALOG.length} scenarios
            </p>
          </div>

          {/* Calm Dimension Filter Pills */}
          <div className="flex flex-nowrap overflow-x-auto no-scrollbar -mx-4 px-4 pb-0.5 sm:mx-0 sm:px-0 sm:pb-0 sm:flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setDimensionFilter("all");
                sfx.tick(520);
              }}
              className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-xs transition cursor-pointer ${
                dimensionFilter === "all"
                  ? "bg-zinc-100 text-zinc-950 font-medium"
                  : "border border-[var(--border-subtle)] text-zinc-400 hover:text-zinc-200 hover:border-[var(--border-strong)]"
              }`}
            >
              All
            </button>
            {orderedDimensions.map((dim) => {
              const active = dimensionFilter === dim.id;
              return (
                <button
                  key={dim.id}
                  type="button"
                  onClick={() => {
                    setDimensionFilter(dim.id);
                    sfx.tick(540);
                  }}
                  className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs transition cursor-pointer ${
                    active
                      ? "bg-zinc-100 text-zinc-950 font-medium"
                      : "border border-[var(--border-subtle)] text-zinc-400 hover:text-zinc-200 hover:border-[var(--border-strong)]"
                  }`}
                >
                  <DimensionIcon dimension={dim.id} className="h-3 w-3" />
                  {dim.shortLabel}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-4 sm:space-y-6">
          {visibleDimensionGroups.map(({ dim, scenarios }) => {
            const isRecommended = recommendedDims.includes(dim.id);
            const completedCount = scenarios.filter(
              (s) => bestScoreByScenario.get(s.id) !== undefined
            ).length;

            return (
              <div key={dim.id} className="space-y-2 sm:space-y-2.5">
                <div className="flex items-center justify-between gap-3 px-0.5 sm:px-1">
                  <div className="flex items-center gap-2 sm:gap-2.5 text-xs sm:text-sm">
                    <span
                      className={`inline-flex h-5 w-5 sm:h-6 sm:w-6 items-center justify-center rounded-full ${
                        isRecommended
                          ? "bg-amber-500/15 text-amber-300"
                          : "bg-emerald-500/12 text-emerald-400"
                      }`}
                    >
                      <DimensionIcon dimension={dim.id} className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                    </span>
                    <TermTooltip
                      title={dim.label}
                      definition={DIMENSION_TOOLTIPS[dim.id]}
                    >
                      <span className="font-medium text-zinc-200">{dim.shortLabel}</span>
                    </TermTooltip>
                    {isRecommended && (
                      <span className="hidden sm:inline text-[11px] text-amber-300 font-medium">
                        · Suggested
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-[11px] text-zinc-500">
                    {completedCount > 0
                      ? `${completedCount}/${scenarios.length}`
                      : `${scenarios.length}`}
                  </span>
                </div>

                <div className="mirror-card cv-auto rounded-2xl divide-y divide-[var(--border-subtle)] overflow-hidden">
                  {scenarios.map((scenario) => {
                    const bestScore = bestScoreByScenario.get(scenario.id);
                    return (
                      <button
                        key={scenario.id}
                        type="button"
                        onMouseEnter={() => void prefetchExtraScenarioChunk(scenario.chunk)}
                        onFocus={() => void prefetchExtraScenarioChunk(scenario.chunk)}
                        onClick={() => void startExtraScenario(scenario)}
                        className="group w-full px-4 py-3 sm:px-5 sm:py-4 text-left hover:bg-white/[0.03] transition flex items-center justify-between gap-3 sm:gap-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring)]"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <ScenarioVignette
                            scenarioId={scenario.id}
                            dimension={scenario.dimension}
                            size="sm"
                            className="hidden sm:inline-flex shrink-0 opacity-80 group-hover:opacity-100 transition-opacity"
                          />
                          <div className="min-w-0 space-y-0.5 sm:space-y-1">
                            <div className="font-serif-soft text-[15px] sm:text-base text-zinc-100 group-hover:text-zinc-50 transition truncate">
                              {scenario.title}
                            </div>
                            <p className="text-xs text-zinc-400 leading-relaxed line-clamp-1 sm:line-clamp-none">
                              {scenario.hook}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                          {bestScore !== undefined ? (
                            <span className="rounded-full bg-emerald-500/12 text-emerald-300 font-mono text-[11px] px-2 sm:px-2.5 py-0.5">
                              {bestScore}%
                            </span>
                          ) : (
                            <span className="hidden sm:inline font-mono text-[11px] text-zinc-500">
                              ~1 min
                            </span>
                          )}
                          <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-zinc-500 group-hover:text-zinc-200 group-hover:translate-x-0.5 transition" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>
        </>
      )}

      {/* Custom Scenario Setup Modal (Portaled to document.body) */}
      {mounted &&
        createPortal(
          <AnimatePresence>
            {customModalOpen && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={TRANSITION_BACKDROP}
                onClick={() => {
                  if (!generating) setCustomModalOpen(false);
                }}
                className="fixed inset-0 z-[95] flex items-start justify-center bg-black/55 backdrop-blur-sm p-3 sm:p-6 overflow-y-auto overscroll-contain"
              >
                <motion.div
                  initial={{ opacity: 0, y: 10, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.98 }}
                  transition={TRANSITION_MODAL}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-xl rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 sm:p-7 shadow-2xl space-y-5 my-auto"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <h2 className="font-serif-soft text-xl text-zinc-50">
                        Build a Custom Scenario
                      </h2>
                      <p className="text-xs text-zinc-400">
                        Describe a real moment you want to rehearse, or pick one of your Patterns.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={generating}
                      onClick={() => setCustomModalOpen(false)}
                      aria-label="Close"
                      className="rounded-full p-2 text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer disabled:opacity-40"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  {generating ? (
                    <div className="py-10 text-center space-y-4">
                      <div className="flex items-center justify-center gap-2">
                        {[0, 1, 2].map((i) => (
                          <motion.span
                            key={i}
                            animate={{
                              opacity: [0.3, 0.95, 0.3],
                              scale: [0.88, 1.14, 0.88],
                            }}
                            transition={{
                              duration: 2.0,
                              repeat: Infinity,
                              delay: i * 0.28,
                              ease: "easeInOut",
                            }}
                            className="h-2.5 w-2.5 rounded-full bg-emerald-400/85"
                          />
                        ))}
                      </div>
                      <div className="space-y-1">
                        <div className="font-serif-soft text-lg text-zinc-100">
                          Crafting your 3-turn conversation...
                        </div>
                        <p className="text-xs text-zinc-500">
                          Running privately on your Mac via Ollama.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <>
                      <textarea
                        rows={3}
                        value={customSituation}
                        onChange={(e) => setCustomSituation(e.target.value)}
                        onKeyDown={(e) =>
                          handleActionModEnter(
                            e,
                            () => void generateCustomScenario(),
                            Boolean(customSituation.trim()) && !generating
                          )
                        }
                        placeholder="e.g., Telling my mom I need a quiet weekend without feeling guilty, or bringing up a hurt feeling with my partner..."
                        maxLength={420}
                        className="w-full rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-4 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[var(--border-strong)] leading-relaxed"
                      />

                      {softSpots.length > 0 && (
                        <div className="space-y-2">
                          <div className="text-xs text-zinc-500">
                            Or start from a Pattern
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {softSpots.slice(0, 6).map((spot) => {
                              const active = selectedSoftSpot?.id === spot.id;
                              return (
                                <button
                                  key={spot.id}
                                  type="button"
                                  onClick={() => {
                                    sfx.tick(540);
                                    if (active) {
                                      setSelectedSoftSpot(null);
                                    } else {
                                      setSelectedSoftSpot(spot);
                                      if (!customSituation.trim()) {
                                        setCustomSituation(spot.title);
                                      }
                                      if (
                                        spot.dimension &&
                                        ASSESSMENT_DIMENSIONS.some(
                                          (d) => d.id === spot.dimension
                                        )
                                      ) {
                                        setCustomDim(spot.dimension as DimensionId);
                                      }
                                    }
                                  }}
                                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs border transition cursor-pointer ${
                                    active
                                      ? "border-amber-400/50 bg-amber-500/18 text-amber-100 font-medium"
                                      : "border-transparent bg-white/[0.03] text-zinc-300 hover:bg-white/[0.06]"
                                  }`}
                                >
                                  <Feather className="h-3 w-3 text-amber-300 shrink-0" />
                                  <span className="truncate max-w-[230px]">{spot.title}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <div className="space-y-2">
                        <div className="text-xs text-zinc-500">Skill to practice</div>
                        <div className="flex flex-wrap gap-1.5">
                          {ASSESSMENT_DIMENSIONS.map((dim) => {
                            const active = customDim === dim.id;
                            return (
                              <button
                                key={dim.id}
                                type="button"
                                onClick={() => {
                                  setCustomDim(dim.id);
                                  sfx.tick(520);
                                }}
                                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs border transition cursor-pointer ${
                                  active
                                    ? "border-emerald-400/50 bg-emerald-500/18 text-emerald-100 font-medium"
                                    : "border-transparent bg-white/[0.03] text-zinc-400 hover:text-zinc-200"
                                }`}
                              >
                                <DimensionIcon dimension={dim.id} className="h-3 w-3" />
                                {dim.shortLabel}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {genError && (
                        <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-200">
                          {genError}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
                        <Link
                          href="/talk"
                          onClick={() => {
                            setCustomModalOpen(false);
                            sfx.tick(520);
                          }}
                          className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-100 transition"
                        >
                          <MessageCircleHeart className="h-3.5 w-3.5 text-emerald-400" />
                          Prefer open conversation? Open Talk →
                        </Link>

                        <button
                          type="button"
                          onClick={generateCustomScenario}
                          className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2 text-xs font-medium transition cursor-pointer"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          Create Scenario
                          <kbd className="hidden sm:inline font-mono text-[10px] opacity-55">
                            {submitShortcut}
                          </kbd>
                        </button>
                      </div>
                    </>
                  )}
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
