"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { radialGlow } from "@/lib/glow";
import { AnimatePresence, motion } from "framer-motion";
import {
  EASE_PEACE,
  SPRING_GENTLE,
  TRANSITION_PAGE,
} from "@/lib/motion";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  History,
  RotateCcw,
  Sparkles,
  Wind,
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
import { getPersonalNames, subscribePersonalNames } from "@/lib/appSpace";
import {
  getWorkspacePrefs,
  subscribeWorkspacePrefs,
  updateWorkspacePrefs,
} from "@/lib/workspacePrefs";
import { audioSanctuary } from "@/lib/audioController";
import { readDraft, useAutoDraft } from "@/lib/draftStore";
import { sfx } from "@/lib/sfx";
import { showCalmToast } from "@/lib/toastStore";
import { isWebMode, webListMarkers, webUpdateMarker } from "@/lib/webStore";
import {
  ArchetypeIcon,
  getArchetypeIconToneClass,
} from "@/components/ArchetypeIcons";
import { ArchetypeGuideModal } from "@/components/ArchetypeGuideModal";
import { DraftRestoredPill } from "@/components/DraftRestoredPill";
import { LensesGrid } from "@/components/LensesGrid";
import { PatternStatusGlyph } from "@/components/PatternStatusGlyph";
import { DimensionIcon } from "@/components/SemanticIcons";
import { getArchetypeGuide } from "@/modules/assessment/archetypes";
import { SpeakButton } from "@/components/SpeakButton";
import { StatusPill } from "@/components/StatusPill";
import { TermTooltip } from "@/components/TermTooltip";
import type { MarkerStatus, MaturityMarker } from "@/types/mirror";
import {
  ASSESSMENT_DIMENSIONS,
  ASSESSMENT_QUESTIONS,
  getQuestionsForMode,
  inferAttemptModeLabel,
  QUICK_ASSESSMENT_QUESTIONS,
} from "../questions";
import { DIMENSION_TOOLTIPS, getDimensionBand } from "../frameworks";
import {
  computeEmotionalMaturityAge,
  evaluateAssessment,
  formatAssessmentMarkdown,
} from "../scoring";
import { computeMarkerAlignments } from "../markerAlignment";
import { loadAssessmentAttempts, saveAssessmentAttempt } from "../storage";
import type {
  AssessmentAttempt,
  AssessmentMode,
  DimensionId,
  LikertValue,
} from "../types";

type Stage = "intro" | "feeling" | "depth" | "quiz" | "results";

const CIRCLE_SCALE: {
  value: LikertValue;
  label: string;
  sizeClass: string;
  activeClass: string;
  hoverClass: string;
}[] = [
  {
    value: 1,
    label: "Never",
    sizeClass: "h-12 w-12 sm:h-14 sm:w-14",
    activeClass: "border-cyan-400 bg-cyan-400/80 scale-105 shadow-[0_0_18px_rgba(163,178,186,0.28)]",
    hoverClass: "hover:border-cyan-400/70 hover:bg-cyan-400/12",
  },
  {
    value: 2,
    label: "Rarely",
    sizeClass: "h-9 w-9 sm:h-11 sm:w-11",
    activeClass: "border-amber-400 bg-amber-400/80 scale-105 shadow-[0_0_16px_rgba(217,194,165,0.28)]",
    hoverClass: "hover:border-amber-400/70 hover:bg-amber-400/12",
  },
  {
    value: 3,
    label: "Sometimes",
    sizeClass: "h-7 w-7 sm:h-8 sm:w-8",
    activeClass: "border-zinc-400 bg-zinc-400/75 scale-105",
    hoverClass: "hover:border-zinc-400/70 hover:bg-zinc-400/15",
  },
  {
    value: 4,
    label: "Often",
    sizeClass: "h-9 w-9 sm:h-11 sm:w-11",
    activeClass: "border-emerald-400/90 bg-emerald-400/75 scale-105 shadow-[0_0_16px_rgba(155,168,142,0.28)]",
    hoverClass: "hover:border-emerald-400/70 hover:bg-emerald-400/12",
  },
  {
    value: 5,
    label: "Always",
    sizeClass: "h-12 w-12 sm:h-14 sm:w-14",
    activeClass: "border-emerald-400 bg-emerald-400/90 scale-105 shadow-[0_0_18px_rgba(155,168,142,0.34)]",
    hoverClass: "hover:border-emerald-400/70 hover:bg-emerald-400/15",
  },
];

function formatShortDate(iso: string) {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return iso.slice(0, 10);
  }
}

function formatRelativeReflectionDate(iso: string) {
  try {
    const then = new Date(iso);
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfThen = new Date(then.getFullYear(), then.getMonth(), then.getDate()).getTime();
    const diffDays = Math.round((startOfToday - startOfThen) / 86_400_000);
    if (diffDays === 0) return "Today";
    if (diffDays === 1) return "Yesterday";
    if (diffDays > 1 && diffDays <= 6) return `${diffDays} days ago`;
    return formatShortDate(iso);
  } catch {
    return formatShortDate(iso);
  }
}

export function AssessmentFlow() {
  const [stage, setStage] = useState<Stage>("intro");
  const [feelingCareOpen, setFeelingCareOpen] = useState(false);
  const [attempts, setAttempts] = useState<AssessmentAttempt[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [myName, setMyName] = useState("");

  // Quiz state (defaults to Short 18-question mode for low friction)
  const [quizMode, setQuizMode] = useState<AssessmentMode>("quick");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, LikertValue>>({});
  const [hoveredVal, setHoveredVal] = useState<LikertValue | null>(null);
  const [advancing, setAdvancing] = useState(false);
  const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeQuestions = useMemo(() => getQuestionsForMode(quizMode), [quizMode]);

  // Results state
  const [activeAttemptId, setActiveAttemptId] = useState<string | null>(null);
  const [resultsTab, setResultsTab] = useState<
    "overview" | "lenses" | "scripts" | "growth"
  >("overview");
  const [showPastAttempts, setShowPastAttempts] = useState(false);
  const [archetypeModalOpen, setArchetypeModalOpen] = useState(false);
  const [copiedMd, setCopiedMd] = useState(false);
  const [copiedScriptId, setCopiedScriptId] = useState<string | null>(null);
  const [markers, setMarkers] = useState<MaturityMarker[]>([]);
  const [syncingMarkerId, setSyncingMarkerId] = useState<number | null>(null);
  const [syncedMarkerIds, setSyncedMarkerIds] = useState<number[]>([]);
  const [showScores, setShowScores] = useState(false);

  useEffect(() => {
    setShowScores(getWorkspacePrefs().showScores);
    return subscribeWorkspacePrefs(() => {
      setShowScores(getWorkspacePrefs().showScores);
    });
  }, []);

  const quizDraft = useAutoDraft(
    "self_check_quiz",
    { mode: quizMode, currentIndex, answers },
    {
      enabled: stage === "quiz",
      isEmpty: (d) => Object.keys(d.answers).length === 0,
    }
  );

  useEffect(() => {
    const saved = readDraft<{
      mode?: AssessmentMode;
      currentIndex?: number;
      answers?: Record<number, LikertValue>;
    }>("self_check_quiz");
    if (saved?.data?.answers && Object.keys(saved.data.answers).length > 0) {
      const restoredMode: AssessmentMode =
        saved.data.mode === "thorough" ? "thorough" : "quick";
      const pool = getQuestionsForMode(restoredMode);
      setQuizMode(restoredMode);
      setAnswers(saved.data.answers);
      const safeIdx = Math.min(
        pool.length - 1,
        Math.max(0, Number(saved.data.currentIndex ?? 0))
      );
      setCurrentIndex(safeIdx);
      setStage("quiz");
      quizDraft.markHydrated(saved.updatedAt);
    } else {
      quizDraft.markHydrated(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setMyName(getPersonalNames().myName.trim());
    const unsubNames = subscribePersonalNames((n) => setMyName(n.myName.trim()));

    loadAssessmentAttempts()
      .then((list) => setAttempts(list))
      .finally(() => setLoadingHistory(false));

    if (isWebMode()) {
      setMarkers(webListMarkers().markers);
    } else {
      fetch("/api/markers")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.markers) setMarkers(d.markers);
        })
        .catch(() => {});
    }

    return () => {
      unsubNames();
      if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    };
  }, []);

  const latestAttempt = attempts[0] ?? null;

  const activeAttempt = useMemo(() => {
    if (!attempts.length) return null;
    if (activeAttemptId) {
      return attempts.find((a) => a.id === activeAttemptId) ?? attempts[0];
    }
    return attempts[0];
  }, [attempts, activeAttemptId]);

  const previousAttempt = useMemo(() => {
    if (!activeAttempt) return null;
    const idx = attempts.findIndex((a) => a.id === activeAttempt.id);
    if (idx === -1 || idx + 1 >= attempts.length) return null;
    return attempts[idx + 1];
  }, [attempts, activeAttempt]);

  const activeEvaluation = useMemo(() => {
    if (!activeAttempt) return null;
    return evaluateAssessment(activeAttempt.answers);
  }, [activeAttempt]);

  const startNewQuiz = (modeOverride?: AssessmentMode) => {
    if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    if (modeOverride) setQuizMode(modeOverride);
    quizDraft.clearNow();
    setAnswers({});
    setCurrentIndex(0);
    setAdvancing(false);
    setFeelingCareOpen(false);
    setStage("quiz");
    sfx.tick(580);
  };

  const viewLastResults = () => {
    if (!latestAttempt) return;
    setActiveAttemptId(latestAttempt.id);
    setStage("results");
    sfx.tick(540);
  };

  const completeQuiz = useCallback(async (finalAnswers: Record<number, LikertValue>) => {
    const evaluated = evaluateAssessment(finalAnswers);
    const dimensionScores = evaluated.dimensions.reduce(
      (acc, d) => {
        acc[d.dimension] = d.percent;
        return acc;
      },
      {} as Record<DimensionId, number>
    );

    const { attempt, attempts: nextAttempts } = await saveAssessmentAttempt({
      overallScore: evaluated.overallScore,
      dimensionScores,
      answers: finalAnswers,
      archetypeName: evaluated.archetype.name,
    });

    quizDraft.clearNow();
    setAttempts(nextAttempts);
    setActiveAttemptId(attempt.id);
    setStage("results");
    sfx.chime();
  }, [quizDraft]);

  const handleSelectOption = useCallback(
    (value: LikertValue) => {
      if (advancing) return;
      const question = activeQuestions[currentIndex];
      if (!question) return;

      const updatedAnswers: Record<number, LikertValue> = {
        ...answers,
        [question.id]: value,
      };
      setAnswers(updatedAnswers);
      setAdvancing(true);
      sfx.tick(420 + value * 45);

      advanceTimerRef.current = setTimeout(() => {
        setHoveredVal(null);
        if (currentIndex + 1 < activeQuestions.length) {
          setCurrentIndex((i) => i + 1);
          setAdvancing(false);
        } else {
          setAdvancing(false);
          completeQuiz(updatedAnswers);
        }
      }, 260);
    },
    [activeQuestions, advancing, answers, completeQuiz, currentIndex]
  );

  const handleBack = useCallback(() => {
    if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    setAdvancing(false);
    if (currentIndex > 0) {
      setCurrentIndex((i) => i - 1);
      sfx.tick(400);
    } else {
      setStage("intro");
      sfx.tick(380);
    }
  }, [currentIndex]);

  // Auto-speak current Self-Check question gently AFTER the card transition
  // finishes and the user's eyes have time to settle on the new words.
  // Pre-synthesize the next question quietly in the background.
  useEffect(() => {
    if (stage !== "quiz") {
      audioSanctuary.stopSpeaking();
      return;
    }
    const q = activeQuestions[currentIndex];
    if (q) {
      audioSanctuary.speak(q.text, { delayMs: 720 });
    }
    const nextQ = activeQuestions[currentIndex + 1];
    if (nextQ) {
      audioSanctuary.prefetch(nextQ.text);
    }
    return () => {
      audioSanctuary.stopSpeaking();
    };
  }, [stage, currentIndex, activeQuestions]);

  // Subtle keyboard navigation in Quiz stage (1-5 to select, Backspace to step back)
  useEffect(() => {
    if (stage !== "quiz") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key >= "1" && e.key <= "5") {
        e.preventDefault();
        handleSelectOption(Number(e.key) as LikertValue);
      } else if (e.key === "Backspace") {
        e.preventDefault();
        handleBack();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [stage, handleSelectOption, handleBack]);

  const handleCopyMarkdown = async () => {
    if (!activeAttempt || !activeEvaluation) return;
    const md = formatAssessmentMarkdown(activeAttempt, activeEvaluation, previousAttempt);
    try {
      await navigator.clipboard.writeText(md);
      setCopiedMd(true);
      sfx.tick(620);
      setTimeout(() => setCopiedMd(false), 2200);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleCopyScript = async (id: string, script: string) => {
    try {
      await navigator.clipboard.writeText(script.replace(/^"|"$/g, ""));
      setCopiedScriptId(id);
      sfx.tick(580);
      setTimeout(() => setCopiedScriptId(null), 1800);
    } catch {
      // ignore
    }
  };

  const handleSyncMarkerStatus = async (
    markerId: number,
    nextStatus: MarkerStatus,
    dimensionLabel: string,
    score: number
  ) => {
    const targetMarker = markers.find((m) => m.id === markerId);
    const previousStatus = targetMarker?.status ?? null;
    const statusLabel =
      nextStatus.charAt(0).toUpperCase() + nextStatus.slice(1);

    const revertMarker = async () => {
      if (!previousStatus) return;
      if (isWebMode()) {
        const reverted = webUpdateMarker({
          id: markerId,
          status: previousStatus,
          historyNote: "Reverted from Deep Reflection sync",
        });
        setMarkers(reverted.markers);
        setSyncedMarkerIds((prev) => prev.filter((id) => id !== markerId));
        return;
      }
      setMarkers((prev) =>
        prev.map((m) =>
          m.id === markerId ? { ...m, status: previousStatus } : m
        )
      );
      setSyncedMarkerIds((prev) => prev.filter((id) => id !== markerId));
      const res = await fetch("/api/markers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: markerId,
          status: previousStatus,
          historyNote: "Reverted from Deep Reflection sync",
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setMarkers(data.markers || []);
      }
    };

    if (isWebMode()) {
      const data = webUpdateMarker({
        id: markerId,
        status: nextStatus,
        historyNote: `Aligned from Deep Reflection (${dimensionLabel} ${score}%)`,
      });
      setMarkers(data.markers);
      setSyncedMarkerIds((prev) =>
        prev.includes(markerId) ? prev : [...prev, markerId]
      );
      sfx.statusShift(nextStatus === "strong" || nextStatus === "building");
      showCalmToast({
        message: targetMarker
          ? `Marker #${targetMarker.number} -> ${statusLabel}`
          : `Updated marker -> ${statusLabel}`,
        tone: "sage",
        link: { label: "20 Markers", href: "/insights?tab=markers" },
        undo: previousStatus ? { onUndo: revertMarker } : undefined,
      });
      return;
    }

    // Optimistically reflect marker alignment immediately
    const prevMarkers = markers;
    const prevSynced = syncedMarkerIds;
    setMarkers((prev) =>
      prev.map((m) =>
        m.id === markerId
          ? { ...m, status: nextStatus, updatedAt: new Date().toISOString() }
          : m
      )
    );
    setSyncedMarkerIds((prev) =>
      prev.includes(markerId) ? prev : [...prev, markerId]
    );
    sfx.statusShift(nextStatus === "strong" || nextStatus === "building");

    setSyncingMarkerId(markerId);
    try {
      const res = await fetch("/api/markers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: markerId,
          status: nextStatus,
          historyNote: `Aligned from Deep Reflection (${dimensionLabel} ${score}%)`,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setMarkers(data.markers || []);
        showCalmToast({
          message: targetMarker
            ? `Marker #${targetMarker.number} -> ${statusLabel}`
            : `Updated marker -> ${statusLabel}`,
          tone: "sage",
          link: { label: "20 Markers", href: "/insights?tab=markers" },
          undo: previousStatus ? { onUndo: revertMarker } : undefined,
        });
      } else {
        setMarkers(prevMarkers);
        setSyncedMarkerIds(prevSynced);
      }
    } catch {
      setMarkers(prevMarkers);
      setSyncedMarkerIds(prevSynced);
    } finally {
      setSyncingMarkerId(null);
    }
  };

  // ==================== 1. INTRO STAGE (Pure Calm Focus on Begin Deep Reflection) ====================
  if (stage === "intro") {
    const firstName = myName.split(/\s+/)[0] || "";
    const latestAge = latestAttempt
      ? computeEmotionalMaturityAge(latestAttempt.overallScore)
      : null;
    const latestFocusDim = latestAttempt
      ? [...ASSESSMENT_DIMENSIONS]
          .map((d) => ({
            ...d,
            score: latestAttempt.dimensionScores[d.id] ?? 0,
          }))
          .sort((a, b) => a.score - b.score)[0]
      : null;

    // Fixed-size SVG ring geometry for recent reflection card (clean score, zero +%)
    const ringSize = 78;
    const ringStroke = 4;
    const ringRadius = (ringSize - ringStroke * 2) / 2;
    const ringCircumference = 2 * Math.PI * ringRadius;
    const latestScoreOffset = latestAttempt
      ? ringCircumference * (1 - Math.max(0, Math.min(100, latestAttempt.overallScore)) / 100)
      : ringCircumference;

    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={TRANSITION_PAGE}
        className="max-w-2xl mx-auto py-2 sm:py-8 space-y-6 sm:space-y-12"
      >
        {/* Focused Narrative Sanctuary Invitation */}
        <section className="flex flex-col items-center text-center space-y-4 sm:space-y-6">
          {/* Calm fixed-size luminous mirror emblem (self-contained glow box, zero clipping) */}
          <div className="relative flex h-24 w-24 sm:h-28 sm:w-28 items-center justify-center shrink-0">
            <span
              aria-hidden
              style={{
                background: radialGlow("153,167,141", 0.28),
              }}
              className="pointer-events-none absolute -inset-2 rounded-full mirror-breathe"
            />
            <span className="relative flex h-11 w-11 sm:h-13 sm:w-13 items-center justify-center rounded-full border border-emerald-300/25 bg-emerald-500/[0.08]">
              <span className="flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-full border border-emerald-200/25 bg-white/[0.03]">
                <span className="h-2 w-2 rounded-full bg-emerald-200/85" />
              </span>
            </span>
          </div>

          {/* Personal narrative prompt */}
          <div className="space-y-2 sm:space-y-3 max-w-lg">
            <div className="hidden sm:block text-xs uppercase tracking-[0.16em] text-zinc-500">
              Deep Reflection
            </div>
            <h1 className="font-serif-soft text-2xl sm:text-4xl text-zinc-50 leading-snug tracking-[-0.01em]">
              {latestAttempt
                ? firstName
                  ? `Take a quiet look inward, ${firstName}.`
                  : "Take a quiet look inward."
                : firstName
                  ? `How have you been moving lately, ${firstName}?`
                  : "How have you been moving lately?"}
            </h1>
            <p className="text-sm sm:text-base text-zinc-400 leading-relaxed">
              No schedule, no right answers - just an honest, unhurried reflection.
            </p>
          </div>

          {/* Single Clear Primary Focal CTA */}
          <div className="pt-1 sm:pt-2">
            <button
              type="button"
              onClick={() => {
                sfx.tick(540);
                setFeelingCareOpen(false);
                setStage("feeling");
              }}
              className="inline-flex items-center gap-2 sm:gap-2.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-6 sm:px-8 py-3 sm:py-3.5 text-sm sm:text-base font-medium shadow-[0_12px_32px_-12px_rgba(255,255,255,0.22)] transition cursor-pointer"
            >
              Begin Deep Reflection
              <ArrowRight className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
            </button>
          </div>
        </section>

        {/* Spacious, Visual & Stat-Forward Snapshot of Your Most Recent Reflection */}
        {!loadingHistory && latestAttempt ? (
          <motion.button
            type="button"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.45, ease: EASE_PEACE }}
            onClick={viewLastResults}
            className="group w-full rounded-3xl border border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.038] hover:border-[var(--border-strong)] p-4 sm:p-7 text-left transition-colors duration-300 cursor-pointer space-y-4 sm:space-y-5"
          >
            {/* Header Row: Score Ring (only when Show Numbers is on) + Archetype + See reflection */}
            <div className="flex items-center justify-between gap-3 sm:gap-4">
              <div className="flex items-center gap-3.5 sm:gap-5 min-w-0 flex-1">
                {showScores && (
                  <div className="relative flex h-[66px] w-[66px] sm:h-[78px] sm:w-[78px] shrink-0 items-center justify-center">
                    <svg
                      viewBox={`0 0 ${ringSize} ${ringSize}`}
                      className="h-full w-full -rotate-90"
                      aria-hidden
                    >
                      <circle
                        cx={ringSize / 2}
                        cy={ringSize / 2}
                        r={ringRadius}
                        fill="none"
                        stroke="var(--border-subtle)"
                        strokeWidth={ringStroke}
                      />
                      <motion.circle
                        cx={ringSize / 2}
                        cy={ringSize / 2}
                        r={ringRadius}
                        fill="none"
                        stroke="var(--theme-accent)"
                        strokeWidth={ringStroke}
                        strokeLinecap="round"
                        strokeDasharray={ringCircumference}
                        initial={{ strokeDashoffset: ringCircumference }}
                        animate={{ strokeDashoffset: latestScoreOffset }}
                        transition={{ duration: 0.9, ease: EASE_PEACE }}
                      />
                    </svg>
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className="font-serif-soft text-xl sm:text-2xl text-zinc-50 tabular-nums leading-none">
                        {latestAttempt.overallScore}%
                      </span>
                    </div>
                  </div>
                )}

                <div className="min-w-0 space-y-0.5 sm:space-y-1.5 flex-1">
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] sm:text-xs text-zinc-500">
                    <span>
                      {formatRelativeReflectionDate(latestAttempt.createdAt)}
                    </span>
                    <span aria-hidden>·</span>
                    <span>
                      {inferAttemptModeLabel(Object.keys(latestAttempt.answers).length)}
                    </span>
                  </div>
                  <div className="font-serif-soft text-lg sm:text-2xl text-zinc-100 leading-snug truncate">
                    {latestAttempt.archetypeName}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs sm:text-sm text-zinc-400">
                    {showScores && latestAge && (
                      <>
                        <span>Age {latestAge.display}</span>
                        {latestFocusDim && (
                          <span aria-hidden className="text-zinc-600">·</span>
                        )}
                      </>
                    )}
                    {latestFocusDim && (
                      <span className="truncate">Focus: {latestFocusDim.shortLabel}</span>
                    )}
                  </div>
                </div>
              </div>

              <span className="inline-flex items-center gap-1 text-xs sm:text-sm text-zinc-400 group-hover:text-zinc-100 transition shrink-0">
                <span className="hidden sm:inline">See reflection</span>
                <ArrowRight className="h-4 w-4 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0.5" />
              </span>
            </div>

            {/* Compact 6-Strength Visual Hairline Grid (2-col on mobile, 3-col on desktop) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 sm:gap-x-6 gap-y-2.5 sm:gap-y-4 border-t border-[var(--border-subtle)] pt-3.5 sm:pt-5">
              {ASSESSMENT_DIMENSIONS.map((dim) => {
                const score = latestAttempt.dimensionScores[dim.id] ?? 0;
                const barTone =
                  score >= 75
                    ? "bg-emerald-400/80"
                    : score >= 58
                      ? "bg-zinc-300/65"
                      : "bg-amber-300/80";
                const iconTone =
                  score >= 75
                    ? "text-emerald-300/90"
                    : score >= 58
                      ? "text-zinc-400"
                      : "text-amber-300/90";

                return (
                  <div key={dim.id} className="space-y-1.5 sm:space-y-2">
                    <div className="flex items-center justify-between gap-1.5 text-xs sm:text-sm">
                      <span className="inline-flex items-center gap-1.5 sm:gap-2 text-zinc-300 truncate min-w-0">
                        <DimensionIcon
                          dimension={dim.id}
                          className={`h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0 ${iconTone}`}
                        />
                        <span className="truncate">{dim.shortLabel}</span>
                      </span>
                      <span className="text-zinc-400 tabular-nums shrink-0 text-[11px] sm:text-xs">
                        {showScores ? `${score}%` : getDimensionBand(score).label}
                      </span>
                    </div>
                    <div className="h-[3.5px] sm:h-[4px] w-full overflow-hidden rounded-full bg-white/[0.06]">
                      <div
                        style={{ width: `${Math.max(4, score)}%` }}
                        className={`h-full rounded-full ${barTone}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </motion.button>
        ) : !loadingHistory ? (
          <div className="rounded-3xl border border-[var(--border-subtle)] bg-white/[0.015] p-6 text-center space-y-4">
            <p className="text-sm text-zinc-500">
              Six gentle strengths you&apos;ll explore
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {ASSESSMENT_DIMENSIONS.map((dim) => (
                <div
                  key={dim.id}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2.5 text-sm text-zinc-300"
                >
                  <DimensionIcon dimension={dim.id} className="h-4 w-4 text-zinc-400" />
                  <span>{dim.shortLabel}</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="h-48 w-full rounded-3xl border border-[var(--border-subtle)] bg-white/[0.015] mirror-shimmer" />
        )}
      </motion.div>
    );
  }

  // ==================== 2. FEELING CHECK STEP (Best in a Steadier Moment) ====================
  if (stage === "feeling") {
    const openPauseModal = () => {
      sfx.tick(520);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("lovemyself:open-pause"));
      }
    };

    return (
      <motion.div
        key="stage-feeling"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={TRANSITION_PAGE}
        className="max-w-xl mx-auto py-2 sm:py-10 space-y-5 sm:space-y-8"
      >
        <div className="text-center space-y-2 sm:space-y-3">
          <div className="text-[11px] sm:text-xs uppercase tracking-[0.16em] text-zinc-500">
            Before we begin
          </div>
          <h1 className="font-serif-soft text-2xl sm:text-4xl text-zinc-50 leading-snug">
            How are you feeling right now?
          </h1>
          <p className="text-sm sm:text-base text-zinc-400 leading-relaxed max-w-md mx-auto">
            Deep reflections feel clearest when your body is relatively settled.
          </p>
        </div>

        <AnimatePresence mode="wait">
          {!feelingCareOpen ? (
            <motion.div
              key="feeling-choices"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3, ease: EASE_PEACE }}
              className="space-y-2.5 sm:space-y-3.5"
            >
              <button
                type="button"
                onClick={() => {
                  sfx.tick(560);
                  setStage("depth");
                }}
                className="group w-full flex items-center justify-between gap-3 sm:gap-4 rounded-2xl border border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.055] hover:border-[var(--border-strong)] px-4 sm:px-5 py-3.5 sm:py-4.5 text-left transition cursor-pointer"
              >
                <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                  <PatternStatusGlyph
                    stage="softening"
                    className="h-5 w-5 sm:h-6 sm:w-6 shrink-0"
                    showTooltip={false}
                  />
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-sm sm:text-base font-medium text-zinc-100">
                      Feeling steady
                    </div>
                    <div className="text-xs sm:text-sm text-zinc-400">
                      Ready for a clear, honest snapshot
                    </div>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 sm:h-4.5 sm:w-4.5 text-zinc-500 group-hover:text-zinc-200 group-hover:translate-x-0.5 transition shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => {
                  sfx.tick(540);
                  setStage("depth");
                }}
                className="group w-full flex items-center justify-between gap-3 sm:gap-4 rounded-2xl border border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.055] hover:border-[var(--border-strong)] px-4 sm:px-5 py-3.5 sm:py-4.5 text-left transition cursor-pointer"
              >
                <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                  <PatternStatusGlyph
                    stage="noticing"
                    className="h-5 w-5 sm:h-6 sm:w-6 shrink-0"
                    showTooltip={false}
                  />
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-sm sm:text-base font-medium text-zinc-100">
                      A little stirred, still okay
                    </div>
                    <div className="text-xs sm:text-sm text-zinc-400">
                      Able to reflect kindly without being hard on myself
                    </div>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 sm:h-4.5 sm:w-4.5 text-zinc-500 group-hover:text-zinc-200 group-hover:translate-x-0.5 transition shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => {
                  sfx.tick(480);
                  setFeelingCareOpen(true);
                }}
                className="group w-full flex items-center justify-between gap-3 sm:gap-4 rounded-2xl border border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.055] hover:border-[var(--border-strong)] px-4 sm:px-5 py-3.5 sm:py-4.5 text-left transition cursor-pointer"
              >
                <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                  <PatternStatusGlyph
                    stage="tender"
                    className="h-5 w-5 sm:h-6 sm:w-6 shrink-0"
                    showTooltip={false}
                  />
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-sm sm:text-base font-medium text-zinc-100">
                      Anxious or overwhelmed right now
                    </div>
                    <div className="text-xs sm:text-sm text-zinc-400">
                      Might feel kinder to ground first
                    </div>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 sm:h-4.5 sm:w-4.5 text-zinc-500 group-hover:text-zinc-200 group-hover:translate-x-0.5 transition shrink-0" />
              </button>
            </motion.div>
          ) : (
            <motion.div
              key="feeling-care"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.35, ease: EASE_PEACE }}
              className="rounded-3xl border border-emerald-400/20 bg-emerald-500/[0.05] p-6 sm:p-8 text-center space-y-6"
            >
              <div className="space-y-2 max-w-md mx-auto">
                <h2 className="font-serif-soft text-2xl text-zinc-50">
                  No rush at all.
                </h2>
                <p className="text-sm sm:text-base text-zinc-300 leading-relaxed">
                  Take a quiet minute to let your body settle, or log a quick 20-second check-in
                  instead.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={openPauseModal}
                  className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-6 py-3 text-sm font-medium transition cursor-pointer"
                >
                  <Wind className="h-4 w-4" />
                  Take a Breath first
                </button>
                <Link
                  href="/check-in"
                  onClick={() => sfx.tick(520)}
                  className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-full border border-[var(--border-strong)] bg-white/[0.04] hover:bg-white/[0.08] px-6 py-3 text-sm text-zinc-100 transition"
                >
                  Switch to Quick Check-in
                </Link>
              </div>

              <button
                type="button"
                onClick={() => {
                  sfx.tick(520);
                  setStage("depth");
                }}
                className="text-sm text-zinc-400 hover:text-zinc-100 transition cursor-pointer pt-1"
              >
                Continue gently anyway &rarr;
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={() => {
              sfx.tick(440);
              if (feelingCareOpen) {
                setFeelingCareOpen(false);
              } else {
                setStage("intro");
              }
            }}
            className="inline-flex items-center gap-1.5 text-sm text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" /> Back
          </button>
        </div>
      </motion.div>
    );
  }

  // ==================== 3. SHORT OR EXTENDED REFLECTION STEP ====================
  if (stage === "depth") {
    return (
      <motion.div
        key="stage-depth"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={TRANSITION_PAGE}
        className="max-w-2xl mx-auto py-2 sm:py-10 space-y-5 sm:space-y-9"
      >
        <div className="text-center space-y-2 sm:space-y-3">
          <div className="text-[11px] sm:text-xs uppercase tracking-[0.16em] text-zinc-500">
            Choose your pace
          </div>
          <h1 className="font-serif-soft text-2xl sm:text-4xl text-zinc-50 leading-snug">
            Short or Extended Reflection?
          </h1>
          <p className="text-sm sm:text-base text-zinc-400 leading-relaxed max-w-md mx-auto">
            Both cover all 6 emotional strengths - pick whichever feels lighter right now.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-5">
          <button
            type="button"
            onClick={() => startNewQuiz("quick")}
            className="group rounded-2xl sm:rounded-3xl border border-emerald-400/30 bg-emerald-500/[0.06] hover:bg-emerald-500/[0.11] hover:border-emerald-400/50 p-4 sm:p-7 text-left transition cursor-pointer flex flex-col justify-between gap-3 sm:gap-6"
          >
            <div className="space-y-2 sm:space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-emerald-500/18 text-emerald-200 px-2.5 sm:px-3 py-0.5 text-[11px] sm:text-xs font-medium">
                  Recommended
                </span>
                <span className="text-xs sm:text-sm text-zinc-400">
                  ~2 min · {QUICK_ASSESSMENT_QUESTIONS.length} Qs
                </span>
              </div>
              <h2 className="font-serif-soft text-xl sm:text-2xl text-zinc-50">
                Short Reflection
              </h2>
              <p className="text-xs sm:text-[0.95rem] text-zinc-300 leading-relaxed">
                3 core questions per strength. Fast, honest, and easy to revisit anytime.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-emerald-200 group-hover:text-emerald-100">
              Begin Short
              <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4 transition-transform group-hover:translate-x-0.5" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => startNewQuiz("thorough")}
            className="group rounded-2xl sm:rounded-3xl border border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.055] hover:border-[var(--border-strong)] p-4 sm:p-7 text-left transition cursor-pointer flex flex-col justify-between gap-3 sm:gap-6"
          >
            <div className="space-y-2 sm:space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-white/[0.06] text-zinc-300 px-2.5 sm:px-3 py-0.5 text-[11px] sm:text-xs font-medium">
                  Deeper view
                </span>
                <span className="text-xs sm:text-sm text-zinc-400">
                  ~5 min · {ASSESSMENT_QUESTIONS.length} Qs
                </span>
              </div>
              <h2 className="font-serif-soft text-xl sm:text-2xl text-zinc-50">
                Extended Reflection
              </h2>
              <p className="text-xs sm:text-[0.95rem] text-zinc-400 leading-relaxed">
                6 balanced questions per strength for finer nuance across all 14 lenses.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-zinc-200 group-hover:text-zinc-50">
              Begin Extended
              <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4 transition-transform group-hover:translate-x-0.5" />
            </span>
          </button>
        </div>

        <div className="flex justify-center pt-1">
          <button
            type="button"
            onClick={() => {
              sfx.tick(440);
              setStage("feeling");
            }}
            className="inline-flex items-center gap-1.5 text-sm text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" /> Back
          </button>
        </div>
      </motion.div>
    );
  }

  // ==================== QUIZ STAGE ====================
  if (stage === "quiz") {
    const question = activeQuestions[currentIndex] ?? activeQuestions[0];
    const dimMeta = ASSESSMENT_DIMENSIONS.find((d) => d.id === question.dimension)!;
    const selectedValue = answers[question.id];
    const progressPct = ((currentIndex + 1) / activeQuestions.length) * 100;
    const activeHoverLabel =
      hoveredVal
        ? CIRCLE_SCALE.find((c) => c.value === hoveredVal)?.label
        : selectedValue
          ? CIRCLE_SCALE.find((c) => c.value === selectedValue)?.label
          : null;

    return (
      <div className="max-w-2xl mx-auto space-y-8 sm:space-y-12 py-3 sm:py-8">
        {quizDraft.restoredAt && (
          <div className="flex justify-center">
            <DraftRestoredPill
              restoredAt={quizDraft.restoredAt}
              label={`Resumed · ${Object.keys(answers).length} of ${activeQuestions.length} answered`}
              onDiscard={() => startNewQuiz(quizMode)}
            />
          </div>
        )}

        {/* Whisper-thin Progress */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-sm text-zinc-500">
            <span>
              {dimMeta.shortLabel} · {quizMode === "quick" ? "Short" : "Extended"}
            </span>
            <span className="tabular-nums">
              {currentIndex + 1} / {activeQuestions.length}
            </span>
          </div>
          <div className="h-[2px] w-full overflow-hidden rounded-full bg-white/[0.08]">
            <div
              style={{ width: `${progressPct}%` }}
              className="h-full bg-emerald-400/80 transition-[width] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
            />
          </div>
        </div>

        {/* Single-Question Focus Step with Tactile 5-Circle Scale */}
        <AnimatePresence mode="wait">
          <motion.div
            key={question.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.36, ease: EASE_PEACE }}
            className="space-y-8 sm:space-y-12 text-center"
          >
            <div className="space-y-2">
              <h2 className="font-serif-soft text-2xl sm:text-[32px] leading-snug text-zinc-50 min-h-[4.5rem] sm:min-h-[5.5rem] flex items-center justify-center px-1">
                {question.text}
              </h2>
              <SpeakButton
                text={question.text}
                label="Read aloud"
                variant="ghost"
                className="text-[11px]"
                title="Read question aloud"
              />
            </div>

            {/* Never  ◯ ○ • ○ ◯  Always (cleanly stacked anchor labels on narrow mobile) */}
            <div className="space-y-3 sm:space-y-4">
              <div className="flex items-center justify-center gap-3 sm:gap-7">
                <span className="hidden sm:inline text-xs text-zinc-500 w-12 text-right select-none">
                  Never
                </span>

                <div className="flex items-center justify-center gap-4 sm:gap-5">
                  {CIRCLE_SCALE.map((opt) => {
                    const active = selectedValue === opt.value;
                    return (
                      <motion.button
                        key={opt.value}
                        type="button"
                        whileHover={{ scale: 1.09 }}
                        whileTap={{ scale: 0.94 }}
                        onMouseEnter={() => setHoveredVal(opt.value)}
                        onMouseLeave={() => setHoveredVal(null)}
                        onClick={() => handleSelectOption(opt.value)}
                        aria-label={`${opt.label} (${opt.value} of 5)`}
                        className={`relative rounded-full border-2 transition-[transform,border-color,background-color] duration-200 cursor-pointer flex items-center justify-center ${
                          opt.sizeClass
                        } ${
                          active
                            ? opt.activeClass
                            : `border-[var(--border-strong)] bg-transparent ${opt.hoverClass}`
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="quizActivePulse"
                            initial={{ scale: 0.4, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={SPRING_GENTLE}
                            className="h-2 w-2 rounded-full bg-[var(--bg-obsidian)]/60"
                          />
                        )}
                      </motion.button>
                    );
                  })}
                </div>

                <span className="hidden sm:inline text-xs text-zinc-500 w-12 text-left select-none">
                  Always
                </span>
              </div>

              {/* Mobile-only Never / Always anchors beneath the circles */}
              <div className="flex sm:hidden items-center justify-between max-w-[280px] mx-auto text-xs text-zinc-500 select-none px-1">
                <span>Never</span>
                <span>Always</span>
              </div>

              {/* Quiet floating scale caption */}
              <div className="h-4 text-xs text-zinc-500 transition-opacity">
                {activeHoverLabel || ""}
              </div>
            </div>
          </motion.div>
        </AnimatePresence>

        {/* Quiet Back */}
        <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-5 text-xs">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-1.5 text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {currentIndex === 0 ? "Back" : "Previous"}
          </button>
          <span className="hidden sm:inline text-[11px] text-zinc-600">1-5 keys</span>
        </div>
      </div>
    );
  }

  // ==================== RESULTS STAGE ====================
  if (!activeAttempt || !activeEvaluation) {
    return null;
  }

  const radarData = activeEvaluation.dimensions.map((d) => ({
    dimension: d.shortLabel,
    score: d.percent,
    previous: previousAttempt ? previousAttempt.dimensionScores[d.dimension] ?? null : null,
  }));

  const trendData = [...attempts]
    .reverse()
    .map((a, idx) => ({
      label: `#${idx + 1} · ${a.createdAt.slice(5, 10)}`,
      score: a.overallScore,
      ownership: a.dimensionScores.ownership ?? 0,
      repair: a.dimensionScores.repair ?? 0,
    }));

  const markerAlignments = computeMarkerAlignments(
    activeEvaluation.dimensions,
    markers
  );

  const archetypeBadgeClass =
    activeEvaluation.archetype.tone === "emerald"
      ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-300"
      : activeEvaluation.archetype.tone === "amber"
        ? "border-amber-500/25 bg-amber-500/10 text-amber-300"
        : activeEvaluation.archetype.tone === "rose"
          ? "border-cyan-400/25 bg-cyan-500/10 text-cyan-200"
          : "border-white/15 bg-white/[0.05] text-zinc-200";

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={TRANSITION_PAGE}
      className="max-w-5xl mx-auto space-y-5 sm:space-y-10 pb-6"
    >
      {/* Subdued Past Reflections Disclosure (keeps focus on the current reflection) */}
      {attempts.length > 1 && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={() => {
                setShowPastAttempts((v) => !v);
                sfx.tick(490);
              }}
              aria-expanded={showPastAttempts}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.06] bg-white/[0.015] hover:bg-white/[0.04] px-3 py-1 text-[11px] text-zinc-500 hover:text-zinc-300 transition cursor-pointer"
            >
              <History className="h-3 w-3 opacity-75" />
              <span>Past reflections ({attempts.length - 1})</span>
              <ChevronDown
                className={`h-3 w-3 opacity-70 transition-transform duration-200 ${
                  showPastAttempts ? "rotate-180" : ""
                }`}
              />
            </button>

            {attempts[0] && activeAttempt.id !== attempts[0].id && (
              <button
                type="button"
                onClick={() => {
                  setActiveAttemptId(attempts[0].id);
                  sfx.tick(520);
                }}
                className="text-[11px] text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
              >
                Viewing {formatShortDate(activeAttempt.createdAt)} · Return to latest
              </button>
            )}
          </div>

          <AnimatePresence initial={false}>
            {showPastAttempts && (
              <motion.div
                key="past-attempts-strip"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.22, ease: EASE_PEACE }}
                className="overflow-hidden"
              >
                <div className="flex flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap items-center gap-1.5 pt-0.5">
                  {attempts.slice(0, 6).map((a, idx) => {
                    const isCurrent = a.id === activeAttempt.id;
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => {
                          setActiveAttemptId(a.id);
                          sfx.tick(500);
                        }}
                        className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] transition cursor-pointer ${
                          isCurrent
                            ? "border-white/15 bg-white/[0.08] text-zinc-200"
                            : "border-transparent bg-white/[0.015] text-zinc-500 hover:text-zinc-300 hover:bg-white/[0.04]"
                        }`}
                      >
                        <span>
                          {idx === 0 ? "Latest · " : ""}
                          {formatShortDate(a.createdAt)}
                        </span>
                        {showScores && (
                          <span className="ml-1.5 font-mono text-[10px] opacity-55">
                            {a.overallScore}%
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Overall Reflection & Archetype */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 sm:gap-6 border-b border-white/[0.06] pb-5 sm:pb-8">
        <div className="space-y-2.5 sm:space-y-3">
          {(() => {
            const age = computeEmotionalMaturityAge(activeEvaluation.overallScore);
            return (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-500">
                <span className="hidden sm:inline">
                  {inferAttemptModeLabel(Object.keys(activeAttempt.answers).length)} ·{" "}
                  {formatShortDate(activeAttempt.createdAt)}
                </span>
                <span className="sm:hidden">
                  {formatShortDate(activeAttempt.createdAt)}
                </span>
                {showScores && (
                  <>
                    <span aria-hidden>·</span>
                    <TermTooltip
                      title={`Emotional Maturity Age (${age.display})`}
                      definition={`${age.tooltip} Tap to see how each emotional age shows up in everyday moments.`}
                    >
                      <Link
                        href="/emotional-age"
                        onClick={(e) => {
                          e.stopPropagation();
                          sfx.tick(540);
                        }}
                        className="text-xs text-zinc-400 hover:text-zinc-100 transition"
                      >
                        Emotional age {age.display}
                      </Link>
                    </TermTooltip>
                  </>
                )}
              </div>
            );
          })()}
          <div className="flex flex-wrap items-center sm:items-baseline gap-3 sm:gap-4">
            {showScores ? (
              <>
                <span className="font-serif-soft text-4xl sm:text-5xl font-medium tracking-tight text-zinc-50 tabular-nums">
                  {activeEvaluation.overallScore}%
                </span>
                {(() => {
                  const guide = getArchetypeGuide(activeEvaluation.archetype.name);
                  return (
                    <TermTooltip
                      title={guide ? `${guide.name} (${guide.ageRange})` : activeEvaluation.archetype.name}
                      definition={guide?.summary || activeEvaluation.archetype.tagline}
                      cue="Click to see all 7 archetypes & example behaviors"
                      className="no-underline"
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          sfx.tick(540);
                          setArchetypeModalOpen(true);
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 sm:px-3.5 py-1 text-xs sm:text-sm font-medium transition hover:brightness-115 cursor-pointer ${archetypeBadgeClass}`}
                      >
                        <ArchetypeIcon
                          name={activeEvaluation.archetype.name}
                          className="h-4 w-4"
                        />
                        <span>{activeEvaluation.archetype.name}</span>
                      </button>
                    </TermTooltip>
                  );
                })()}
              </>
            ) : (
              (() => {
                const guide = getArchetypeGuide(activeEvaluation.archetype.name);
                return (
                  <TermTooltip
                    title={guide ? `${guide.name} (${guide.ageRange})` : activeEvaluation.archetype.name}
                    definition={guide?.summary || activeEvaluation.archetype.tagline}
                    cue="Click to see all 7 growth styles & example behaviors"
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        sfx.tick(540);
                        setArchetypeModalOpen(true);
                      }}
                      className="inline-flex items-center gap-2.5 font-serif-soft text-3xl sm:text-4xl text-left text-zinc-50 hover:text-white leading-tight transition cursor-pointer focus:outline-none"
                    >
                      <ArchetypeIcon
                        name={activeEvaluation.archetype.name}
                        className={`h-7 w-7 sm:h-8 sm:w-8 ${getArchetypeIconToneClass(activeEvaluation.archetype.name)}`}
                      />
                      <span>{activeEvaluation.archetype.name}</span>
                    </button>
                  </TermTooltip>
                );
              })()
            )}
          </div>
          <p className="text-sm sm:text-base text-zinc-400 max-w-xl leading-relaxed">
            {activeEvaluation.archetype.tagline}
          </p>
        </div>
      </section>

      {/* Mobile Segmented Layer Switcher (eliminates 7-screen scroll marathon on phones; desktop keeps full editorial flow) */}
      <div
        role="tablist"
        aria-label="Reflection sections"
        className="sm:hidden grid grid-cols-4 gap-1 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] p-1"
      >
        {(
          [
            { id: "overview", label: "Overview" },
            { id: "lenses", label: "Lenses" },
            { id: "scripts", label: "Scripts" },
            { id: "growth", label: "Growth" },
          ] as const
        ).map((tab) => {
          const active = resultsTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setResultsTab(tab.id);
                sfx.tick(520);
              }}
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

      {/* 6 Dimensions: Radar + Horizontal Bars with Delta Comparison */}
      <section
        className={`${
          resultsTab === "overview" ? "grid" : "hidden sm:grid"
        } grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-8 items-center`}
      >
        <div className="lg:col-span-5 h-56 sm:h-64">
          <CalmRadarChart
            data={radarData}
            angleKey="dimension"
            showPrevious={Boolean(previousAttempt)}
            outerRadius="60%"
            tickFontSize={10.5}
            hideNumericValues={!showScores}
          />
        </div>

        <div className="lg:col-span-7 space-y-3.5 sm:space-y-5">
          {activeEvaluation.dimensions.map((dim) => {
            const isLowest = activeEvaluation.lowestDimensions.some(
              (l) => l.dimension === dim.dimension
            );

            return (
              <div key={dim.dimension} className="space-y-1.5 sm:space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                  <span
                    className={`inline-flex items-center gap-2 sm:gap-2.5 ${
                      isLowest ? "text-zinc-100 font-medium" : "text-zinc-300"
                    }`}
                  >
                    <DimensionIcon
                      dimension={dim.dimension}
                      className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${
                        dim.percent >= 75
                          ? "text-emerald-400"
                          : dim.percent >= 50
                            ? "text-zinc-400"
                            : "text-amber-300"
                      }`}
                    />
                    <TermTooltip
                      title={dim.label}
                      definition={DIMENSION_TOOLTIPS[dim.dimension]}
                    >
                      <span>{dim.label}</span>
                    </TermTooltip>
                  </span>
                  <span className="text-zinc-300 tabular-nums shrink-0 text-xs">
                    {showScores ? `${dim.percent}%` : getDimensionBand(dim.percent).label}
                  </span>
                </div>
                <div className="h-[5px] w-full overflow-hidden rounded-full bg-white/[0.06]">
                  <div
                    style={{ width: `${dim.percent}%` }}
                    className={`h-full rounded-full transition-all duration-500 ${
                      dim.percent >= 75
                        ? "bg-emerald-400/80"
                        : dim.percent >= 60
                          ? "bg-zinc-300/70"
                          : dim.percent >= 42
                            ? "bg-amber-400/75"
                            : "bg-cyan-400/70"
                    }`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 14 Lenses */}
      <section
        className={`${
          resultsTab === "lenses" ? "block" : "hidden sm:block"
        } space-y-4 sm:border-t sm:border-white/[0.06] sm:pt-8`}
      >
        <div>
          <h2 className="text-sm font-medium text-zinc-200">
            14 Lenses
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Plain-English views of your 6 strengths - tap any lens to explore the science &amp; a daily rep
          </p>
        </div>

        <LensesGrid frameworks={activeEvaluation.frameworks} />
      </section>

      {/* Patterns */}
      <section
        className={`${
          resultsTab === "overview" ? "block" : "hidden sm:block"
        } space-y-3.5 sm:space-y-4 border-t border-white/[0.06] pt-5 sm:pt-8`}
      >
        <div>
          <h2 className="text-sm font-medium text-zinc-200">Patterns</h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Your clearest opportunities for growth right now
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
          {activeEvaluation.patterns.map((pattern) => (
            <div
              key={pattern.id}
              className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4 sm:p-5 space-y-1.5 sm:space-y-2"
            >
              <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500">
                <span>{pattern.dimensionLabel}</span>
                <span className="text-amber-300/90">
                  {showScores ? `${pattern.score}%` : "Growing edge"}
                </span>
              </div>
              <div className="text-sm font-medium text-zinc-100">{pattern.title}</div>
              <p className="text-xs leading-relaxed text-zinc-400">
                {pattern.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Scripts to try */}
      <section
        className={`${
          resultsTab === "scripts" ? "block" : "hidden sm:block"
        } space-y-4 sm:border-t sm:border-white/[0.06] sm:pt-8`}
      >
        <div>
          <h2 className="text-sm font-medium text-zinc-200">Scripts to try</h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Simple, ready-to-use words tailored to your two focus areas
          </p>
        </div>

        <div className="divide-y divide-white/[0.06]">
          {activeEvaluation.playbook.map((item, idx) => (
            <div key={item.id} className="py-4 sm:py-5 first:pt-1 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs text-zinc-400">
                  <span className="font-mono text-zinc-600 mr-2">0{idx + 1}</span>
                  {item.situation}
                  <span className="text-zinc-600 mx-1.5">·</span>
                  <span className="font-mono text-[11px] text-zinc-500">
                    {item.dimensionLabel}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyScript(item.id, item.script)}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] sm:border-0 px-2.5 py-1 sm:p-0 text-[11px] text-zinc-400 hover:text-zinc-200 transition cursor-pointer shrink-0"
                >
                  {copiedScriptId === item.id ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" /> Copy
                    </>
                  )}
                </button>
              </div>
              <p className="text-sm text-zinc-100 leading-relaxed pl-3.5 sm:pl-6 border-l border-emerald-400/35">
                {item.script}
              </p>
              <p className="text-[11px] text-zinc-500 pl-3.5 sm:pl-6">{item.whyItWorks}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Over time (when 2+ check-ins saved) */}
      {trendData.length >= 2 && (
        <section
          className={`${
            resultsTab === "growth" ? "block" : "hidden sm:block"
          } space-y-4 sm:border-t sm:border-white/[0.06] sm:pt-8`}
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-medium text-zinc-200">Over time</h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                {trendData.length} saved reflections stored privately
              </p>
            </div>
            <Link
              href="/insights"
              onClick={() => sfx.tick(500)}
              className="text-xs text-zinc-500 hover:text-zinc-200 inline-flex items-center gap-1 transition"
            >
              Journey <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          <div className="h-44 w-full">
            <CalmSparklineChart
              data={trendData}
              gradientId="quizTrendGrad"
              seriesName={showScores ? "Overall %" : "Steadiness"}
              showYAxis={showScores}
              showDots={false}
              hideNumericValues={!showScores}
            />
          </div>
        </section>
      )}

      {/* Alignment with the 20 Signs of Emotional Maturity */}
      {markerAlignments.length > 0 && (
        <section
          className={`${
            resultsTab === "growth" ? "block" : "hidden sm:block"
          } space-y-4 border-t border-white/[0.06] pt-5 sm:pt-8`}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-medium text-zinc-200">
                Aligned with Your 20 Markers
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Sync any shift in one tap
              </p>
            </div>
            <Link
              href="/markers"
              onClick={() => sfx.tick(500)}
              className="text-xs text-zinc-500 hover:text-zinc-200 inline-flex items-center gap-1 transition shrink-0"
            >
              All 20 <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          <div className="divide-y divide-white/[0.06]">
            {markerAlignments.map((rec) => {
              const justSynced = syncedMarkerIds.includes(rec.marker.id);
              return (
                <div
                  key={rec.marker.id}
                  className="py-3.5 first:pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono text-zinc-600">#{rec.marker.number}</span>
                      <span className="font-medium text-zinc-200">{rec.marker.sign}</span>
                      <StatusPill status={rec.marker.status} compact />
                    </div>
                    <p className="text-[11px] text-zinc-500 pl-0 sm:pl-6">{rec.rationale}</p>
                  </div>

                  {rec.suggestedStatus && !justSynced ? (
                    <button
                      type="button"
                      disabled={syncingMarkerId === rec.marker.id}
                      onClick={() =>
                        handleSyncMarkerStatus(
                          rec.marker.id,
                          rec.suggestedStatus!,
                          rec.dimensionLabel,
                          rec.dimensionScore
                        )
                      }
                      className="self-start sm:self-center shrink-0 rounded-full border border-white/12 bg-white/[0.04] hover:bg-white/[0.1] px-3 py-1.5 text-[11px] text-zinc-200 transition cursor-pointer"
                    >
                      {syncingMarkerId === rec.marker.id
                        ? "Updating..."
                        : `Move → ${
                            rec.suggestedStatus.charAt(0).toUpperCase() +
                            rec.suggestedStatus.slice(1)
                          }`}
                    </button>
                  ) : (
                    <span className="self-start sm:self-center shrink-0 font-mono text-[10px] text-zinc-600">
                      {justSynced ? "Synced ✓" : "In sync"}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Empty state on mobile Growth tab when first attempt & no marker shifts */}
      {resultsTab === "growth" && trendData.length < 2 && markerAlignments.length === 0 && (
        <div className="sm:hidden rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-5 text-center text-xs text-zinc-400">
          Your growth chart will appear here once you save a second reflection.
        </div>
      )}

      {/* Actions */}
      <section className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 border-t border-white/[0.06] pt-5 sm:pt-6">
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={() => {
              sfx.tick(520);
              setFeelingCareOpen(false);
              setStage("feeling");
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-3.5 sm:px-4 py-2 text-xs text-zinc-200 hover:bg-white/[0.05] transition cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reflect again
          </button>

          <button
            type="button"
            onClick={handleCopyMarkdown}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-3.5 sm:px-4 py-2 text-xs text-zinc-200 hover:bg-white/[0.05] transition cursor-pointer"
          >
            {copiedMd ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" /> Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" /> Copy Summary
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              sfx.tick(500);
              updateWorkspacePrefs({ showScores: !showScores });
            }}
            className="px-2.5 py-2 text-xs text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
          >
            {showScores ? "Hide numbers" : "Show numbers"}
          </button>
        </div>

        <Link
          href="/"
          onClick={() => sfx.tick(520)}
          className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 px-5 py-2 text-xs font-medium hover:bg-white transition"
        >
          View Summary
        </Link>
      </section>

      {/* Non-Clinical Disclaimer */}
      <p className="text-[11px] text-zinc-600 leading-relaxed">
        Note: This assessment is a private self-reflection tool designed to highlight relational
        habits over time - it is not a clinical diagnosis or substitute for professional therapy.
      </p>

      <ArchetypeGuideModal
        open={archetypeModalOpen}
        onClose={() => setArchetypeModalOpen(false)}
        currentArchetypeName={activeEvaluation.archetype.name}
      />
    </motion.div>
  );
}
