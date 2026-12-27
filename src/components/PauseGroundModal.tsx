"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  MessageCircleHeart,
  Sparkles,
  Wind,
  X,
} from "lucide-react";
import type { AppSpace, PersonalNames } from "@/lib/appSpace";
import { getLocalDateKey } from "@/lib/dateUtils";
import { TRANSITION_BACKDROP, TRANSITION_MODAL, TRANSITION_TAB } from "@/lib/motion";
import { sfx } from "@/lib/sfx";
import { isWebMode, webAddWin } from "@/lib/webStore";
import { createCouplesAppreciation } from "@/lib/couplesStore";

type GroundStateId = "heated" | "shutdown" | "misunderstood" | "anxious";

interface BreathPhase {
  label: string;
  cue: string;
  seconds: number;
  scale: number;
  glowOpacity: number;
}

const BREATH_PHASES: BreathPhase[] = [
  { label: "Breathe in", cue: "Slowly through your nose", seconds: 4, scale: 1.28, glowOpacity: 0.52 },
  { label: "Hold gently", cue: "Let your shoulders soften", seconds: 4, scale: 1.28, glowOpacity: 0.42 },
  { label: "Breathe out", cue: "Long, quiet exhale", seconds: 6, scale: 0.88, glowOpacity: 0.18 },
];

const BODY_RELEASES = [
  "Drop your shoulders away from your ears",
  "Unclench your jaw and soften your tongue",
  "Feel both feet resting on the floor",
];

const GROUND_STATES: {
  id: GroundStateId;
  label: string;
  hint: string;
}[] = [
  { id: "heated", label: "Feeling heated", hint: "Heart racing, urge to react fast" },
  { id: "shutdown", label: "Wanting to shut down", hint: "Going quiet, pulling away" },
  { id: "misunderstood", label: "Feeling misunderstood", hint: "Urge to over-explain or defend" },
  { id: "anxious", label: "Anxious or spiraling", hint: "Mind racing, worst-case loops" },
];

function getTailoredScripts(
  stateId: GroundStateId,
  space: AppSpace,
  names: PersonalNames
): { label: string; text: string }[] {
  const p = names.partnerName.trim();
  const who = space === "ourselves" && p ? p : "you";
  const prefix = space === "ourselves" && p ? `Hey ${p}, ` : "";

  switch (stateId) {
    case "heated":
      return [
        {
          label: "Ask for a calm pause",
          text: `${prefix}I care about ${space === "ourselves" ? "us" : "this conversation"} and I can feel myself getting flooded. Can I take 20 minutes to cool down so I can really listen?`,
        },
        {
          label: "Slow the room down",
          text: `${prefix}I don't want to say something I don't mean. Let's pause for a moment and come back to this once we're both calmer.`,
        },
        {
          label: "Quiet reminder to yourself",
          text: "I don't have to solve this in the next two minutes. Waiting until I'm grounded is strength, not avoidance.",
        },
      ];
    case "shutdown":
      return [
        {
          label: "Stay connected while taking space",
          text: `${prefix}I'm feeling a little overwhelmed and starting to go quiet. I'm not shutting ${who} out - I just need a few quiet minutes to gather my words.`,
        },
        {
          label: "Name the hurt plainly",
          text: `${prefix}Something just landed a bit tenderly for me. Can we slow down for a second?`,
        },
        {
          label: "Quiet reminder to yourself",
          text: "Saying 'I need a minute' keeps the door open. I can protect my peace without disappearing.",
        },
      ];
    case "misunderstood":
      return [
        {
          label: "Two calm sentences",
          text: `${prefix}I want to make sure I really heard your side first before I share mine. Can you tell me what felt hardest about that?`,
        },
        {
          label: "Clarify without defending",
          text: `${prefix}My intention wasn't to hurt ${who}, and I can see why it landed poorly. I'm here to work through it together.`,
        },
        {
          label: "Quiet reminder to yourself",
          text: "Being understood feels good, and staying calm works better than explaining five different ways.",
        },
      ];
    case "anxious":
    default:
      return [
        {
          label: "Ask directly instead of guessing",
          text: `${prefix}My mind is filling in some blanks right now and I'd rather check in plainly - are we okay?`,
        },
        {
          label: "Anchor to what is true right now",
          text: "Right now, in this exact minute, I am safe. A strong feeling is not an emergency.",
        },
        {
          label: "Gentle boundary with your phone",
          text: "I can set my phone down for 15 minutes, drink a glass of water, and come back with clearer eyes.",
        },
      ];
  }
}

export function PauseGroundModal({
  open,
  onClose,
  space,
  names,
}: {
  open: boolean;
  onClose: () => void;
  space: AppSpace;
  names: PersonalNames;
}) {
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(BREATH_PHASES[0].seconds);
  const [cyclesDone, setCyclesDone] = useState(0);
  const [checkedBody, setCheckedBody] = useState<number[]>([]);
  const [selectedState, setSelectedState] = useState<GroundStateId>("heated");
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [winSaved, setWinSaved] = useState(false);
  const [savingWin, setSavingWin] = useState(false);

  const phaseRef = useRef(0);

  // Reset calmly whenever opened
  useEffect(() => {
    if (!open) return;
    setStep(0);
    setPhaseIdx(0);
    phaseRef.current = 0;
    setSecondsLeft(BREATH_PHASES[0].seconds);
    setCyclesDone(0);
    setCheckedBody([]);
    setCopiedIdx(null);
    setWinSaved(false);
  }, [open]);

  // Escape to close
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  // Smooth 4-4-6 breathing cadence on Step 0
  useEffect(() => {
    if (!open || step !== 0) return;

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev > 1) return prev - 1;
        const nextIdx = (phaseRef.current + 1) % BREATH_PHASES.length;
        phaseRef.current = nextIdx;
        setPhaseIdx(nextIdx);
        if (nextIdx === 0) {
          setCyclesDone((c) => c + 1);
          sfx.tick(520);
        } else {
          sfx.tick(nextIdx === 1 ? 480 : 410);
        }
        return BREATH_PHASES[nextIdx].seconds;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [open, step]);

  const currentPhase = BREATH_PHASES[phaseIdx];
  const scripts = getTailoredScripts(selectedState, space, names);

  const handleCopy = async (idx: number, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      sfx.tick(590);
      setTimeout(() => setCopiedIdx((c) => (c === idx ? null : c)), 1800);
    } catch {
      // ignore
    }
  };

  const handleSaveAsWin = async () => {
    if (savingWin || winSaved) return;
    setSavingWin(true);
    try {
      const localDate = getLocalDateKey();

      if (space === "ourselves") {
        await createCouplesAppreciation({
          author: "together",
          title: "Paused and grounded before reacting",
          note: "Took a calm breath and chose steadier words in a tender moment.",
          sticker: "cloud",
          entryDate: localDate,
        });
      } else if (isWebMode()) {
        webAddWin({
          title: "Paused and grounded myself in a tense moment",
          note: "Took a slow breath and stepped back before reacting.",
          sticker: "cloud",
          winDate: localDate,
        });
      } else {
        await fetch("/api/wins", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: "Paused and grounded myself in a tense moment",
            note: "Took a slow breath and stepped back before reacting.",
            sticker: "cloud",
            winDate: localDate,
          }),
        });
      }
      setWinSaved(true);
      sfx.chime();
    } catch {
      // non-fatal
    } finally {
      setSavingWin(false);
    }
  };

  const toggleBodyRelease = (idx: number) => {
    sfx.tick(540);
    setCheckedBody((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[140] flex items-center justify-center p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Take a Breath"
        >
          <motion.button
            type="button"
            aria-label="Close Take a Breath"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={TRANSITION_BACKDROP}
            onClick={onClose}
            className="fixed inset-0 bg-black/65 backdrop-blur-md cursor-default"
          />

          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={TRANSITION_MODAL}
            className="relative z-10 w-full max-w-lg rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 sm:p-8 shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-300">
                  <Wind className="h-4 w-4" />
                </span>
                <div>
                  <div className="text-sm font-medium text-zinc-100">Take a Breath</div>
                  <div className="text-[11px] text-zinc-500">
                    {step === 0
                      ? "1 of 3 · Slow your nervous system"
                      : step === 1
                        ? "2 of 3 · Soften your body"
                        : "3 of 3 · Calm words ready to use"}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Step Body */}
            <div className="pt-6 min-h-[340px] flex flex-col justify-between">
              <AnimatePresence mode="wait">
                {/* STEP 0: 4-4-6 BREATHING ORB */}
                {step === 0 && (
                  <motion.div
                    key="pause-breath"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={TRANSITION_TAB}
                    className="flex flex-col items-center text-center space-y-6 py-2"
                  >
                    <div className="relative flex h-44 w-44 items-center justify-center">
                      <motion.div
                        aria-hidden
                        animate={{
                          scale: currentPhase.scale,
                          opacity: currentPhase.glowOpacity,
                        }}
                        transition={{
                          duration: currentPhase.seconds,
                          ease: "easeInOut",
                        }}
                        style={{
                          background:
                            "radial-gradient(circle, rgba(153,167,141,0.36) 0%, rgba(153,167,141,0.14) 44%, rgba(153,167,141,0) 72%)",
                        }}
                        className="pointer-events-none absolute h-48 w-48 rounded-full"
                      />
                      <motion.div
                        animate={{ scale: currentPhase.scale }}
                        transition={{
                          duration: currentPhase.seconds,
                          ease: "easeInOut",
                        }}
                        className="relative flex h-28 w-28 flex-col items-center justify-center rounded-full border border-emerald-400/35 bg-emerald-500/12"
                      >
                        <span className="font-serif-soft text-2xl text-zinc-50 tabular-nums">
                          {secondsLeft}
                        </span>
                        <span className="text-[11px] text-emerald-200 font-medium">
                          {currentPhase.label}
                        </span>
                      </motion.div>
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-sm text-zinc-200">{currentPhase.cue}</p>
                      <p className="text-xs text-zinc-500">
                        4s in · 4s hold · 6s out{" "}
                        {cyclesDone > 0
                          ? `· ${cyclesDone} ${cyclesDone === 1 ? "breath" : "breaths"} completed`
                          : "· take 2 or 3 slow breaths"}
                      </p>
                    </div>

                    <div className="flex items-center justify-center gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          sfx.tick(560);
                          setStep(1);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2.5 text-xs font-medium transition cursor-pointer"
                      >
                        {cyclesDone >= 1 ? "I'm steadier · next" : "Continue to body & words"}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </motion.div>
                )}

                {/* STEP 1: BODY RELEASE & STATE PICKER */}
                {step === 1 && (
                  <motion.div
                    key="pause-body"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={TRANSITION_TAB}
                    className="space-y-6"
                  >
                    <div className="space-y-2.5">
                      <div className="text-xs text-zinc-500">Quick body release (tap as you do each)</div>
                      <div className="space-y-2">
                        {BODY_RELEASES.map((cue, idx) => {
                          const done = checkedBody.includes(idx);
                          return (
                            <button
                              key={cue}
                              type="button"
                              onClick={() => toggleBodyRelease(idx)}
                              className={`w-full flex items-center gap-3 rounded-2xl border px-4 py-2.5 text-left text-xs transition cursor-pointer ${
                                done
                                  ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-100"
                                  : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-300 hover:border-[var(--border-strong)]"
                              }`}
                            >
                              <span
                                className={`flex h-5 w-5 items-center justify-center rounded-full border shrink-0 transition ${
                                  done
                                    ? "border-emerald-400/50 bg-emerald-400/20 text-emerald-200"
                                    : "border-[var(--border-strong)]"
                                }`}
                              >
                                {done && <Check className="h-3 w-3" />}
                              </span>
                              <span>{cue}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <div className="text-xs text-zinc-500">
                        What feels closest right now? (picks calm scripts for you)
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {GROUND_STATES.map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => {
                              sfx.tick(580);
                              setSelectedState(st.id);
                              setStep(2);
                            }}
                            className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.06] hover:border-[var(--border-strong)] px-3.5 py-3 text-left transition cursor-pointer"
                          >
                            <div className="text-xs font-medium text-zinc-100">{st.label}</div>
                            <div className="text-[11px] text-zinc-500 mt-0.5">{st.hint}</div>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          sfx.tick(460);
                          setStep(0);
                        }}
                        className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" /> Back to breath
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          sfx.tick(540);
                          setStep(2);
                        }}
                        className="inline-flex items-center gap-1 text-xs text-zinc-300 hover:text-zinc-50 transition cursor-pointer"
                      >
                        See scripts <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </motion.div>
                )}

                {/* STEP 2: CALM SCRIPTS + SAVE WIN */}
                {step === 2 && (
                  <motion.div
                    key="pause-scripts"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={TRANSITION_TAB}
                    className="space-y-4"
                  >
                    <div className="flex flex-wrap gap-1.5">
                      {GROUND_STATES.map((st) => {
                        const active = selectedState === st.id;
                        return (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => {
                              sfx.tick(520);
                              setSelectedState(st.id);
                            }}
                            className={`rounded-full px-3 py-1 text-[11px] border transition cursor-pointer ${
                              active
                                ? "border-emerald-400/35 bg-emerald-500/12 text-emerald-200 font-medium"
                                : "border-[var(--border-subtle)] text-zinc-400 hover:text-zinc-200"
                            }`}
                          >
                            {st.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="space-y-2.5">
                      {scripts.map((s, idx) => (
                        <div
                          key={s.label}
                          className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.025] p-3.5 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] text-zinc-500">{s.label}</span>
                            <button
                              type="button"
                              onClick={() => handleCopy(idx, s.text)}
                              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] text-zinc-300 hover:text-zinc-50 hover:bg-white/[0.06] transition cursor-pointer"
                            >
                              {copiedIdx === idx ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-300" /> Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" /> Copy
                                </>
                              )}
                            </button>
                          </div>
                          <p className="text-xs sm:text-sm text-zinc-100 leading-relaxed">
                            &ldquo;{s.text}&rdquo;
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-[var(--border-subtle)]">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleSaveAsWin}
                          disabled={savingWin || winSaved}
                          className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium transition cursor-pointer ${
                            winSaved
                              ? "border border-emerald-400/30 bg-emerald-500/12 text-emerald-200"
                              : "border border-[var(--border-strong)] bg-white/[0.03] text-zinc-200 hover:bg-white/[0.07]"
                          }`}
                        >
                          {winSaved ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-300" /> Saved to{" "}
                              {space === "ourselves" ? "Appreciations" : "Small Wins"}
                            </>
                          ) : (
                            <>
                              <Sparkles className="h-3.5 w-3.5 text-amber-300" /> Save as a{" "}
                              {space === "ourselves" ? "Win" : "Small Win"}
                            </>
                          )}
                        </button>
                        <Link
                          href={space === "ourselves" ? "/us/talk" : "/talk"}
                          onClick={() => {
                            sfx.tick(540);
                            onClose();
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] px-3.5 py-2 text-xs text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05] transition"
                        >
                          <MessageCircleHeart className="h-3.5 w-3.5" /> Talk it through
                        </Link>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          sfx.tick(520);
                          onClose();
                        }}
                        className="rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-2 text-xs font-medium transition cursor-pointer"
                      >
                        Done
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
