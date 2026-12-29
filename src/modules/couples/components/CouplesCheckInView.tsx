"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { EASE_PEACE } from "@/lib/motion";
import { ArrowLeft, ArrowRight, RotateCcw, Sparkles } from "lucide-react";
import { DraftRestoredPill } from "@/components/DraftRestoredPill";
import { SteadinessCheckModal } from "@/components/SteadinessCheckModal";
import {
  formatPartnerLabels,
  getPersonalNames,
  speakerDisplayName,
  subscribeActiveCouplesSpaceId,
  subscribePersonalNames,
  type PartnerSpeaker,
  type PersonalNames,
} from "@/lib/appSpace";
import { getWorkspacePrefs, subscribeWorkspacePrefs } from "@/lib/workspacePrefs";
import { getDimensionBand } from "@/modules/assessment/frameworks";
import { audioSanctuary } from "@/lib/audioController";
import { createCouplesAssessment, loadCouplesData } from "@/lib/couplesStore";
import { readDraft, useAutoDraft } from "@/lib/draftStore";
import { sfx } from "@/lib/sfx";
import { PartnerSpeakerPill } from "@/modules/couples/components/PartnerSpeakerPill";
import {
  COUPLES_QUESTIONS,
  evaluateCouplesCheckIn,
  getPillarBarClass,
  type CouplesPillarId,
} from "@/modules/couples/pillars";
import type { CouplesAssessmentRecord } from "@/modules/couples/types";

const SCALE_CIRCLES = [
  {
    value: 1,
    label: "Never",
    size: "h-12 w-12 sm:h-14 sm:w-14",
    active: "border-cyan-400 bg-cyan-400/80 scale-105",
  },
  {
    value: 2,
    label: "Rarely",
    size: "h-9 w-9 sm:h-11 sm:w-11",
    active: "border-amber-400 bg-amber-400/80 scale-105",
  },
  {
    value: 3,
    label: "Sometimes",
    size: "h-7 w-7 sm:h-8 sm:w-8",
    active: "border-zinc-300 bg-zinc-300/75 scale-105",
  },
  {
    value: 4,
    label: "Often",
    size: "h-9 w-9 sm:h-11 sm:w-11",
    active: "border-emerald-400/90 bg-emerald-400/75 scale-105",
  },
  {
    value: 5,
    label: "Always",
    size: "h-12 w-12 sm:h-14 sm:w-14",
    active: "border-emerald-400 bg-emerald-400/90 scale-105",
  },
];

export function CouplesCheckInView() {
  const [stage, setStage] = useState<"intro" | "quiz" | "results">("intro");
  const [steadinessOpen, setSteadinessOpen] = useState(false);
  const [names, setNames] = useState<PersonalNames>({ myName: "", partnerName: "" });
  const [speaker, setSpeaker] = useState<PartnerSpeaker>("together");
  const [attempts, setAttempts] = useState<CouplesAssessmentRecord[]>([]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [advancing, setAdvancing] = useState(false);
  const [showScores, setShowScores] = useState(false);

  const quizDraft = useAutoDraft(
    "couples_self_check_quiz",
    { speaker, index, answers },
    {
      enabled: stage === "quiz",
      isEmpty: (d) => Object.keys(d.answers).length === 0,
    }
  );

  useEffect(() => {
    const saved = readDraft<{
      speaker?: PartnerSpeaker;
      index?: number;
      answers?: Record<number, number>;
    }>("couples_self_check_quiz");
    if (saved?.data?.answers && Object.keys(saved.data.answers).length > 0) {
      setAnswers(saved.data.answers);
      if (saved.data.speaker) setSpeaker(saved.data.speaker);
      const safeIdx = Math.min(
        COUPLES_QUESTIONS.length - 1,
        Math.max(0, Number(saved.data.index ?? 0))
      );
      setIndex(safeIdx);
      setStage("quiz");
      quizDraft.markHydrated(saved.updatedAt);
    } else {
      quizDraft.markHydrated(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setNames(getPersonalNames());
    setShowScores(getWorkspacePrefs().showScores);
    const unsub = subscribePersonalNames(setNames);
    const unsubPrefs = subscribeWorkspacePrefs(() => {
      setShowScores(getWorkspacePrefs().showScores);
    });
    loadCouplesData().then((b) => setAttempts(b.assessments));
    const unsubSpace = subscribeActiveCouplesSpaceId(() => {
      loadCouplesData().then((b) => setAttempts(b.assessments));
    });
    return () => {
      unsub();
      unsubPrefs();
      unsubSpace();
    };
  }, []);

  // Gentle Voice Guide narration after the question fades in and settles + lookahead prefetch
  useEffect(() => {
    if (stage !== "quiz") {
      audioSanctuary.stopSpeaking();
      return;
    }
    const q = COUPLES_QUESTIONS[index];
    if (q) audioSanctuary.speak(q.text, { delayMs: 740 });
    const nextQ = COUPLES_QUESTIONS[index + 1];
    if (nextQ) audioSanctuary.prefetch(nextQ.text);
    return () => {
      audioSanctuary.stopSpeaking();
    };
  }, [stage, index]);

  const finishQuiz = useCallback(
    async (finalAnswers: Record<number, number>) => {
      const ev = evaluateCouplesCheckIn(finalAnswers);
      const pillarScores = ev.pillars.reduce(
        (acc, p) => {
          acc[p.id] = p.percent;
          return acc;
        },
        {} as Record<CouplesPillarId, number>
      );
      const bundle = await createCouplesAssessment({
        speaker,
        overallScore: ev.overallScore,
        pillarScores,
        answers: finalAnswers,
        archetypeName: ev.archetype.name,
      });
      quizDraft.clearNow();
      setAttempts(bundle.assessments);
      setStage("results");
      sfx.chime();
    },
    [quizDraft, speaker]
  );

  const selectVal = useCallback(
    (val: number) => {
      if (advancing) return;
      const q = COUPLES_QUESTIONS[index];
      if (!q) return;
      const updated = { ...answers, [q.id]: val };
      setAnswers(updated);
      setAdvancing(true);
      sfx.tick(460 + val * 30);

      setTimeout(() => {
        if (index + 1 < COUPLES_QUESTIONS.length) {
          setIndex((i) => i + 1);
          setAdvancing(false);
        } else {
          setAdvancing(false);
          void finishQuiz(updated);
        }
      }, 240);
    },
    [advancing, answers, finishQuiz, index]
  );

  const labels = formatPartnerLabels(names);

  if (stage === "intro") {
    const latest = attempts[0];
    return (
      <div className="max-w-2xl mx-auto py-8 text-center space-y-8">
        <div className="space-y-2.5">
          <div className="text-xs text-zinc-500">
            Couples Deep Reflection · 18 questions · ~3 min · anytime
          </div>
          <h1 className="text-3xl sm:text-4xl text-zinc-50 leading-tight">
            How are things feeling for {labels.pairTitle}?
          </h1>
          <p className="text-sm text-zinc-400 max-w-md mx-auto leading-relaxed">
            Answer together on the couch, or take turns from your own point of view. No schedule and
            no right or wrong scores - just gentle clarity.
          </p>
        </div>

        <div className="flex justify-center">
          <PartnerSpeakerPill
            value={speaker}
            onChange={setSpeaker}
            names={names}
            layoutPrefix="couples-quiz-speaker"
            prefixLabel="Answering as"
          />
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              sfx.tick(520);
              setSteadinessOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-7 py-3 text-sm font-medium transition cursor-pointer"
          >
            Begin Deep Reflection <ArrowRight className="h-4 w-4" />
          </button>

          {latest && (
            <button
              type="button"
              onClick={() => {
                setAnswers(latest.answers);
                setStage("results");
                sfx.tick(520);
              }}
              className="rounded-full border border-[var(--border-strong)] px-5 py-3 text-xs text-zinc-300 hover:text-zinc-50 hover:bg-white/[0.04] transition cursor-pointer"
            >
              {showScores
                ? `View latest (${latest.overallScore}% · ${speakerDisplayName(latest.speaker, names)})`
                : `View latest reflection (${speakerDisplayName(latest.speaker, names)})`}
            </button>
          )}
        </div>

        <SteadinessCheckModal
          open={steadinessOpen}
          mode="couples-self-check"
          onClose={() => setSteadinessOpen(false)}
          onProceed={() => {
            setAnswers({});
            setIndex(0);
            setStage("quiz");
          }}
        />
      </div>
    );
  }

  if (stage === "quiz") {
    const q = COUPLES_QUESTIONS[index];
    const progressPct = Math.round(((index + 1) / COUPLES_QUESTIONS.length) * 100);
    const chosen = answers[q.id];

    return (
      <div className="max-w-2xl mx-auto py-4 space-y-10">
        {quizDraft.restoredAt && (
          <div className="flex justify-center">
            <DraftRestoredPill
              restoredAt={quizDraft.restoredAt}
              label={`Resumed · ${Object.keys(answers).length} of ${COUPLES_QUESTIONS.length} answered`}
              onDiscard={() => {
                quizDraft.clearNow();
                setAnswers({});
                setIndex(0);
                sfx.tick(440);
              }}
            />
          </div>
        )}

        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-xs text-zinc-500">
            <span>
              {index + 1} / {COUPLES_QUESTIONS.length} · {speakerDisplayName(speaker, names)}
            </span>
            <span>{progressPct}%</span>
          </div>
          <div className="h-1 w-full rounded-full bg-white/[0.06] overflow-hidden">
            <div
              style={{ width: `${progressPct}%` }}
              className="h-full rounded-full bg-emerald-400/80 transition-all duration-300"
            />
          </div>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={q.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.36, ease: EASE_PEACE }}
            className="text-center space-y-10 py-6"
          >
            <h2 className="font-serif-soft text-2xl sm:text-3xl text-zinc-50 leading-snug max-w-xl mx-auto">
              {q.text}
            </h2>

            <div className="flex items-center justify-center gap-3.5 sm:gap-6">
              <span className="text-xs text-zinc-500 hidden sm:inline">Never</span>
              {SCALE_CIRCLES.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => selectVal(c.value)}
                  aria-label={c.label}
                  className={`rounded-full border-2 transition-all duration-200 cursor-pointer ${c.size} ${
                    chosen === c.value
                      ? c.active
                      : "border-[var(--border-strong)] bg-white/[0.03] hover:bg-white/[0.07]"
                  }`}
                />
              ))}
              <span className="text-xs text-zinc-500 hidden sm:inline">Always</span>
            </div>
          </motion.div>
        </AnimatePresence>

        <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-4">
          <button
            type="button"
            onClick={() => {
              if (index > 0) setIndex((i) => i - 1);
              else setStage("intro");
              sfx.tick(420);
            }}
            className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-100 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </button>
          <span className="text-[11px] text-zinc-500">Tap a circle to continue</span>
        </div>
      </div>
    );
  }

  // Results View
  const evaluation = evaluateCouplesCheckIn(answers);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-4xl mx-auto space-y-9"
    >
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-5 border-b border-[var(--border-subtle)] pb-7">
        <div className="space-y-2">
          <div className="text-xs text-zinc-500">
            Couples Deep Reflection · {labels.pairTitle}
          </div>
          {showScores ? (
            <div className="flex flex-wrap items-baseline gap-3">
              <span className="font-serif-soft text-5xl text-zinc-50">
                {evaluation.overallScore}%
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-200">
                <Sparkles className="h-3 w-3" />
                {evaluation.archetype.name}
              </span>
            </div>
          ) : (
            <h1 className="font-serif-soft text-3xl sm:text-4xl text-zinc-50 leading-tight">
              {evaluation.archetype.name}
            </h1>
          )}
          <p className="text-sm text-zinc-400 max-w-xl">{evaluation.archetype.tagline}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setAnswers({});
              setIndex(0);
              setStage("intro");
              sfx.tick(500);
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] px-4 py-2 text-xs text-zinc-300 hover:text-zinc-100 transition cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Retake
          </button>
          <Link
            href="/us"
            className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2 text-xs font-medium transition"
          >
            Our Summary <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </section>

      <section className="space-y-4">
        {evaluation.pillars.map((p) => (
          <div key={p.id} className="space-y-1.5">
            <div className="flex items-center justify-between text-sm">
              <span className="text-zinc-200">{p.label}</span>
              <span className="text-xs text-zinc-400 tabular-nums">
                {showScores ? `${p.percent}%` : getDimensionBand(p.percent).label}
              </span>
            </div>
            <div className="h-[6px] w-full overflow-hidden rounded-full bg-white/[0.06]">
              <div
                style={{ width: `${p.percent}%` }}
                className={`h-full rounded-full ${getPillarBarClass(p.percent)} transition-all duration-500`}
              />
            </div>
            <p className="text-xs text-zinc-400">{p.cue}</p>
          </div>
        ))}
      </section>

      <section className="mirror-card rounded-3xl p-6 space-y-3">
        <div className="text-xs text-amber-300">
          Gentle invitation · {evaluation.focusPillar.label}
        </div>
        <h3 className="font-serif-soft text-lg text-zinc-100">{evaluation.focusTitle}</h3>
        <p className="text-sm text-zinc-300 leading-relaxed border-l-2 border-emerald-400/50 pl-3.5">
          {evaluation.focusScript}
        </p>
      </section>
    </motion.div>
  );
}
