"use client";

import React, { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Check,
  Keyboard,
  MessageCircle,
  Pointer,
  RotateCcw,
  Shuffle,
} from "lucide-react";
import {
  QUIET_KEYS_THREADS,
  type QuietChatThread,
  type QuietChatTurn,
} from "@/components/quietKeysThreads";
import { QuietKeysScenariosStage } from "@/components/QuietKeysScenariosStage";
import type { FireflyCanvasHandle } from "@/components/FireflySanctuaryCanvas";
import { EASE_PEACE } from "@/lib/motion";
import { sfx } from "@/lib/sfx";
import type { ChoiceQuality } from "../types";

interface DraftOption {
  id: string;
  quality: ChoiceQuality;
  text: string;
}

function shuffledOptions(turn: QuietChatTurn, seed: number): DraftOption[] {
  const list: DraftOption[] = [
    { id: "grounded", quality: "grounded", text: turn.grounded },
    { id: "mixed", quality: "mixed", text: turn.mixed },
    { id: "reactive", quality: "reactive", text: turn.reactive },
  ];
  // Deterministic light rotation per turn + seed so options don't sit in fixed positions
  const rot = seed % 3;
  return [...list.slice(rot), ...list.slice(0, rot)];
}

export function TextThreadsPlayer() {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [interactionMode, setInteractionMode] = useState<"tap" | "type">("tap");
  const [skillFilter, setSkillFilter] = useState<string>("all");
  const [threadIdx, setThreadIdx] = useState(0);

  // Tap-to-Reply state
  const [turnIndex, setTurnIndex] = useState(0);
  const [sentReplies, setSentReplies] = useState<
    { incoming: string; reply: string; insight: string }[]
  >([]);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [nudge, setNudge] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);

  const noopParticleRef = useRef<FireflyCanvasHandle | null>(null);

  const skills = useMemo(() => {
    const seen = new Set<string>();
    const list: { id: string; label: string }[] = [];
    for (const t of QUIET_KEYS_THREADS) {
      if (!seen.has(t.dimension)) {
        seen.add(t.dimension);
        list.push({ id: t.dimension, label: t.dimensionLabel });
      }
    }
    return list;
  }, []);

  const filteredThreads = useMemo(
    () =>
      skillFilter === "all"
        ? QUIET_KEYS_THREADS
        : QUIET_KEYS_THREADS.filter((t) => t.dimension === skillFilter),
    [skillFilter]
  );

  const thread: QuietChatThread =
    filteredThreads[threadIdx % filteredThreads.length] ?? QUIET_KEYS_THREADS[0];

  const currentTurn = thread.turns[turnIndex];
  const options = useMemo(
    () =>
      currentTurn
        ? shuffledOptions(currentTurn, threadIdx + turnIndex * 2)
        : [],
    [currentTurn, threadIdx, turnIndex]
  );

  const selectThreadAt = (nextIdx: number) => {
    sfx.tick(540);
    setThreadIdx(nextIdx);
    setTurnIndex(0);
    setSentReplies([]);
    setDismissedIds([]);
    setNudge(null);
    setCompleted(false);
  };

  const handleNextRandom = () => {
    const next = (threadIdx + 1) % filteredThreads.length;
    selectThreadAt(next);
  };

  const handleReplay = () => {
    selectThreadAt(threadIdx);
  };

  const handlePickOption = (opt: DraftOption) => {
    if (!currentTurn) return;
    if (opt.quality !== "grounded") {
      sfx.keyMiss();
      setDismissedIds((prev) => (prev.includes(opt.id) ? prev : [...prev, opt.id]));
      setNudge(
        opt.quality === "mixed"
          ? "Notice the hedging or people-pleasing urge - try the steadier reply."
          : "Notice the defensive snap - try the calmer, direct reply."
      );
      return;
    }

    sfx.messageSend();
    setDismissedIds([]);
    setNudge(null);
    setSentReplies((prev) => [
      ...prev,
      {
        incoming: currentTurn.incoming,
        reply: opt.text,
        insight: currentTurn.insight,
      },
    ]);

    if (turnIndex < thread.turns.length - 1) {
      setTurnIndex((i) => i + 1);
      setTimeout(() => sfx.messageArrive(), 240);
    } else {
      setCompleted(true);
      setTimeout(() => sfx.tempoResolve(), 260);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Compact Mode & Skill Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 max-w-full">
          <button
            type="button"
            onClick={() => {
              sfx.tick(500);
              setSkillFilter("all");
              setThreadIdx(0);
              setTurnIndex(0);
              setSentReplies([]);
              setDismissedIds([]);
              setNudge(null);
              setCompleted(false);
            }}
            className={`shrink-0 rounded-full border px-3 py-1 text-xs transition cursor-pointer ${
              skillFilter === "all"
                ? "border-[var(--border-strong)] bg-white/[0.09] text-zinc-100 font-medium"
                : "border-[var(--border-subtle)] text-zinc-400 hover:text-zinc-200"
            }`}
          >
            All (18)
          </button>
          {skills.map((sk) => (
            <button
              key={sk.id}
              type="button"
              onClick={() => {
                sfx.tick(520);
                setSkillFilter(sk.id);
                setThreadIdx(0);
                setTurnIndex(0);
                setSentReplies([]);
                setDismissedIds([]);
                setNudge(null);
                setCompleted(false);
              }}
              className={`shrink-0 rounded-full border px-3 py-1 text-xs transition cursor-pointer ${
                skillFilter === sk.id
                  ? "border-[var(--border-strong)] bg-white/[0.09] text-zinc-100 font-medium"
                  : "border-[var(--border-subtle)] text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {sk.label}
            </button>
          ))}
        </div>

        {/* Tap to Pick vs. Type to Rehearse */}
        <div
          role="group"
          aria-label="Practice interaction style"
          className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-white/[0.025] p-0.5 text-xs shrink-0"
        >
          <button
            type="button"
            onClick={() => {
              sfx.tick(520);
              setInteractionMode("tap");
            }}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 transition cursor-pointer ${
              interactionMode === "tap"
                ? "bg-zinc-100 text-zinc-950 font-medium"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Pointer className="h-3 w-3" />
            Tap
          </button>
          <button
            type="button"
            onClick={() => {
              sfx.tick(560);
              setInteractionMode("type");
            }}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 transition cursor-pointer ${
              interactionMode === "type"
                ? "bg-zinc-100 text-zinc-950 font-medium"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Keyboard className="h-3 w-3" />
            Type
          </button>
        </div>
      </div>

      {interactionMode === "type" ? (
        <div className="mirror-card rounded-3xl p-4 sm:p-6 min-h-[460px] flex flex-col">
          <QuietKeysScenariosStage
            active={true}
            soundOn={true}
            reducedMotion={prefersReducedMotion}
            particleRef={noopParticleRef}
            onClose={() => setInteractionMode("tap")}
          />
        </div>
      ) : (
        <div className="mirror-card rounded-3xl p-4 sm:p-6 space-y-5">
          {/* Thread Header */}
          <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3.5">
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2">
                <MessageCircle className="h-3.5 w-3.5 text-emerald-300/80 shrink-0" />
                <span className="font-serif-soft text-lg text-zinc-50 truncate">
                  {thread.title}
                </span>
                <span className="hidden sm:inline rounded-full border border-[var(--border-subtle)] bg-white/[0.03] px-2 py-0.5 text-[10.5px] text-zinc-400">
                  {thread.dimensionLabel}
                </span>
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">{thread.hook}</p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="flex items-center gap-1" aria-label={`Turn ${Math.min(3, turnIndex + 1)} of 3`}>
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className={`h-1.5 rounded-full transition-all ${
                      completed || i < sentReplies.length
                        ? "w-3 bg-emerald-300/80"
                        : i === turnIndex
                          ? "w-2.5 bg-zinc-300"
                          : "w-1.5 bg-zinc-700"
                    }`}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={handleNextRandom}
                title="Next text thread"
                aria-label="Next text thread"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-white/[0.03] hover:bg-white/[0.08] text-zinc-300 transition cursor-pointer"
              >
                <Shuffle className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Conversation Stream */}
          <div className="space-y-3">
            {sentReplies.map((item, i) => (
              <React.Fragment key={i}>
                <div className="flex justify-start">
                  <div className="max-w-[88%] rounded-2xl rounded-bl-sm bg-white/[0.04] px-4 py-2.5 text-sm text-zinc-300/80">
                    {item.incoming}
                  </div>
                </div>
                <div className="flex justify-end">
                  <div className="max-w-[88%] rounded-2xl rounded-br-sm border border-emerald-300/20 bg-emerald-400/[0.09] px-4 py-2.5 text-sm text-zinc-100">
                    {item.reply}
                  </div>
                </div>
              </React.Fragment>
            ))}

            {!completed && currentTurn && (
              <motion.div
                key={`${thread.id}-in-${turnIndex}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, ease: EASE_PEACE }}
                className="flex justify-start"
              >
                <div className="max-w-[88%] rounded-2xl rounded-bl-sm border border-[var(--border-strong)] bg-white/[0.055] px-4 py-3 text-[15px] sm:text-base text-zinc-50 leading-relaxed">
                  {currentTurn.incoming}
                </div>
              </motion.div>
            )}

            {completed && (
              <motion.div
                key={`${thread.id}-closing`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, ease: EASE_PEACE }}
                className="flex justify-start"
              >
                <div className="max-w-[88%] rounded-2xl rounded-bl-sm bg-white/[0.045] px-4 py-2.5 text-sm text-zinc-200">
                  {thread.closingReply}
                </div>
              </motion.div>
            )}
          </div>

          {/* Reply Picker OR Completion Insights */}
          {completed ? (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, ease: EASE_PEACE }}
              className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.025] p-4 space-y-3.5"
            >
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300">
                <Check className="h-3.5 w-3.5" />
                3 steady replies practiced
              </div>
              <div className="space-y-2">
                {sentReplies.map((r, i) => (
                  <div key={i} className="flex items-start gap-2 text-xs text-zinc-300 leading-relaxed">
                    <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-emerald-300/80 shrink-0" />
                    <span>{r.insight}</span>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleNextRandom}
                  className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-2 text-xs font-medium transition cursor-pointer"
                >
                  Next text thread
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleReplay}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.03] hover:bg-white/[0.07] px-3.5 py-2 text-xs text-zinc-300 transition cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  Replay
                </button>
              </div>
            </motion.div>
          ) : (
            <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Tap the steadier reply to send</span>
                {nudge && <span className="text-rose-200/85">{nudge}</span>}
              </div>
              <div className="space-y-2">
                <AnimatePresence mode="popLayout">
                  {options.map((opt) => {
                    const isDismissed = dismissedIds.includes(opt.id);
                    return (
                      <button
                        key={`${thread.id}-${turnIndex}-${opt.id}`}
                        type="button"
                        disabled={isDismissed}
                        onClick={() => handlePickOption(opt)}
                        className={`w-full rounded-2xl border px-4 py-3 text-left text-sm leading-relaxed transition ${
                          isDismissed
                            ? "border-transparent bg-white/[0.01] text-zinc-500 opacity-40 line-through cursor-default"
                            : "border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.07] hover:border-[var(--border-strong)] text-zinc-100 cursor-pointer"
                        }`}
                      >
                        {opt.text}
                      </button>
                    );
                  })}
                </AnimatePresence>
              </div>
            </div>
          )}

          {/* Quick Thread Selector Strip */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1 border-t border-[var(--border-subtle)]">
            {filteredThreads.map((t, idx) => (
              <button
                key={t.id}
                type="button"
                onClick={() => selectThreadAt(idx)}
                className={`shrink-0 rounded-full px-3 py-1 text-[11px] transition cursor-pointer ${
                  idx === threadIdx % filteredThreads.length
                    ? "bg-white/[0.1] text-zinc-100 font-medium"
                    : "text-zinc-500 hover:text-zinc-300"
                }`}
              >
                {t.title}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
