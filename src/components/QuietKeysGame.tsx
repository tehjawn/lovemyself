"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Flame,
  Keyboard,
  MessageCircle,
  PenTool,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  Wind,
  X,
} from "lucide-react";
import {
  APPENDIX_CONCEPTS,
  CONCEPT_GROUPS,
  LANGUAGE_SIGNAL_GLOSSARY,
  type ConceptGroup,
} from "@/modules/appendix/appendixData";
import { EASE_PEACE, TRANSITION_BACKDROP } from "@/lib/motion";
import { sfx } from "@/lib/sfx";
import { FEELING_WORD_PALETTE } from "@/types/mirror";
import {
  FireflySanctuaryCanvas,
  type FireflyCanvasHandle,
} from "./FireflySanctuaryCanvas";
import {
  QuietKeysScenariosStage,
  type ScenarioTelemetry,
} from "./QuietKeysScenariosStage";

const QuietKeysTraceCanvas = dynamic(
  () => import("./QuietKeysTraceCanvas").then((m) => m.QuietKeysTraceCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="h-[188px] sm:h-[228px] w-full max-w-3xl flex items-center justify-center text-xs text-zinc-500">
        Preparing ink...
      </div>
    ),
  }
);

export type QuietKeysMode = "calm" | "tempo" | "scenarios";
type CalmInputMode = "type" | "trace";

interface TypingPrompt {
  id: string;
  /** Lowercase normalized typing target (letters, spaces, hyphens) */
  text: string;
  /** Original editorial display label */
  label: string;
  group: ConceptGroup;
  summary: string;
  cue: string;
  tier: 1 | 2 | 3;
}

interface QuietKeysStats {
  bestTempoWords: number;
  bestWpm: number;
  bestFlow: number;
  totalWords: number;
}

interface CelebrationBurst {
  id: number;
  ringClass: string;
  tier: 1 | 2 | 3 | 4;
}

const FLOW_TIERS: Record<
  1 | 2 | 3 | 4,
  {
    name: string;
    badgeClass: string;
    dotClass: string;
    ringClass: string;
    moteColor: string;
    glowColor: string;
    edgeGlow: string;
    whisper: string;
  }
> = {
  1: {
    name: "Quiet",
    badgeClass: "border-white/10 bg-white/[0.025] text-zinc-400",
    dotClass: "bg-emerald-300/65",
    ringClass: "border-zinc-400/25",
    moteColor: "rgba(154, 172, 156, 0.55)",
    glowColor: "rgba(154, 172, 156, 0.13)",
    edgeGlow: "rgba(154, 172, 156, 0.05)",
    whisper: "",
  },
  2: {
    name: "Steady",
    badgeClass: "border-emerald-400/20 bg-emerald-500/[0.07] text-emerald-200/85",
    dotClass: "bg-emerald-300/80",
    ringClass: "border-emerald-300/30",
    moteColor: "rgba(162, 190, 168, 0.62)",
    glowColor: "rgba(154, 178, 160, 0.16)",
    edgeGlow: "rgba(154, 178, 160, 0.08)",
    whisper: "steady flow · x2",
  },
  3: {
    name: "Warm Flow",
    badgeClass: "border-amber-300/22 bg-amber-300/[0.07] text-amber-200/85",
    dotClass: "bg-amber-200/80",
    ringClass: "border-amber-200/32",
    moteColor: "rgba(202, 188, 162, 0.66)",
    glowColor: "rgba(202, 188, 162, 0.17)",
    edgeGlow: "rgba(202, 188, 162, 0.1)",
    whisper: "warm resonance · x3",
  },
  4: {
    name: "Luminous",
    badgeClass: "border-amber-200/28 bg-amber-200/[0.09] text-amber-100/90",
    dotClass: "bg-amber-100/85",
    ringClass: "border-amber-200/38",
    moteColor: "rgba(216, 206, 186, 0.72)",
    glowColor: "rgba(212, 196, 168, 0.2)",
    edgeGlow: "rgba(212, 196, 168, 0.13)",
    whisper: "luminous flow · x4",
  },
};

function computeResonanceTier(streakCount: number, wpm: number): 1 | 2 | 3 | 4 {
  if (streakCount >= 10 || (streakCount >= 7 && wpm >= 75)) return 4;
  if (streakCount >= 6 || (streakCount >= 4 && wpm >= 60)) return 3;
  if (streakCount >= 3 || (streakCount >= 2 && wpm >= 45)) return 2;
  return 1;
}

const STATS_STORAGE_KEY = "lovemyself_quiet_keys_stats_v1";
const TEMPO_START_BPM = 64;
const TEMPO_MAX_BPM = 112;
const CALM_BPM = 48;
const MAX_LIVES = 3;

const GROUP_ACCENTS: Record<
  ConceptGroup,
  { glow: string; ring: string; dot: string; text: string; badge: string }
> = {
  body: {
    glow: "rgba(154, 172, 156, 0.14)",
    ring: "border-emerald-300/25",
    dot: "bg-emerald-300/75",
    text: "text-emerald-200/85",
    badge: "border-emerald-300/18 bg-emerald-400/[0.06] text-emerald-200/85",
  },
  mind: {
    glow: "rgba(202, 188, 162, 0.14)",
    ring: "border-amber-200/25",
    dot: "bg-amber-200/75",
    text: "text-amber-200/85",
    badge: "border-amber-200/18 bg-amber-300/[0.06] text-amber-200/85",
  },
  connection: {
    glow: "rgba(192, 166, 160, 0.14)",
    ring: "border-rose-200/25",
    dot: "bg-rose-200/75",
    text: "text-rose-200/85",
    badge: "border-rose-200/18 bg-rose-300/[0.06] text-rose-200/85",
  },
  support: {
    glow: "rgba(166, 186, 198, 0.14)",
    ring: "border-sky-200/25",
    dot: "bg-sky-200/75",
    text: "text-sky-200/85",
    badge: "border-sky-200/18 bg-sky-300/[0.06] text-sky-200/85",
  },
};

function sanitizeForTyping(raw: string): string {
  return raw
    .replace(/\([^)]*\)/g, "")
    .replace(/['’]/g, "")
    .replace(/\bvs\./gi, "vs")
    .replace(/[\/&]/g, " ")
    .replace(/[^a-zA-Z\s-]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function buildPromptBank(): TypingPrompt[] {
  const seen = new Set<string>();
  const list: TypingPrompt[] = [];

  const pushPrompt = (p: TypingPrompt) => {
    if (!p.text || p.text.length < 4 || seen.has(p.text)) return;
    seen.add(p.text);
    list.push(p);
  };

  // 1. Existing Appendix concepts (re-using real app vocabulary + 1-line cues)
  for (const c of APPENDIX_CONCEPTS) {
    const clean = sanitizeForTyping(c.term);
    if (!clean) continue;
    const words = clean.split(/\s+/).length;
    const tier: 1 | 2 | 3 =
      clean.length <= 12 && words === 1
        ? 1
        : clean.length <= 20
          ? 2
          : 3;
    pushPrompt({
      id: `concept-${c.id}`,
      text: clean,
      label: c.term,
      group: c.group,
      summary: c.summary,
      cue: c.cue,
      tier,
    });
  }

  // 2. Language signal glossary words (single-word warm-ups)
  for (const sig of LANGUAGE_SIGNAL_GLOSSARY) {
    const clean = sanitizeForTyping(sig.label);
    pushPrompt({
      id: `signal-${clean}`,
      text: clean,
      label: sig.label,
      group: "mind",
      summary: sig.summary,
      cue: "Noticing this pattern in real time creates breathing room to choose a steadier response.",
      tier: 1,
    });
  }

  // 3. Calm & steady feeling words from FEELING_WORD_PALETTE for approachable Tier 1 flow
  const calmWords = [
    ...FEELING_WORD_PALETTE.still,
    ...FEELING_WORD_PALETTE.steady,
  ];
  for (const w of calmWords) {
    const clean = sanitizeForTyping(w);
    pushPrompt({
      id: `feeling-${clean}`,
      text: clean,
      label: w,
      group: "body",
      summary: `A settled emotional state you can sense in your body - softer shoulders, unhurried breath, and room to choose how you respond.`,
      cue: "Naming a steady state helps your nervous system recognize and anchor it.",
      tier: 1,
    });
  }

  return list;
}

const PROMPT_BANK = buildPromptBank();

function loadStats(): QuietKeysStats {
  if (typeof window === "undefined") {
    return { bestTempoWords: 0, bestWpm: 0, bestFlow: 0, totalWords: 0 };
  }
  try {
    const raw = window.localStorage.getItem(STATS_STORAGE_KEY);
    if (!raw) return { bestTempoWords: 0, bestWpm: 0, bestFlow: 0, totalWords: 0 };
    const parsed = JSON.parse(raw) as Partial<QuietKeysStats>;
    return {
      bestTempoWords: Number(parsed.bestTempoWords) || 0,
      bestWpm: Number(parsed.bestWpm) || 0,
      bestFlow: Number(parsed.bestFlow) || 0,
      totalWords: Number(parsed.totalWords) || 0,
    };
  } catch {
    return { bestTempoWords: 0, bestWpm: 0, bestFlow: 0, totalWords: 0 };
  }
}

function saveStats(next: QuietKeysStats) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

function pickNextPrompt(
  wordsCleared: number,
  mode: QuietKeysMode,
  recentIds: string[],
  preferredStartChar?: string
): TypingPrompt {
  const recentSet = new Set(recentIds);

  if (preferredStartChar) {
    const ch = preferredStartChar.toLowerCase();
    const startsWith = PROMPT_BANK.filter(
      (p) => p.text.startsWith(ch) && !recentSet.has(p.id)
    );
    if (startsWith.length > 0) {
      // Prefer shorter warm-up words when launching from a secret first keystroke
      const shortStarts = startsWith.filter((p) => p.tier <= 2);
      const pool = shortStarts.length > 0 ? shortStarts : startsWith;
      return pool[Math.floor(Math.random() * pool.length)];
    }
  }

  // Smoothly widen from Tier 1 -> Tier 2 -> Tier 3 as the player settles in
  const maxTier: 1 | 2 | 3 =
    mode === "tempo"
      ? wordsCleared < 2
        ? 1
        : wordsCleared < 7
          ? 2
          : 3
      : wordsCleared < 1
        ? 1
        : wordsCleared < 4
          ? 2
          : 3;

  const eligible = PROMPT_BANK.filter(
    (p) => p.tier <= maxTier && !recentSet.has(p.id)
  );
  const pool =
    eligible.length > 0
      ? eligible
      : PROMPT_BANK.filter((p) => !recentSet.has(p.id));
  const finalPool = pool.length > 0 ? pool : PROMPT_BANK;
  return finalPool[Math.floor(Math.random() * finalPool.length)];
}

/** Fair per-word time window (ms) in Tempo mode: scales with word length & current BPM */
function computeTempoWindowMs(wordLen: number, bpm: number): number {
  const beatMs = 60000 / bpm;
  // ~0.46 beats per character + 2.4 beats of breathing room
  const raw = Math.round((wordLen * 0.48 + 2.5) * beatMs);
  return Math.max(2600, Math.min(11500, raw));
}

export function QuietKeysGame({
  open,
  onClose,
  context = "lock",
  initialChar,
}: {
  open: boolean;
  onClose: () => void;
  context?: "lock" | "offline";
  /** Optional first letter typed on the Lockscreen to seamlessly launch into a matching word */
  initialChar?: string | null;
}) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [mounted, setMounted] = useState(false);

  // Mode & audio controls (soft, low-energy by default; metronome tick off by default)
  const [mode, setMode] = useState<QuietKeysMode>("calm");
  const [soundOn, setSoundOn] = useState(true);
  const [beatTickOn, setBeatTickOn] = useState(false);

  // Active typing state
  const [calmInputMode, setCalmInputMode] = useState<CalmInputMode>("type");
  const [prompt, setPrompt] = useState<TypingPrompt>(() =>
    pickNextPrompt(0, "calm", [])
  );
  const [typedCount, setTypedCount] = useState(0);
  const [mistakeShake, setMistakeShake] = useState(false);
  const [mistypedChar, setMistypedChar] = useState<{
    index: number;
    wrongKey: string;
  } | null>(null);
  const [stageThud, setStageThud] = useState(0);
  const [sessionWpm, setSessionWpm] = useState(0);
  const [lastCompleted, setLastCompleted] = useState<{
    label: string;
    cue: string;
    group: ConceptGroup;
  } | null>(null);
  const [cadenceWhisper, setCadenceWhisper] = useState<{
    id: number;
    text: string;
  } | null>(null);
  const [bursts, setBursts] = useState<CelebrationBurst[]>([]);

  // Session & progression state
  const [wordsCleared, setWordsCleared] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestSessionFlow, setBestSessionFlow] = useState(1);
  const [lives, setLives] = useState(MAX_LIVES);
  const [runEnded, setRunEnded] = useState(false);
  const [clearedPrompts, setClearedPrompts] = useState<TypingPrompt[]>([]);
  const [selectedConceptId, setSelectedConceptId] = useState<string | null>(null);
  const [stats, setStats] = useState<QuietKeysStats>(loadStats);
  const [tempoProgress, setTempoProgress] = useState(1); // 1 -> 0 ring remaining
  const [mobileFocused, setMobileFocused] = useState(false);
  const [viewportMetrics, setViewportMetrics] = useState<{
    height: number | null;
    offsetTop: number;
    keyboardOpen: boolean;
  }>({ height: null, offsetTop: 0, keyboardOpen: false });
  const [scenarioTelemetry, setScenarioTelemetry] = useState<ScenarioTelemetry>({
    scenariosCleared: 0,
    turnsSent: 0,
    wpm: 0,
    accuracy: 100,
  });

  // Refs for low-latency audio/timing without React re-render lag
  const baselineHeightRef = useRef<{ width: number; maxHeight: number }>({
    width: 0,
    maxHeight: 0,
  });
  const recentIdsRef = useRef<string[]>([]);
  const sessionStartRef = useRef<number | null>(null);
  const charsTypedRef = useRef<number>(0);
  const lastBeatAtRef = useRef<number>(0);
  const beatCountRef = useRef<number>(0);
  const wordStartAtRef = useRef<number>(0);
  const wordWindowMsRef = useRef<number>(6000);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const mobileInputRef = useRef<HTMLInputElement | null>(null);
  const particleRef = useRef<FireflyCanvasHandle | null>(null);
  const rippleIdRef = useRef(0);
  const whisperIdRef = useRef(0);
  const consumedInitialRef = useRef<string | null>(null);
  const celebratedWpmRef = useRef<Set<number>>(new Set());

  const bpm = useMemo(() => {
    if (mode === "calm") return CALM_BPM;
    return Math.min(TEMPO_MAX_BPM, Math.round(TEMPO_START_BPM + wordsCleared * 2.5));
  }, [mode, wordsCleared]);

  const flowLevel = useMemo(
    () => computeResonanceTier(streak, sessionWpm),
    [streak, sessionWpm]
  );

  // Subtle 3-pip progress toward the next capped flow tier (like a calm Guitar Hero meter)
  const tierProgressPips = useMemo(() => {
    if (flowLevel === 4) return 3;
    if (flowLevel === 3) return Math.min(3, Math.max(0, streak - 6));
    if (flowLevel === 2) return Math.min(3, Math.max(0, streak - 3));
    return Math.min(3, streak);
  }, [flowLevel, streak]);

  const triggerMistakeShake = useCallback(() => {
    setMistakeShake(true);
    setTimeout(() => setMistakeShake(false), 240);
  }, []);

  useEffect(() => {
    setMounted(true);
    setStats(loadStats());
  }, []);

  // Track visualViewport so Quiet Keys lifts cleanly above Android Gboard & iOS soft keyboards
  useEffect(() => {
    if (!open || typeof window === "undefined") return;

    const updateViewport = () => {
      const vv = window.visualViewport;
      const width = Math.round(vv?.width ?? window.innerWidth);
      const height = Math.round(vv?.height ?? window.innerHeight);
      const offsetTop = Math.max(0, Math.round(vv?.offsetTop ?? 0));

      // Reset baseline max height if orientation/width changed noticeably
      if (Math.abs(baselineHeightRef.current.width - width) > 40) {
        baselineHeightRef.current = {
          width,
          maxHeight: Math.max(window.innerHeight, height),
        };
      } else {
        baselineHeightRef.current.maxHeight = Math.max(
          baselineHeightRef.current.maxHeight,
          window.innerHeight,
          height
        );
      }

      const heightDelta = baselineHeightRef.current.maxHeight - height;
      const isNarrow = width < 768;
      const keyboardOpen =
        isNarrow && (heightDelta > 120 || height < 540);

      setViewportMetrics({ height, offsetTop, keyboardOpen });
    };

    updateViewport();
    const vv = window.visualViewport;
    vv?.addEventListener("resize", updateViewport);
    vv?.addEventListener("scroll", updateViewport);
    window.addEventListener("resize", updateViewport);

    return () => {
      vv?.removeEventListener("resize", updateViewport);
      vv?.removeEventListener("scroll", updateViewport);
      window.removeEventListener("resize", updateViewport);
    };
  }, [open]);

  // Keep the ambient firefly & silk-wisp particle energy smoothly synced with Flow + WPM
  // (softens gently to serene Tier 1 during the post-session reflection)
  useEffect(() => {
    if (!open || mode === "scenarios") return;
    if (runEnded) {
      particleRef.current?.setEnergy(1, 0);
      return;
    }
    particleRef.current?.setEnergy(flowLevel, sessionWpm);
  }, [open, mode, runEnded, flowLevel, sessionWpm]);

  const spawnCelebrationBurst = useCallback(
    (tier: 1 | 2 | 3 | 4, group: ConceptGroup) => {
      if (prefersReducedMotion) return;
      const id = ++rippleIdRef.current;
      const tierStyle = FLOW_TIERS[tier];
      const groupStyle = GROUP_ACCENTS[group];
      const burst: CelebrationBurst = {
        id,
        ringClass: tier >= 3 ? tierStyle.ringClass : groupStyle.ring,
        tier,
      };
      setBursts((prev) => [...prev.slice(-2), burst]);
      setTimeout(() => {
        setBursts((prev) => prev.filter((b) => b.id !== id));
      }, 1450);
    },
    [prefersReducedMotion]
  );

  const showWhisper = useCallback((text: string) => {
    const id = ++whisperIdRef.current;
    setCadenceWhisper({ id, text });
    setTimeout(() => {
      setCadenceWhisper((curr) => (curr?.id === id ? null : curr));
    }, 1300);
  }, []);

  const resetSession = useCallback(
    (nextMode: QuietKeysMode, launchChar?: string | null) => {
      recentIdsRef.current = [];
      sessionStartRef.current = null;
      charsTypedRef.current = 0;
      celebratedWpmRef.current = new Set();
      const first = pickNextPrompt(0, nextMode, [], launchChar || undefined);
      recentIdsRef.current = [first.id];
      setPrompt(first);
      setMode(nextMode);
      if (nextMode !== "calm") {
        setCalmInputMode("type");
      }
      setWordsCleared(0);
      setSessionWpm(0);
      setStreak(0);
      setBestSessionFlow(1);
      setLives(MAX_LIVES);
      setRunEnded(false);
      setClearedPrompts([]);
      setSelectedConceptId(null);
      setLastCompleted(null);
      setCadenceWhisper(null);
      setMistypedChar(null);
      setBursts([]);
      setTempoProgress(1);

      const now = performance.now();
      wordStartAtRef.current = now;
      wordWindowMsRef.current = computeTempoWindowMs(first.text.length, TEMPO_START_BPM);

      if (launchChar && first.text.startsWith(launchChar.toLowerCase())) {
        sessionStartRef.current = Date.now();
        charsTypedRef.current = 1;
        setTypedCount(1);
        if (soundOn) {
          sfx.keyThock({ streakIndex: 0, onBeat: false, intensity: 1 });
        }
      } else {
        setTypedCount(0);
      }
    },
    [soundOn]
  );

  // Initialize cleanly whenever opened & pre-warm Web Audio buffers immediately
  useEffect(() => {
    if (!open) {
      consumedInitialRef.current = null;
      return;
    }
    if (soundOn) sfx.warmUp();
    const key = initialChar || "__none__";
    if (consumedInitialRef.current === key) return;
    consumedInitialRef.current = key;
    resetSession("calm", initialChar);
  }, [open, initialChar, resetSession, soundOn]);

  // Quiet background cadence clock (no jarring visual flash; optional soft audio pulse only if opted in)
  useEffect(() => {
    if (!open || runEnded || mode === "scenarios") return;
    const beatMs = 60000 / bpm;
    lastBeatAtRef.current = performance.now();
    beatCountRef.current = 0;

    const id = window.setInterval(() => {
      lastBeatAtRef.current = performance.now();
      beatCountRef.current += 1;

      if (mode === "tempo" && soundOn && beatTickOn) {
        sfx.cadenceBeat(beatCountRef.current % 4 === 1);
      }
    }, beatMs);

    return () => window.clearInterval(id);
  }, [open, runEnded, bpm, mode, soundOn, beatTickOn]);

  // Smooth 60fps ring countdown timer in Tempo mode
  const handleWordTimeout = useCallback(() => {
    if (soundOn) sfx.keyMiss();
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      try {
        navigator.vibrate([18, 35, 18]);
      } catch {
        // ignore
      }
    }
    triggerMistakeShake();
    setStreak(0);

    setLives((prevLives) => {
      const nextLives = prevLives - 1;
      if (nextLives <= 0) {
        setRunEnded(true);
        if (soundOn) sfx.tempoResolve();
        // Persist personal bests quietly
        const currentStats = loadStats();
        const elapsedMin = sessionStartRef.current
          ? Math.max(0.08, (Date.now() - sessionStartRef.current) / 60000)
          : 1;
        const finalWpm =
          charsTypedRef.current >= 5
            ? Math.round(charsTypedRef.current / 5 / elapsedMin)
            : 0;
        setSessionWpm(finalWpm);
        const updated: QuietKeysStats = {
          bestTempoWords: Math.max(currentStats.bestTempoWords, wordsCleared),
          bestWpm: Math.max(currentStats.bestWpm, finalWpm),
          bestFlow: Math.max(currentStats.bestFlow, bestSessionFlow),
          totalWords: currentStats.totalWords,
        };
        saveStats(updated);
        setStats(updated);
        return 0;
      }

      // Advance smoothly to next word with a gentle reset
      const next = pickNextPrompt(wordsCleared, "tempo", recentIdsRef.current);
      recentIdsRef.current = [...recentIdsRef.current.slice(-10), next.id];
      setPrompt(next);
      setTypedCount(0);
      setMistypedChar(null);
      wordStartAtRef.current = performance.now();
      wordWindowMsRef.current = computeTempoWindowMs(next.text.length, bpm);
      setTempoProgress(1);
      showWhisper("take a breath");
      return nextLives;
    });
  }, [bestSessionFlow, bpm, showWhisper, soundOn, triggerMistakeShake, wordsCleared]);

  useEffect(() => {
    if (!open || mode !== "tempo" || runEnded) {
      setTempoProgress(1);
      return;
    }
    // Wait until player types the first character of a Tempo run before ticking down
    if (wordsCleared === 0 && typedCount === 0) {
      wordStartAtRef.current = performance.now();
      setTempoProgress(1);
      return;
    }

    let rafId = 0;
    const tick = (now: number) => {
      const elapsed = now - wordStartAtRef.current;
      const remaining = Math.max(0, 1 - elapsed / wordWindowMsRef.current);
      setTempoProgress(remaining);
      if (remaining <= 0) {
        handleWordTimeout();
        return;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [open, mode, runEnded, prompt.id, wordsCleared, typedCount, handleWordTimeout]);

  // Shared word-completion flow for both typing and optional Calm handwriting Trace mode
  const completeCurrentWord = useCallback(
    (viaTrace = false) => {
      const nextWords = wordsCleared + 1;
      const nextStreak = streak + 1;
      const elapsedMin = sessionStartRef.current
        ? Math.max(0.08, (Date.now() - sessionStartRef.current) / 60000)
        : 1;
      const wpmNow =
        !viaTrace && charsTypedRef.current >= 5
          ? Math.round(charsTypedRef.current / 5 / elapsedMin)
          : sessionWpm;
      const prevFlow = computeResonanceTier(streak, sessionWpm);
      const nextFlow = computeResonanceTier(nextStreak, wpmNow);

      setWordsCleared(nextWords);
      setStreak(nextStreak);
      if (!viaTrace) {
        setSessionWpm(wpmNow);
      }
      setBestSessionFlow((prev) => Math.max(prev, nextFlow));
      setClearedPrompts((prev) => {
        const withoutDup = prev.filter((item) => item.id !== prompt.id);
        return [prompt, ...withoutDup];
      });
      setSelectedConceptId((curr) => curr ?? prompt.id);
      setLastCompleted({
        label: prompt.label,
        cue: prompt.cue,
        group: prompt.group,
      });
      setStageThud((n) => n + 1);

      // Celebratory water-ripple + firefly & silk-wisp particle bloom (scales gracefully up to Tier 4 cap)
      spawnCelebrationBurst(nextFlow, prompt.group);
      particleRef.current?.burstWord(nextFlow);

      if (soundOn) {
        sfx.wordBloom(nextFlow);
        if (nextFlow > prevFlow && nextFlow >= 2) {
          sfx.tierLift(nextFlow as 2 | 3 | 4);
          particleRef.current?.tierWave(nextFlow as 2 | 3 | 4);
        } else if (nextFlow >= 4 && nextWords % 2 === 0) {
          sfx.wispSpark();
        }
      }

      if (!viaTrace && mode === "tempo") {
        // Encouraging tier-up or WPM milestone whispers in Tempo mode only
        const wpmMilestones: [number, string][] = [
          [90, "effortless · 90 wpm"],
          [75, "gliding · 75 wpm"],
          [60, "smooth · 60 wpm"],
          [45, "finding rhythm · 45 wpm"],
        ];
        const hitMilestone =
          nextWords >= 2
            ? wpmMilestones.find(
                ([m]) => wpmNow >= m && !celebratedWpmRef.current.has(m)
              )
            : undefined;

        if (nextFlow > prevFlow && FLOW_TIERS[nextFlow].whisper) {
          showWhisper(FLOW_TIERS[nextFlow].whisper);
        } else if (hitMilestone) {
          celebratedWpmRef.current.add(hitMilestone[0]);
          showWhisper(hitMilestone[1]);
          if (soundOn) sfx.wispSpark();
        } else if (nextStreak >= 12 && nextStreak % 5 === 0) {
          showWhisper(`${nextStreak} in flow`);
        }
      } else if (nextFlow > prevFlow && FLOW_TIERS[nextFlow].whisper) {
        showWhisper(FLOW_TIERS[nextFlow].whisper);
      }

      // Persist lifetime total & WPM quietly
      const currentStats = loadStats();
      const updated: QuietKeysStats = {
        bestTempoWords:
          mode === "tempo"
            ? Math.max(currentStats.bestTempoWords, nextWords)
            : currentStats.bestTempoWords,
        bestWpm: Math.max(currentStats.bestWpm, wpmNow),
        bestFlow: Math.max(currentStats.bestFlow, nextFlow),
        totalWords: currentStats.totalWords + 1,
      };
      saveStats(updated);
      setStats(updated);

      // Pick next concept smoothly
      const nextBpm =
        mode === "tempo"
          ? Math.min(TEMPO_MAX_BPM, Math.round(TEMPO_START_BPM + nextWords * 2.5))
          : CALM_BPM;
      const nextPrompt = pickNextPrompt(nextWords, mode, recentIdsRef.current);
      recentIdsRef.current = [...recentIdsRef.current.slice(-10), nextPrompt.id];
      setPrompt(nextPrompt);
      setTypedCount(0);
      setMistypedChar(null);
      wordStartAtRef.current = performance.now();
      wordWindowMsRef.current = computeTempoWindowMs(nextPrompt.text.length, nextBpm);
      setTempoProgress(1);
    },
    [
      mode,
      prompt,
      sessionWpm,
      showWhisper,
      soundOn,
      spawnCelebrationBurst,
      streak,
      wordsCleared,
    ]
  );

  const skipToNextPrompt = useCallback(() => {
    const nextPrompt = pickNextPrompt(wordsCleared, mode, recentIdsRef.current);
    recentIdsRef.current = [...recentIdsRef.current.slice(-10), nextPrompt.id];
    setPrompt(nextPrompt);
    setTypedCount(0);
    setMistypedChar(null);
    wordStartAtRef.current = performance.now();
  }, [mode, wordsCleared]);

  const handleTracePulse = useCallback(() => {
    particleRef.current?.pulseKeystroke(flowLevel);
  }, [flowLevel]);

  const handleTraceComplete = useCallback(() => {
    completeCurrentWord(true);
  }, [completeCurrentWord]);

  // Core character input processor (shared by desktop keydown & mobile hidden input)
  const processChar = useCallback(
    (rawChar: string) => {
      if (!open || runEnded) return;
      const char = rawChar.toLowerCase();
      if (!/^[a-z -]$/.test(char)) return;

      const expected = prompt.text[typedCount];
      if (!expected) return;

      // Forgiving matching: space matches hyphen (and vice-versa) so phrases flow naturally
      const matches =
        char === expected ||
        (expected === "-" && char === " ") ||
        (expected === " " && char === "-");

      if (!sessionStartRef.current) {
        sessionStartRef.current = Date.now();
        wordStartAtRef.current = performance.now();
      }

      if (!matches) {
        if (soundOn) sfx.keyMiss();
        triggerMistakeShake();
        setMistypedChar({ index: typedCount, wrongKey: char });
        // Gentle, forgiving step-down in Calm mode; clean reset in Tempo mode
        setStreak((prev) => (mode === "calm" ? Math.max(0, prev - 2) : 0));
        if (typeof navigator !== "undefined" && "vibrate" in navigator) {
          try {
            navigator.vibrate(14);
          } catch {
            // ignore
          }
        }
        return;
      }

      // Check cadence alignment against current BPM pulse
      const beatMs = 60000 / bpm;
      const sinceBeat = (performance.now() - lastBeatAtRef.current) % beatMs;
      const distToBeat = Math.min(sinceBeat, beatMs - sinceBeat);
      const onBeat = distToBeat <= Math.min(145, beatMs * 0.24);

      charsTypedRef.current += 1;
      const nextIndex = typedCount + 1;

      // Schedule keystroke audio FIRST before React state updates or canvas ticks
      if (soundOn) {
        sfx.keyThock({
          spacebar: expected === " " || expected === "-",
          streakIndex: nextIndex - 1,
          onBeat,
          intensity: mode === "tempo" ? 1.0 : 0.92,
          flowLevel,
        });
      }

      if (mistypedChar) {
        setMistypedChar(null);
      }

      particleRef.current?.pulseKeystroke(flowLevel);

      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        try {
          navigator.vibrate(6);
        } catch {
          // ignore
        }
      }

      // Completed entire word/concept!
      if (nextIndex >= prompt.text.length) {
        completeCurrentWord(false);
        return;
      }

      setTypedCount(nextIndex);
    },
    [
      bpm,
      completeCurrentWord,
      flowLevel,
      mistypedChar,
      mode,
      open,
      prompt,
      runEnded,
      soundOn,
      triggerMistakeShake,
      typedCount,
    ]
  );

  // Global desktop keyboard listener (keydown thock + keyup nylon top-out + modal Tab focus trap!)
  useEffect(() => {
    if (!open || mode === "scenarios") return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Tab" && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length > 0) {
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        sfx.tick(440);
        onClose();
        return;
      }

      // On touch/mobile IME, let the hidden input's onChange handle character composition;
      // on desktop keyboards, always process directly on keydown for zero extra frame lag.
      const isCoarsePointer =
        typeof window !== "undefined" &&
        window.matchMedia?.("(pointer: coarse)").matches;
      if (document.activeElement === mobileInputRef.current && isCoarsePointer) {
        if (e.key === " ") {
          e.preventDefault();
          processChar(" ");
        }
        return;
      }

      if (runEnded) {
        if (e.key === "Enter") {
          e.preventDefault();
          if (mode === "calm") {
            setRunEnded(false);
          } else {
            resetSession(mode);
          }
          return;
        }
        if (
          clearedPrompts.length > 1 &&
          (e.key === "ArrowDown" ||
            e.key === "ArrowRight" ||
            e.key === "ArrowUp" ||
            e.key === "ArrowLeft")
        ) {
          e.preventDefault();
          const curIdx = Math.max(
            0,
            clearedPrompts.findIndex((p) => p.id === selectedConceptId)
          );
          const delta = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : -1;
          const nextIdx =
            (curIdx + delta + clearedPrompts.length) % clearedPrompts.length;
          setSelectedConceptId(clearedPrompts[nextIdx].id);
          if (soundOn) sfx.tick(500);
          return;
        }
        return;
      }

      if (e.key.length === 1 && /^[a-zA-Z -]$/.test(e.key)) {
        e.preventDefault();
        e.stopPropagation();
        if (mode === "calm" && calmInputMode === "trace") {
          setCalmInputMode("type");
        }
        processChar(e.key);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (!soundOn || runEnded) return;
      if (e.key.length === 1 && /^[a-zA-Z -]$/.test(e.key)) {
        sfx.keyUp();
      }
    };

    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
    };
  }, [
    calmInputMode,
    clearedPrompts,
    mode,
    onClose,
    open,
    processChar,
    resetSession,
    runEnded,
    selectedConceptId,
    soundOn,
  ]);

  if (!mounted) return null;

  const isTraceActive = mode === "calm" && calmInputMode === "trace" && !runEnded;

  const accent = GROUP_ACCENTS[prompt.group];
  const groupMeta = CONCEPT_GROUPS.find((g) => g.id === prompt.group);

  const tierMeta = FLOW_TIERS[flowLevel];

  // Ambient aura intensifies warmly with Resonance Tier (capped gracefully at Tier 4)
  const ambientGlow = flowLevel >= 2 ? tierMeta.glowColor : accent.glow;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          ref={dialogRef}
          key="quiet-keys-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={TRANSITION_BACKDROP}
          style={
            viewportMetrics.height
              ? {
                  height: `${viewportMetrics.height}px`,
                  top: `${viewportMetrics.offsetTop}px`,
                  bottom: "auto",
                }
              : undefined
          }
          onClick={() => {
            if (soundOn) sfx.warmUp();
            if (
              mode !== "scenarios" &&
              !isTraceActive &&
              window.matchMedia?.("(pointer: coarse)").matches
            ) {
              mobileInputRef.current?.focus({ preventScroll: true });
            }
          }}
          className="fixed inset-x-0 top-0 h-[100dvh] z-[140] flex flex-col justify-between bg-[var(--bg-obsidian)]/96 backdrop-blur-2xl overflow-hidden select-none"
          role="dialog"
          aria-modal="true"
          aria-label="Quiet Keys rhythm typing easter egg"
        >
          {/* Hidden input for smooth mobile / touch keyboard support (kept inside visible bounds to prevent iOS jump-scroll) */}
          <input
            ref={mobileInputRef}
            tabIndex={-1}
            type="text"
            inputMode="text"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-label="Type the displayed word"
            value=""
            onFocus={() => setMobileFocused(true)}
            onBlur={() => setMobileFocused(false)}
            onChange={(e) => {
              const val = e.target.value;
              if (!val) return;
              for (const ch of val) {
                processChar(ch);
              }
            }}
            className="pointer-events-none absolute bottom-4 left-1/2 opacity-0 h-px w-px"
          />

          {/* Soft Edge-Weighted Atmospheric Wash (keeps center dark & quiet, glows gently near the outer edges) */}
          <motion.div
            aria-hidden
            animate={
              prefersReducedMotion
                ? { opacity: 0.45 }
                : {
                    opacity: [
                      0.35 + flowLevel * 0.05,
                      0.48 + flowLevel * 0.05,
                      0.35 + flowLevel * 0.05,
                    ],
                  }
            }
            transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
            style={{
              background: `radial-gradient(ellipse 38% 60% at 6% 52%, ${ambientGlow} 0%, transparent 72%), radial-gradient(ellipse 38% 60% at 94% 52%, ${ambientGlow} 0%, transparent 72%), radial-gradient(ellipse 55% 28% at 50% 98%, ${tierMeta.edgeGlow} 0%, transparent 70%)`,
            }}
            className="pointer-events-none absolute inset-0 transition-[background] duration-1000"
          />

          {/* Calm Perimeter Vignette Glow (softly warms along the edges as Flow climbs toward Tier 4) */}
          <motion.div
            aria-hidden
            animate={{ opacity: flowLevel >= 2 ? (flowLevel >= 4 ? 1 : flowLevel === 3 ? 0.65 : 0.35) : 0 }}
            transition={{ duration: 1.3, ease: EASE_PEACE }}
            style={{
              boxShadow: `inset 0 0 130px ${tierMeta.edgeGlow}, inset 0 0 42px ${tierMeta.edgeGlow}`,
            }}
            className="pointer-events-none absolute inset-0"
          />

          {/* Featherlight 60fps Firefly, Wisp & Soft-Glow Canvas (stays gently floating behind post-session reading) */}
          <FireflySanctuaryCanvas
            ref={particleRef}
            active={open}
            reducedMotion={prefersReducedMotion}
          />

          {/* ==================== TOP MINIMAL BAR ==================== */}
          <header
            onClick={(e) => e.stopPropagation()}
            className={`relative z-10 flex items-center justify-between gap-2 px-4 sm:px-8 pt-[max(0.75rem,env(safe-area-inset-top))] ${
              viewportMetrics.keyboardOpen ? "pb-1" : "pb-3"
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-white/[0.03] text-zinc-300 shrink-0">
                <Keyboard className="h-3.5 w-3.5" />
              </span>
              <div className="hidden sm:block min-w-0">
                <div className="text-xs font-medium text-zinc-200 leading-none">
                  Quiet Keys
                </div>
                <div className="text-[10.5px] text-zinc-500 mt-0.5">
                  {context === "lock"
                    ? "Private lock screen sanctuary"
                    : "While waiting to reconnect"}
                </div>
              </div>
            </div>

            {/* Calm <-> Tempo <-> Scenarios Mode Toggle */}
            <div
              role="tablist"
              aria-label="Cadence mode"
              className="inline-flex items-center gap-0.5 sm:gap-1 rounded-full border border-[var(--border-subtle)] bg-white/[0.03] p-1 text-[11.5px] sm:text-xs"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === "calm"}
                onClick={() => {
                  if (mode !== "calm") {
                    sfx.tick(500);
                    resetSession("calm");
                  }
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 sm:px-3 py-1 font-medium transition cursor-pointer ${
                  mode === "calm"
                    ? "bg-zinc-100 text-zinc-950"
                    : "text-zinc-400 hover:text-zinc-100"
                }`}
              >
                <Wind className="hidden sm:inline h-3 w-3" />
                Calm
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "tempo"}
                onClick={() => {
                  if (mode !== "tempo") {
                    sfx.tick(580);
                    resetSession("tempo");
                  }
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 sm:px-3 py-1 font-medium transition cursor-pointer ${
                  mode === "tempo"
                    ? "bg-zinc-100 text-zinc-950"
                    : "text-zinc-400 hover:text-zinc-100"
                }`}
              >
                <Flame className="hidden sm:inline h-3 w-3" />
                Tempo
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "scenarios"}
                onClick={() => {
                  if (mode !== "scenarios") {
                    sfx.tick(540);
                    setMode("scenarios");
                    setCalmInputMode("type");
                    setRunEnded(false);
                  }
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 sm:px-3 py-1 font-medium transition cursor-pointer ${
                  mode === "scenarios"
                    ? "bg-zinc-100 text-zinc-950"
                    : "text-zinc-400 hover:text-zinc-100"
                }`}
              >
                <MessageCircle className="hidden sm:inline h-3 w-3" />
                Scenarios
              </button>
            </div>

            {/* Quiet Audio + Close Controls */}
            <div className="flex items-center gap-1.5 shrink-0">
              {mode === "tempo" && (
                <button
                  type="button"
                  onClick={() => {
                    setBeatTickOn((v) => !v);
                    sfx.tick(520);
                  }}
                  title={beatTickOn ? "Mute beat pulse" : "Enable beat pulse"}
                  className={`hidden sm:inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-mono transition cursor-pointer ${
                    beatTickOn
                      ? "border-[var(--border-strong)] bg-white/[0.04] text-zinc-300"
                      : "border-[var(--border-subtle)] text-zinc-500"
                  }`}
                >
                  {bpm} bpm
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setSoundOn((v) => !v);
                }}
                aria-label={soundOn ? "Mute key sounds" : "Unmute key sounds"}
                title={soundOn ? "Mute key sounds" : "Unmute key sounds"}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-white/[0.03] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.07] transition cursor-pointer"
              >
                {soundOn ? (
                  <Volume2 className="h-3.5 w-3.5" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  sfx.tick(440);
                  onClose();
                }}
                aria-label="Return"
                className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white/[0.03] hover:bg-white/[0.08] px-3 py-1.5 text-xs text-zinc-300 hover:text-zinc-50 transition cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">
                  {context === "lock" ? "Lock screen" : "Close"}
                </span>
              </button>
            </div>
          </header>

          {/* ==================== CENTER ATMOSPHERIC TYPING STAGE ==================== */}
          <div
            className={`relative z-10 flex-1 min-h-0 flex flex-col items-center ${
              mode === "scenarios"
                ? "justify-center px-3 sm:px-6 overflow-hidden py-1 sm:py-2"
                : "justify-center px-4 sm:px-6 text-center overflow-y-auto py-3"
            }`}
          >
            {mode === "scenarios" ? (
              <QuietKeysScenariosStage
                active={open && mode === "scenarios"}
                soundOn={soundOn}
                reducedMotion={prefersReducedMotion}
                keyboardOpen={viewportMetrics.keyboardOpen}
                particleRef={particleRef}
                onClose={onClose}
                onTelemetryChange={setScenarioTelemetry}
              />
            ) : runEnded ? (
              /* Calm Post-Session Master/Detail Reflection & Concept Explorer */
              (() => {
                const activeConceptIndex = Math.max(
                  0,
                  clearedPrompts.findIndex((p) => p.id === selectedConceptId)
                );
                const selectedConcept =
                  clearedPrompts[activeConceptIndex] ?? clearedPrompts[0] ?? null;
                const selectedAccent = selectedConcept
                  ? GROUP_ACCENTS[selectedConcept.group]
                  : GROUP_ACCENTS.body;
                const selectedGroupMeta = selectedConcept
                  ? CONCEPT_GROUPS.find((g) => g.id === selectedConcept.group)
                  : null;

                return (
                  <motion.div
                    key="session-summary"
                    initial={{ opacity: 0, y: 10, scale: 0.985 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: 0.36, ease: EASE_PEACE }}
                    onClick={(e) => e.stopPropagation()}
                    className={`w-full ${
                      clearedPrompts.length > 0 ? "max-w-2xl" : "max-w-md"
                    } rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-card-solid)]/92 backdrop-blur-xl p-5 sm:p-6 space-y-5 shadow-2xl text-left my-auto`}
                  >
                    {/* Header: Serene Headline + Quiet Inline Stats */}
                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5 border-b border-[var(--border-subtle)] pb-4">
                      <div className="space-y-1">
                        <div className="inline-flex items-center gap-1.5 text-[10.5px] uppercase tracking-[0.16em] text-zinc-500">
                          <Sparkles className="h-3 w-3 text-emerald-300" />
                          {mode === "tempo"
                            ? "Tempo Session Complete"
                            : "Quiet Keys Reflection"}
                        </div>
                        <h2 className="font-serif-soft text-2xl sm:text-[1.75rem] text-zinc-50 leading-tight">
                          {wordsCleared}{" "}
                          {wordsCleared === 1 ? "concept" : "concepts"} grounded
                        </h2>
                      </div>

                      {mode === "tempo" && (
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-zinc-400">
                          <span className="rounded-full border border-[var(--border-subtle)] bg-white/[0.025] px-2.5 py-1">
                            {bpm} bpm
                          </span>
                          <span className="rounded-full border border-[var(--border-subtle)] bg-white/[0.025] px-2.5 py-1 text-emerald-300">
                            flow x{bestSessionFlow}
                          </span>
                          {sessionWpm > 0 && (
                            <span className="rounded-full border border-[var(--border-subtle)] bg-white/[0.025] px-2.5 py-1">
                              {sessionWpm} wpm
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Master / Detail Concept Explorer */}
                    {clearedPrompts.length > 0 && selectedConcept ? (
                      <div className="space-y-3 sm:space-y-0 sm:grid sm:grid-cols-12 sm:gap-4">
                        {/* Mobile Horizontal Pill Master Strip */}
                        <div className="sm:hidden space-y-1.5">
                          <div className="text-[10.5px] uppercase tracking-[0.14em] text-zinc-500">
                            Tap any concept to read ({clearedPrompts.length})
                          </div>
                          <div className="flex flex-nowrap overflow-x-auto no-scrollbar gap-1.5 pb-1">
                            {clearedPrompts.map((item) => {
                              const isSel = item.id === selectedConcept.id;
                              const itemAccent = GROUP_ACCENTS[item.group];
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => {
                                    setSelectedConceptId(item.id);
                                    if (soundOn) sfx.tick(520);
                                  }}
                                  className={`shrink-0 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition cursor-pointer ${
                                    isSel
                                      ? "border-[var(--border-strong)] bg-white/[0.09] text-zinc-50 font-medium"
                                      : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-200"
                                  }`}
                                >
                                  <span
                                    className={`h-1.5 w-1.5 rounded-full ${itemAccent.dot}`}
                                  />
                                  <span>{item.label}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Desktop Left Master List */}
                        <div className="hidden sm:flex sm:col-span-5 flex-col space-y-2">
                          <div className="flex items-center justify-between text-[10.5px] uppercase tracking-[0.14em] text-zinc-500 px-1">
                            <span>Concepts explored</span>
                            <span className="font-mono">{clearedPrompts.length}</span>
                          </div>
                          <div className="max-h-[236px] overflow-y-auto pr-1 space-y-1">
                            {clearedPrompts.map((item) => {
                              const isSel = item.id === selectedConcept.id;
                              const itemAccent = GROUP_ACCENTS[item.group];
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => {
                                    setSelectedConceptId(item.id);
                                    if (soundOn) sfx.tick(520);
                                  }}
                                  className={`w-full flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition cursor-pointer ${
                                    isSel
                                      ? "border-[var(--border-strong)] bg-white/[0.07] text-zinc-50 font-medium"
                                      : "border-transparent bg-white/[0.015] text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
                                  }`}
                                >
                                  <span className="inline-flex items-center gap-2 min-w-0">
                                    <span
                                      className={`h-1.5 w-1.5 rounded-full shrink-0 ${itemAccent.dot}`}
                                    />
                                    <span className="truncate">{item.label}</span>
                                  </span>
                                  {isSel && (
                                    <ChevronRight className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Right (or Below on Mobile) Detail Reading Pane */}
                        <div className="sm:col-span-7 flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-white/[0.025] p-4 sm:p-5 min-h-[210px] sm:min-h-[256px]">
                          <AnimatePresence mode="wait">
                            <motion.div
                              key={selectedConcept.id}
                              initial={{ opacity: 0, y: 5 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: -4 }}
                              transition={{ duration: 0.22, ease: EASE_PEACE }}
                              className="space-y-3"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10.5px] ${selectedAccent.badge}`}
                                >
                                  <span
                                    className={`h-1.5 w-1.5 rounded-full ${selectedAccent.dot}`}
                                  />
                                  {selectedGroupMeta?.label || "Emotional Maturity"}
                                </span>
                                {clearedPrompts.length > 1 && (
                                  <span className="font-mono text-[10.5px] text-zinc-500 tabular-nums">
                                    {activeConceptIndex + 1} / {clearedPrompts.length}
                                  </span>
                                )}
                              </div>

                              <h3 className="font-serif-soft text-xl sm:text-2xl text-zinc-50 leading-snug">
                                {selectedConcept.label}
                              </h3>

                              <p className="text-xs sm:text-[13px] text-zinc-200 leading-relaxed">
                                {selectedConcept.summary}
                              </p>

                              <div className="border-l-2 border-[var(--theme-accent)]/45 pl-3 py-0.5">
                                <p className="text-xs text-zinc-400 leading-relaxed">
                                  {selectedConcept.cue}
                                </p>
                              </div>
                            </motion.div>
                          </AnimatePresence>

                          {clearedPrompts.length > 1 && (
                            <div className="flex items-center justify-between gap-2 pt-4 mt-3 border-t border-[var(--border-subtle)]/70">
                              <span className="text-[11px] text-zinc-500">
                                Use arrows or click to explore
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const prevIdx =
                                      (activeConceptIndex - 1 + clearedPrompts.length) %
                                      clearedPrompts.length;
                                    setSelectedConceptId(clearedPrompts[prevIdx].id);
                                    if (soundOn) sfx.tick(480);
                                  }}
                                  aria-label="Previous concept"
                                  className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border-subtle)] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
                                >
                                  <ChevronLeft className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextIdx =
                                      (activeConceptIndex + 1) % clearedPrompts.length;
                                    setSelectedConceptId(clearedPrompts[nextIdx].id);
                                    if (soundOn) sfx.tick(520);
                                  }}
                                  aria-label="Next concept"
                                  className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border-subtle)] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
                                >
                                  <ChevronRight className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-zinc-400 text-center py-2">
                        Take a slow breath and jump right back in whenever you&apos;re ready.
                      </p>
                    )}

                    {/* Calm Closing Footer */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
                      <span className="text-[11px] text-zinc-500 text-center sm:text-left">
                        Take one slow exhale before heading back.
                      </span>

                      <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2">
                        {mode === "tempo" ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                sfx.tick(500);
                                resetSession("calm");
                              }}
                              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] px-4 py-2 text-xs text-zinc-200 hover:bg-white/[0.05] transition cursor-pointer"
                            >
                              <Wind className="h-3.5 w-3.5" />
                              Calm mode
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                sfx.tick(560);
                                resetSession("tempo");
                              }}
                              className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2 text-xs font-medium transition cursor-pointer"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              Play Tempo again
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              sfx.tick(520);
                              setRunEnded(false);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2 text-xs font-medium transition cursor-pointer"
                          >
                            {calmInputMode === "trace" ? (
                              <PenTool className="h-3.5 w-3.5" />
                            ) : (
                              <Wind className="h-3.5 w-3.5" />
                            )}
                            {calmInputMode === "trace"
                              ? "Continue tracing"
                              : "Continue typing"}
                          </button>
                        )}
                      </div>
                    </div>
                  </motion.div>
                );
              })()
            ) : (
              /* Active Rhythm-Typing Stage */
              <div className="relative flex flex-col items-center justify-center w-full max-w-2xl">
                {/* Concentric Completion Ripples & Cadence Ring */}
                <div className="relative flex items-center justify-center w-full min-h-[250px] sm:min-h-[280px]">
                  {/* Wide, Whisper-Soft Perimeter Halos & Outward Celebratory Ripples (keeps center crystal clear) */}
                  <div
                    aria-hidden
                    className="pointer-events-none absolute flex items-center justify-center"
                  >
                    {/* Wide subtle inner framing halo */}
                    <motion.div
                      animate={
                        prefersReducedMotion
                          ? { opacity: 0.07 }
                          : {
                              scale: [0.995, 1.008, 0.995],
                              opacity: [
                                0.045 + flowLevel * 0.012,
                                0.075 + flowLevel * 0.015,
                                0.045 + flowLevel * 0.012,
                              ],
                            }
                      }
                      transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
                      className={`h-[360px] w-[360px] sm:h-[470px] sm:w-[470px] rounded-full border transition-colors duration-700 ${
                        flowLevel >= 3 ? tierMeta.ringClass : accent.ring
                      }`}
                    />

                    {/* Tier 2+ Outer Quiet Orbital Ring (far toward the outer edges) */}
                    <motion.div
                      animate={{
                        opacity: flowLevel >= 2 ? (flowLevel >= 4 ? 0.15 : 0.09) : 0,
                        scale: flowLevel >= 2 ? 1 : 0.95,
                        rotate: flowLevel >= 3 && !prefersReducedMotion ? 360 : 0,
                      }}
                      transition={{
                        opacity: { duration: 1.0, ease: EASE_PEACE },
                        scale: { duration: 1.0, ease: EASE_PEACE },
                        rotate: { duration: 60, repeat: Infinity, ease: "linear" },
                      }}
                      className={`absolute h-[430px] w-[430px] sm:h-[570px] sm:w-[570px] rounded-full border border-dashed ${tierMeta.ringClass}`}
                    />

                    {/* Tier 4 Capped Luminous Outer Arc (ultra-slow peripheral drift) */}
                    <motion.div
                      animate={{
                        opacity: flowLevel >= 4 ? 0.12 : 0,
                        scale: flowLevel >= 4 ? 1 : 0.96,
                        rotate: flowLevel >= 4 && !prefersReducedMotion ? -360 : 0,
                      }}
                      transition={{
                        opacity: { duration: 1.2, ease: EASE_PEACE },
                        scale: { duration: 1.2, ease: EASE_PEACE },
                        rotate: { duration: 76, repeat: Infinity, ease: "linear" },
                      }}
                      className="absolute h-[500px] w-[500px] sm:h-[660px] sm:w-[660px] rounded-full border border-amber-200/30"
                    />

                    {/* Celebratory Outward Perimeter Water Ripples (start wide outside text, drift softly to edges) */}
                    {bursts.map((burst) => (
                      <React.Fragment key={burst.id}>
                        <motion.span
                          initial={{ scale: 0.92, opacity: 0.34 }}
                          animate={{ scale: 1.65 + burst.tier * 0.14, opacity: 0 }}
                          transition={{ duration: 1.25, ease: EASE_PEACE }}
                          className={`pointer-events-none absolute h-72 w-72 sm:h-96 sm:w-96 rounded-full border ${burst.ringClass}`}
                        />

                        <motion.span
                          initial={{ scale: 0.98, opacity: 0.18 }}
                          animate={{ scale: 1.95 + burst.tier * 0.16, opacity: 0 }}
                          transition={{
                            duration: 1.45,
                            delay: 0.14,
                            ease: EASE_PEACE,
                          }}
                          className={`pointer-events-none absolute h-72 w-72 sm:h-96 sm:w-96 rounded-full border ${burst.ringClass}`}
                        />

                        {burst.tier >= 4 && (
                          <motion.span
                            initial={{ scale: 1.04, opacity: 0.13 }}
                            animate={{ scale: 2.35, opacity: 0 }}
                            transition={{
                              duration: 1.6,
                              delay: 0.26,
                              ease: EASE_PEACE,
                            }}
                            className="pointer-events-none absolute h-72 w-72 sm:h-96 sm:w-96 rounded-full border border-amber-200/35"
                          />
                        )}
                      </React.Fragment>
                    ))}
                  </div>

                  {/* Word Container with Tactile Vertical Thud & Horizontal Mistake Shudder */}
                  <motion.div
                    key={`stage-${stageThud}`}
                    animate={
                      prefersReducedMotion
                        ? {}
                        : {
                            y: [0, 2.5, 0],
                          }
                    }
                    transition={{ duration: 0.18, ease: "easeOut" }}
                    className="relative z-10 flex flex-col items-center space-y-4 w-full"
                  >
                    {/* Concept Category Pill + Calm Guitar-Hero Resonance Meter + Tempo Lives */}
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] ${accent.badge}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${accent.dot}`} />
                        {groupMeta?.label.split("&")[0].trim() || "Grounding"}
                      </span>

                      {mode === "tempo" && (streak > 0 || flowLevel > 1) && (
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10.5px] transition-colors duration-500 ${tierMeta.badgeClass}`}
                        >
                          <span className="inline-flex items-center gap-1">
                            {[0, 1, 2].map((pip) => (
                              <span
                                key={pip}
                                className={`h-1.5 w-1.5 rounded-full transition-all duration-300 ${
                                  pip < tierProgressPips
                                    ? `${tierMeta.dotClass} scale-100`
                                    : "bg-white/15 scale-75"
                                }`}
                              />
                            ))}
                          </span>
                          <span className="font-mono">
                            {flowLevel > 1 ? `x${flowLevel}` : `${streak}`}
                          </span>
                          {flowLevel > 1 && (
                            <span className="hidden sm:inline font-sans opacity-90">
                              · {tierMeta.name}
                            </span>
                          )}
                        </span>
                      )}

                      {mode === "tempo" && (
                        <div
                          className="flex items-center gap-1.5 pl-1"
                          aria-label={`${lives} of ${MAX_LIVES} breaths left`}
                        >
                          {[0, 1, 2].map((i) => (
                            <span
                              key={i}
                              className={`h-2 w-2 rounded-full transition-all duration-300 ${
                                i < lives
                                  ? "bg-emerald-300/90 scale-100"
                                  : "bg-white/[0.12] scale-75"
                              }`}
                            />
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Active Word: Continuous Inline Typography (default) OR Optional Calm Handwriting Trace Pad */}
                    {isTraceActive ? (
                      <QuietKeysTraceCanvas
                        word={prompt.text}
                        promptId={prompt.id}
                        flowLevel={flowLevel}
                        soundOn={soundOn}
                        reducedMotion={!!prefersReducedMotion}
                        onComplete={handleTraceComplete}
                        onSkip={skipToNextPrompt}
                        onStrokePulse={handleTracePulse}
                      />
                    ) : (
                      (() => {
                        const typedPrefix = prompt.text.slice(0, typedCount);
                        const currentChar = prompt.text[typedCount] ?? "";
                        const remainingSuffix =
                          typedCount < prompt.text.length
                            ? prompt.text.slice(typedCount + 1)
                            : "";
                        const isCurrentSpace = currentChar === " ";
                        const isCurrentMistyped =
                          currentChar.length > 0 &&
                          mistypedChar?.index === typedCount;

                        const typedGlowClass =
                          flowLevel >= 4
                            ? "text-zinc-50 [text-shadow:0_0_16px_rgba(224,208,180,0.32)]"
                            : flowLevel === 3
                              ? "text-zinc-50 [text-shadow:0_0_14px_rgba(210,196,172,0.24)]"
                              : "text-zinc-50 [text-shadow:0_0_12px_rgba(196,208,192,0.18)]";

                        // Scale smoothly by character count so concepts stay single-line without vertical jumps
                        const promptSizeClass =
                          prompt.text.length > 22
                            ? "text-[1.4rem] sm:text-[2.25rem]"
                            : prompt.text.length > 15
                              ? "text-[1.7rem] sm:text-[2.7rem]"
                              : "text-[2rem] sm:text-5xl";

                        return (
                          <div className="w-full max-w-3xl min-h-[84px] sm:min-h-[108px] flex items-center justify-center">
                            <motion.div
                              key={prompt.id}
                              initial={{ opacity: 0, y: 8 }}
                              animate={{
                                opacity: 1,
                                y: 0,
                                x:
                                  mistakeShake && !prefersReducedMotion
                                    ? [-3.5, 3.5, -2, 0]
                                    : 0,
                              }}
                              transition={
                                mistakeShake
                                  ? { duration: 0.19, ease: "easeOut" }
                                  : { duration: 0.24, ease: EASE_PEACE }
                              }
                              className={`w-full text-center px-6 py-2 font-serif-soft ${promptSizeClass} tracking-[0.02em] leading-[1.32] whitespace-pre-wrap [font-kerning:none] [font-variant-ligatures:none]`}
                            >
                              {typedPrefix && (
                                <span
                                  className={`transition-colors duration-150 ${typedGlowClass}`}
                                >
                                  {typedPrefix}
                                </span>
                              )}
                              {currentChar && (
                                <span
                                  aria-label={isCurrentSpace ? "space" : undefined}
                                  className={`relative transition-colors duration-150 ${
                                    isCurrentMistyped
                                      ? "rounded-md bg-rose-400/18 text-rose-200 [text-shadow:0_0_14px_rgba(218,148,140,0.38)] shadow-[inset_0_-2px_0_rgba(207,163,151,0.85)]"
                                      : "text-zinc-200 shadow-[inset_0_-2px_0_color-mix(in_srgb,var(--theme-accent)_60%,transparent)]"
                                  }`}
                                >
                                  {isCurrentSpace ? " " : currentChar}
                                  {isCurrentSpace && isCurrentMistyped && (
                                    <span
                                      aria-hidden
                                      className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-1 font-mono text-[0.42em] leading-none text-rose-200/90"
                                    >
                                      ␣
                                    </span>
                                  )}
                                </span>
                              )}
                              {remainingSuffix && (
                                <span className="text-zinc-600">
                                  {remainingSuffix}
                                </span>
                              )}
                            </motion.div>
                          </div>
                        );
                      })()
                    )}

                    {/* Subdued Tempo Horizon Bar (sits cleanly beneath the word, never clashes with text) */}
                    {mode === "tempo" && (
                      <div
                        aria-hidden
                        className="w-[210px] sm:w-[280px] pt-1 flex flex-col items-center"
                      >
                        <div className="relative h-[2px] w-full overflow-hidden rounded-full bg-white/[0.06]">
                          <div
                            style={{
                              transform: `scaleX(${Math.max(0, Math.min(1, tempoProgress))})`,
                            }}
                            className={`h-full w-full origin-center rounded-full transition-colors duration-300 ${
                              tempoProgress < 0.25
                                ? "bg-rose-300/60"
                                : flowLevel >= 3
                                  ? "bg-amber-200/50"
                                  : "bg-[var(--theme-accent)]/48"
                            }`}
                          />
                        </div>
                      </div>
                    )}

                    {/* Subtle Floating Cadence / Flow / Calm Key-Hint Whisper (Trace mode has its own quiet inline row) */}
                    {!isTraceActive && (
                      <div className="h-6 flex items-center justify-center">
                        <AnimatePresence mode="wait">
                          {mistypedChar ? (
                            <motion.span
                              key={`hint-${mistypedChar.index}-${mistypedChar.wrongKey}`}
                              initial={{ opacity: 0, y: 4 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: -4 }}
                              transition={{ duration: 0.18, ease: EASE_PEACE }}
                              className="inline-flex items-center gap-1.5 text-[11px] font-mono text-rose-200/80"
                            >
                              {prompt.text[mistypedChar.index] === " " ? (
                                <>
                                  <span>next</span>
                                  <kbd className="rounded-md border border-rose-300/35 bg-rose-400/12 px-1.5 py-0.5 text-[10.5px] text-rose-100">
                                    space
                                  </kbd>
                                </>
                              ) : prompt.text[mistypedChar.index] === "-" ? (
                                <>
                                  <span>next</span>
                                  <kbd className="rounded-md border border-rose-300/35 bg-rose-400/12 px-1.5 py-0.5 text-[10.5px] text-rose-100">
                                    - or space
                                  </kbd>
                                </>
                              ) : (
                                <>
                                  <span>next</span>
                                  <kbd className="rounded-md border border-rose-300/35 bg-rose-400/12 px-1.5 py-0.5 text-[10.5px] text-rose-100">
                                    {prompt.text[mistypedChar.index]}
                                  </kbd>
                                </>
                              )}
                            </motion.span>
                          ) : cadenceWhisper ? (
                            <motion.span
                              key={cadenceWhisper.id}
                              initial={{ opacity: 0, y: 6 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: -6 }}
                              transition={{ duration: 0.22, ease: EASE_PEACE }}
                              className="text-[11px] font-mono tracking-wider text-emerald-300/90"
                            >
                              {cadenceWhisper.text}
                            </motion.span>
                          ) : wordsCleared === 0 && typedCount === 0 ? (
                            <span className="text-xs text-zinc-500">
                              {mobileFocused
                                ? "Type softly at your own pace"
                                : "Start typing - or tap anywhere on mobile"}
                            </span>
                          ) : null}
                        </AnimatePresence>
                      </div>
                    )}
                  </motion.div>
                </div>

                {/* Gentle Educational Echo of the Last Completed Concept (hidden while mobile keyboard is open to keep word centered) */}
                {!viewportMetrics.keyboardOpen && (
                  <div className="min-h-[68px] max-w-md mt-2 flex items-center justify-center">
                    <AnimatePresence mode="wait">
                      {lastCompleted && (
                        <motion.div
                          key={lastCompleted.label}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.35, ease: EASE_PEACE }}
                          className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.025] px-4 py-2.5 text-center space-y-0.5"
                        >
                          <div className="text-[11px] font-medium text-zinc-200">
                            {lastCompleted.label}
                          </div>
                          <p className="text-[11.5px] text-zinc-400 leading-relaxed">
                            {lastCompleted.cue}
                          </p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ==================== QUIET BOTTOM TELEMETRY BAR (hidden while mobile keyboard is up) ==================== */}
          {!viewportMetrics.keyboardOpen && (
          <footer
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 flex items-center justify-between gap-3 px-5 sm:px-8 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2 text-[11px] font-mono text-zinc-500"
          >
            {mode === "scenarios" ? (
              <>
                <div className="flex items-center gap-3">
                  <span>
                    <span className="text-zinc-200">
                      {scenarioTelemetry.turnsSent}
                    </span>{" "}
                    {scenarioTelemetry.turnsSent === 1 ? "reply" : "replies"} sent
                  </span>
                  {scenarioTelemetry.wpm > 0 && (
                    <span>
                      <span className="text-zinc-200">
                        {scenarioTelemetry.wpm}
                      </span>{" "}
                      wpm
                    </span>
                  )}
                  {scenarioTelemetry.turnsSent > 0 && (
                    <span className="hidden sm:inline">
                      <span className="text-zinc-200">
                        {scenarioTelemetry.accuracy}%
                      </span>{" "}
                      steady
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  {scenarioTelemetry.scenariosCleared > 0 && (
                    <span>
                      <span className="text-zinc-200">
                        {scenarioTelemetry.scenariosCleared}
                      </span>{" "}
                      {scenarioTelemetry.scenariosCleared === 1
                        ? "thread"
                        : "threads"}
                    </span>
                  )}
                  <span className="hidden sm:inline">Esc to return</span>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-3">
                  <span>
                    <span className="text-zinc-200">{wordsCleared}</span>{" "}
                    {mode === "calm" ? "grounded" : "cleared"}
                  </span>
                  {mode === "tempo" && sessionWpm > 0 && (
                    <span>
                      <span className="text-zinc-200">{sessionWpm}</span> wpm
                    </span>
                  )}
                  {mode === "tempo" && (
                    <span className="sm:hidden">
                      <span className="text-zinc-200">{bpm}</span> bpm
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2.5 sm:gap-3">
                  {!runEnded && mode === "calm" && (
                    <button
                      type="button"
                      aria-pressed={calmInputMode === "trace"}
                      onClick={() => {
                        if (soundOn) sfx.tick(calmInputMode === "trace" ? 480 : 540);
                        setCalmInputMode((prev) => {
                          const next = prev === "trace" ? "type" : "trace";
                          if (next === "trace") {
                            mobileInputRef.current?.blur();
                          }
                          return next;
                        });
                      }}
                      title={
                        calmInputMode === "trace"
                          ? "Switch back to typing"
                          : "Trace letters by hand"
                      }
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-sans text-[11px] transition cursor-pointer ${
                        calmInputMode === "trace"
                          ? "border-[var(--border-strong)] bg-white/[0.08] text-zinc-100"
                          : "border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.07] text-zinc-400 hover:text-zinc-100"
                      }`}
                    >
                      {calmInputMode === "trace" ? (
                        <>
                          <Keyboard className="h-3 w-3" />
                          <span>Type</span>
                        </>
                      ) : (
                        <>
                          <PenTool className="h-3 w-3" />
                          <span>Trace</span>
                        </>
                      )}
                    </button>
                  )}
                  {!runEnded && clearedPrompts.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        if (soundOn) sfx.tick(520);
                        setSelectedConceptId(clearedPrompts[0]?.id ?? null);
                        setRunEnded(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.07] px-2.5 py-1 font-sans text-[11px] text-zinc-300 hover:text-zinc-100 transition cursor-pointer"
                    >
                      <BookOpen className="h-3 w-3 text-emerald-300/90" />
                      <span>Review {clearedPrompts.length}</span>
                    </button>
                  )}
                  {stats.bestTempoWords > 0 && mode === "tempo" && (
                    <span>best {stats.bestTempoWords}</span>
                  )}
                  <span className="hidden sm:inline">Esc to return</span>
                </div>
              </>
            )}
          </footer>
          )}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
