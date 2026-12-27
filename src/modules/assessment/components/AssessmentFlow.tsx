"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { EASE_PEACE, SPRING_GENTLE, TRANSITION_PAGE } from "@/lib/motion";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  RotateCcw,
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
import { audioSanctuary } from "@/lib/audioController";
import { readDraft, useAutoDraft } from "@/lib/draftStore";
import { sfx } from "@/lib/sfx";
import { isWebMode, webListMarkers, webUpdateMarker } from "@/lib/webStore";
import { DraftRestoredPill } from "@/components/DraftRestoredPill";
import { LensesGrid } from "@/components/LensesGrid";
import { DimensionIcon } from "@/components/SemanticIcons";
import { SpeakButton } from "@/components/SpeakButton";
import { StatusPill } from "@/components/StatusPill";
import { SteadinessCheckModal } from "@/components/SteadinessCheckModal";
import { TermTooltip } from "@/components/TermTooltip";
import type { MarkerStatus, MaturityMarker } from "@/types/mirror";
import {
  ASSESSMENT_DIMENSIONS,
  ASSESSMENT_QUESTIONS,
  getQuestionsForMode,
  inferAttemptModeLabel,
  QUICK_ASSESSMENT_QUESTIONS,
} from "../questions";
import { DIMENSION_TOOLTIPS } from "../frameworks";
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

type Stage = "intro" | "quiz" | "results";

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

function DeltaBadge({ delta }: { delta: number | null }) {
  if (delta === null || delta < 0) return null;
  if (delta === 0) {
    return <span className="text-[11px] text-zinc-500">Steady</span>;
  }
  return (
    <span className="font-mono text-[11px] text-emerald-400">
      +{delta}%
    </span>
  );
}

export function AssessmentFlow() {
  const [stage, setStage] = useState<Stage>("intro");
  const [steadinessOpen, setSteadinessOpen] = useState(false);
  const [attempts, setAttempts] = useState<AssessmentAttempt[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);

  // Quiz state (defaults to Quick 18-question mode for low friction)
  const [quizMode, setQuizMode] = useState<AssessmentMode>("quick");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, LikertValue>>({});
  const [hoveredVal, setHoveredVal] = useState<LikertValue | null>(null);
  const [advancing, setAdvancing] = useState(false);
  const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeQuestions = useMemo(() => getQuestionsForMode(quizMode), [quizMode]);

  // Results state
  const [activeAttemptId, setActiveAttemptId] = useState<string | null>(null);
  const [copiedMd, setCopiedMd] = useState(false);
  const [copiedScriptId, setCopiedScriptId] = useState<string | null>(null);
  const [markers, setMarkers] = useState<MaturityMarker[]>([]);
  const [syncingMarkerId, setSyncingMarkerId] = useState<number | null>(null);
  const [syncedMarkerIds, setSyncedMarkerIds] = useState<number[]>([]);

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

  const startNewQuiz = () => {
    if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    quizDraft.clearNow();
    setAnswers({});
    setCurrentIndex(0);
    setAdvancing(false);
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

  // ==================== INTRO STAGE ====================
  if (stage === "intro") {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={TRANSITION_PAGE}
        className="max-w-2xl mx-auto space-y-10 py-6"
      >
        <div className="space-y-3">
          <div className="text-xs text-zinc-500">
            {quizMode === "quick"
              ? `${QUICK_ASSESSMENT_QUESTIONS.length} questions · ~2 min · light snapshot across all 6 strengths`
              : `${ASSESSMENT_QUESTIONS.length} questions · ~5 min · deeper mirror for finer nuance`}
          </div>
          <h1 className="text-3xl text-zinc-50">Deep Reflection</h1>
          <p className="text-sm text-zinc-400">
            Answer honestly for how you usually feel and respond - no schedule, no right or wrong answers.
          </p>
        </div>

        {/* Calm Depth Picker: Quick (18 Qs · default) vs Thorough (36 Qs) */}
        <div
          role="radiogroup"
          aria-label="Deep Reflection depth"
          className="grid grid-cols-1 sm:grid-cols-2 gap-3"
        >
          {(
            [
              {
                id: "quick" as const,
                title: "Quick",
                badge: "Default",
                meta: `${QUICK_ASSESSMENT_QUESTIONS.length} questions · ~2 min`,
                desc: "3 core questions per strength. Fast, accurate, easy to revisit anytime.",
              },
              {
                id: "thorough" as const,
                title: "Thorough",
                badge: null,
                meta: `${ASSESSMENT_QUESTIONS.length} questions · ~5 min`,
                desc: "6 balanced questions per strength for a finer reading across all 14 lenses.",
              },
            ]
          ).map((opt) => {
            const active = quizMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => {
                  setQuizMode(opt.id);
                  sfx.tick(opt.id === "quick" ? 540 : 600);
                }}
                className={`rounded-2xl border p-4 text-left transition cursor-pointer space-y-1.5 ${
                  active
                    ? "border-emerald-400/40 bg-emerald-500/[0.08]"
                    : "border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.04] hover:border-[var(--border-strong)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2 w-2 rounded-full transition ${
                        active ? "bg-emerald-300" : "bg-zinc-600"
                      }`}
                    />
                    <span className="font-serif-soft text-base text-zinc-100">
                      {opt.title}
                    </span>
                    {opt.badge && (
                      <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] text-zinc-300">
                        {opt.badge}
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-[11px] text-zinc-400">
                    {opt.meta}
                  </span>
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed pl-4">
                  {opt.desc}
                </p>
              </button>
            );
          })}
        </div>

        {/* Last Attempt Preview (if available) */}
        {!loadingHistory && latestAttempt && (
          <div className="flex flex-wrap items-center justify-between gap-4 border-y border-[var(--border-subtle)] py-5">
            <div className="flex items-baseline gap-3">
              <span className="font-serif-soft text-3xl text-zinc-100">
                {latestAttempt.overallScore}%
              </span>
              <span className="text-xs text-zinc-400">{latestAttempt.archetypeName}</span>
              <span className="text-xs text-zinc-500">
                · {formatShortDate(latestAttempt.createdAt)}
              </span>
              {attempts.length > 1 && (
                <DeltaBadge
                  delta={latestAttempt.overallScore - attempts[1].overallScore}
                />
              )}
            </div>

            <button
              type="button"
              onClick={viewLastResults}
              className="text-xs text-zinc-400 hover:text-zinc-100 inline-flex items-center gap-1 transition cursor-pointer"
            >
              Last summary <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Quiet 6-Dimension Chip Row */}
        <div className="flex flex-wrap gap-2">
          {ASSESSMENT_DIMENSIONS.map((dim) => (
            <span
              key={dim.id}
              className="rounded-full border border-[var(--border-subtle)] bg-white/[0.02] px-3 py-1 text-xs text-zinc-400"
            >
              {dim.shortLabel}
            </span>
          ))}
        </div>

        {/* Actions */}
        <div className="flex items-center justify-between gap-4 border-t border-[var(--border-subtle)] pt-6">
          <Link
            href="/"
            onClick={() => sfx.tick(440)}
            className="text-xs text-zinc-500 hover:text-zinc-200 inline-flex items-center gap-1.5 transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Summary
          </Link>

          <button
            type="button"
            onClick={() => {
              sfx.tick(520);
              setSteadinessOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-full bg-zinc-100 text-zinc-950 px-6 py-2.5 text-xs font-medium hover:bg-white transition cursor-pointer"
          >
            Begin {quizMode === "quick" ? "Quick" : "Thorough"} <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <SteadinessCheckModal
          open={steadinessOpen}
          mode="self-check"
          onClose={() => setSteadinessOpen(false)}
          onProceed={startNewQuiz}
        />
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
      <div className="max-w-2xl mx-auto space-y-12 py-8">
        {quizDraft.restoredAt && (
          <div className="flex justify-center">
            <DraftRestoredPill
              restoredAt={quizDraft.restoredAt}
              label={`Resumed · ${Object.keys(answers).length} of ${activeQuestions.length} answered`}
              onDiscard={startNewQuiz}
            />
          </div>
        )}

        {/* Whisper-thin Progress */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-xs text-zinc-500">
            <span>
              {dimMeta.shortLabel} · {quizMode === "quick" ? "Quick" : "Thorough"}
            </span>
            <span className="tabular-nums">
              {currentIndex + 1} / {activeQuestions.length}
            </span>
          </div>
          <div className="h-[2px] w-full overflow-hidden rounded-full bg-white/[0.08]">
            <div
              style={{ width: `${progressPct}%` }}
              className="h-full bg-emerald-400/80 transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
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
            className="space-y-12 text-center"
          >
            <div className="space-y-2">
              <h2 className="font-serif-soft text-2xl sm:text-[32px] leading-snug text-zinc-50 min-h-[5.5rem] flex items-center justify-center">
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

            {/* Never  ◯ ○ • ○ ◯  Always */}
            <div className="space-y-4">
              <div className="flex items-center justify-center gap-4 sm:gap-7">
                <span className="text-xs text-zinc-500 w-12 text-right select-none">
                  Never
                </span>

                <div className="flex items-center justify-center gap-3.5 sm:gap-5">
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
                        className={`relative rounded-full border-2 transition-all duration-200 cursor-pointer flex items-center justify-center ${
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

                <span className="text-xs text-zinc-500 w-12 text-left select-none">
                  Always
                </span>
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
          <span className="text-[11px] text-zinc-600">1-5 keys</span>
        </div>
      </div>
    );
  }

  // ==================== RESULTS STAGE ====================
  if (!activeAttempt || !activeEvaluation) {
    return null;
  }

  const overallDelta = previousAttempt
    ? activeAttempt.overallScore - previousAttempt.overallScore
    : null;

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
      className="max-w-5xl mx-auto space-y-10 pb-6"
    >
      {/* Attempt History Strip (if multiple saved attempts) */}
      {attempts.length > 1 && (
        <div className="flex items-center gap-2 overflow-x-auto py-1.5 px-1 -mx-1">
          {attempts.slice(0, 6).map((a) => {
            const isCurrent = a.id === activeAttempt.id;
            return (
              <button
                key={a.id}
                type="button"
                onClick={() => {
                  setActiveAttemptId(a.id);
                  sfx.tick(500);
                }}
                className={`shrink-0 rounded-full border px-3 py-1 text-[11px] font-mono transition cursor-pointer ${
                  isCurrent
                    ? "border-zinc-100 bg-zinc-100 text-zinc-950 font-medium"
                    : "border-white/[0.07] bg-white/[0.02] text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {formatShortDate(a.createdAt)} · {a.overallScore}%
              </button>
            );
          })}
        </div>
      )}

      {/* Overall Score & Archetype */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 border-b border-white/[0.06] pb-8">
        <div className="space-y-3">
          {(() => {
            const age = computeEmotionalMaturityAge(activeEvaluation.overallScore);
            return (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono text-zinc-500">
                <span>
                  SELF-CHECK · {inferAttemptModeLabel(Object.keys(activeAttempt.answers).length).toUpperCase()} · {formatShortDate(activeAttempt.createdAt).toUpperCase()}
                </span>
                <span aria-hidden>·</span>
                <TermTooltip
                  title={`Emotional Maturity Age (${age.display})`}
                  definition={age.tooltip}
                >
                  <span className="font-sans text-xs text-zinc-400">
                    Emotional age {age.display}
                  </span>
                </TermTooltip>
              </div>
            );
          })()}
          <div className="flex flex-wrap items-baseline gap-4">
            <span className="font-mono text-5xl font-medium tracking-tight text-zinc-50">
              {activeEvaluation.overallScore}%
            </span>
            <DeltaBadge delta={overallDelta} />
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${archetypeBadgeClass}`}
            >
              <Sparkles className="h-3 w-3" />
              {activeEvaluation.archetype.name}
            </span>
          </div>
          <p className="text-sm text-zinc-400 max-w-xl">
            {activeEvaluation.archetype.tagline}
          </p>
        </div>
      </section>

      {/* 6 Dimensions: Radar + Horizontal Bars with Delta Comparison */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-5 h-64">
          <CalmRadarChart
            data={radarData}
            angleKey="dimension"
            showPrevious={Boolean(previousAttempt)}
            outerRadius="60%"
            tickFontSize={10.5}
          />
        </div>

        <div className="lg:col-span-7 space-y-4">
          {activeEvaluation.dimensions.map((dim) => {
            const prevScore = previousAttempt
              ? previousAttempt.dimensionScores[dim.dimension]
              : undefined;
            const delta = prevScore !== undefined ? dim.percent - prevScore : null;
            const isLowest = activeEvaluation.lowestDimensions.some(
              (l) => l.dimension === dim.dimension
            );

            return (
              <div key={dim.dimension} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span
                    className={`inline-flex items-center gap-2 ${
                      isLowest ? "text-zinc-100 font-medium" : "text-zinc-300"
                    }`}
                  >
                    <DimensionIcon
                      dimension={dim.dimension}
                      className={`h-3.5 w-3.5 ${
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
                  <div className="flex items-center gap-2 shrink-0">
                    <DeltaBadge delta={delta} />
                    <span className="font-mono text-zinc-100 w-9 text-right">
                      {dim.percent}%
                    </span>
                  </div>
                </div>
                <div className="h-[4px] w-full overflow-hidden rounded-full bg-white/[0.06]">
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
      <section className="space-y-4 border-t border-white/[0.06] pt-8">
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
      <section className="space-y-4 border-t border-white/[0.06] pt-8">
        <div>
          <h2 className="text-sm font-medium text-zinc-200">Patterns</h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Your clearest opportunities for growth right now
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {activeEvaluation.patterns.map((pattern) => (
            <div
              key={pattern.id}
              className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-zinc-500">
                <span>{pattern.dimensionLabel}</span>
                <span className="text-amber-300">{pattern.score}%</span>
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
      <section className="space-y-4 border-t border-white/[0.06] pt-8">
        <div>
          <h2 className="text-sm font-medium text-zinc-200">Scripts to try</h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Simple, ready-to-use words tailored to your two focus areas
          </p>
        </div>

        <div className="divide-y divide-white/[0.06]">
          {activeEvaluation.playbook.map((item, idx) => (
            <div key={item.id} className="py-5 first:pt-1 space-y-2">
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
                  className="inline-flex items-center gap-1 text-[11px] text-zinc-500 hover:text-zinc-200 transition cursor-pointer shrink-0"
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
              <p className="text-sm text-zinc-100 leading-relaxed pl-6 border-l border-emerald-400/35">
                {item.script}
              </p>
              <p className="text-[11px] text-zinc-500 pl-6">{item.whyItWorks}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Over time (when 2+ check-ins saved) */}
      {trendData.length >= 2 && (
        <section className="space-y-4 border-t border-white/[0.06] pt-8">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-medium text-zinc-200">Over time</h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                {trendData.length} saved check-ins stored privately on your device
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
              seriesName="Overall %"
              showYAxis
              showDots={false}
            />
          </div>
        </section>
      )}

      {/* Alignment with the 20 Signs of Emotional Maturity */}
      {markerAlignments.length > 0 && (
        <section className="space-y-4 border-t border-white/[0.06] pt-8">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-medium text-zinc-200">
                Aligned with Your 20 Markers
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                How today&apos;s check-in lines up with your live marker statuses - sync any shift in
                one click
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
                  className="py-3.5 first:pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono text-zinc-600">#{rec.marker.number}</span>
                      <span className="font-medium text-zinc-200">{rec.marker.sign}</span>
                      <StatusPill status={rec.marker.status} compact />
                    </div>
                    <p className="text-[11px] text-zinc-500 pl-6">{rec.rationale}</p>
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

      {/* Actions */}
      <section className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-6">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={startNewQuiz}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-4 py-2 text-xs text-zinc-200 hover:bg-white/[0.05] transition cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Check in again
          </button>

          <button
            type="button"
            onClick={handleCopyMarkdown}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-4 py-2 text-xs text-zinc-200 hover:bg-white/[0.05] transition cursor-pointer"
          >
            {copiedMd ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" /> Copied Markdown
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" /> Copy Summary
              </>
            )}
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
    </motion.div>
  );
}
