"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  ArrowUp,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Shuffle,
  Sparkles,
} from "lucide-react";
import { EASE_PEACE } from "@/lib/motion";
import { sfx } from "@/lib/sfx";
import { FEATURED_SCENARIOS } from "@/modules/practice/scenarios";
import {
  EXTRA_SCENARIO_CATALOG,
  loadExtraScenarioById,
} from "@/modules/practice/scenarioCatalog";
import type {
  ChoiceQuality,
  ScenarioChain,
  ScenarioChoice,
  ScenarioNode,
} from "@/modules/practice/types";
import type { FireflyCanvasHandle } from "./FireflySanctuaryCanvas";

export interface ScenarioTelemetry {
  scenariosCleared: number;
  turnsSent: number;
  wpm: number;
  accuracy: number;
}

interface QuietKeysScenariosStageProps {
  active: boolean;
  soundOn: boolean;
  reducedMotion: boolean;
  particleRef: React.RefObject<FireflyCanvasHandle | null>;
  onClose: () => void;
  onTelemetryChange?: (info: ScenarioTelemetry) => void;
}

interface ScenarioCatalogEntry {
  id: string;
  title: string;
  dimensionLabel: string;
  hook: string;
  featuredChain?: ScenarioChain;
  chunk?: "a" | "b";
}

interface ThreadItem {
  id: string;
  kind: "context" | "incoming" | "narrative" | "outgoing" | "insight";
  text: string;
  cue?: string | null;
  quality?: ChoiceQuality;
}

interface CompletedTurnRecord {
  stepNumber: number;
  incomingLine: string;
  replyText: string;
  quality: ChoiceQuality;
  reaction: string;
  insight: string;
}

interface CompletedScenarioRecord {
  id: string;
  scenarioId: string;
  title: string;
  dimensionLabel: string;
  hook: string;
  turns: CompletedTurnRecord[];
  wpm: number;
  accuracy: number;
}

type StagePhase =
  | "loading"
  | "incoming_typing"
  | "choosing"
  | "typing"
  | "ready_to_send"
  | "reaction_typing"
  | "turn_pause"
  | "complete";

type PlayStyle = "guided" | "choose";

/** Text-forward scenarios placed first so the very first exchange feels immediately natural as a chat thread */
const CHAT_FIRST_IDS = [
  "brusk-text",
  "post-boundary-guilt",
  "changed-plans",
  "tense-work-thread",
  "kitchen-comment",
  "saying-no-favor",
  "late-arrival",
  "different-weekend",
];

function buildOrderedCatalog(): ScenarioCatalogEntry[] {
  const featured: ScenarioCatalogEntry[] = FEATURED_SCENARIOS.map((s) => ({
    id: s.id,
    title: s.title,
    dimensionLabel: s.dimensionLabel,
    hook: s.hook,
    featuredChain: s,
  }));
  const extras: ScenarioCatalogEntry[] = EXTRA_SCENARIO_CATALOG.map((m) => ({
    id: m.id,
    title: m.title,
    dimensionLabel: m.dimensionLabel,
    hook: m.hook,
    chunk: m.chunk,
  }));

  const all = [...featured, ...extras];
  const byId = new Map(all.map((entry) => [entry.id, entry]));

  const prioritized: ScenarioCatalogEntry[] = [];
  const used = new Set<string>();
  for (const id of CHAT_FIRST_IDS) {
    const entry = byId.get(id);
    if (entry) {
      prioritized.push(entry);
      used.add(id);
    }
  }
  const rest = all.filter((e) => !used.has(e.id));
  // Mild Fisher-Yates shuffle on the rest for gentle variety each session
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return [...prioritized, ...rest];
}

/** Clean a choice label into a natural text message for the ghost-text composer */
function cleanReplyText(raw: string): string {
  let out = raw
    .trim()
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[—–]/g, "-")
    // Strip trailing parenthetical stage notes such as "(tight jaw)"
    .replace(/\s*\([^)]*\)\s*$/, "")
    .trim();

  // Strip enclosing quotes if the whole string is quoted
  if (
    (out.startsWith('"') && out.endsWith('"')) ||
    (out.startsWith("'") && out.endsWith("'"))
  ) {
    out = out.slice(1, -1).trim();
  }
  return out;
}

/** Parse incoming lines & reactions into an optional stage cue + spoken bubble */
function parseDialogueLine(raw: string): {
  cue: string | null;
  speech: string | null;
} {
  const normalized = raw
    .trim()
    .replace(/[“”]/g, '"')
    .replace(/[’‘]/g, "'")
    .replace(/[—–]/g, "-");

  // Pure quoted line: `"Hey, the pans..."`
  const pureQuote = normalized.match(/^"([^"]+)"$/);
  if (pureQuote) {
    return { cue: null, speech: pureQuote[1].trim() };
  }

  // Stage cue with colon + quoted speech: `They relax immediately: "Thanks, yeah..."`
  const colonQuote = normalized.match(/^([^":]+):\s*"([^"]+)"(.*)$/);
  if (colonQuote) {
    const tail = colonQuote[3].trim();
    const speech = tail ? `${colonQuote[2].trim()} ${tail}` : colonQuote[2].trim();
    return { cue: colonQuote[1].trim(), speech };
  }

  // Stage cue sentence + quoted speech: `They sigh and step back. "Forget it..."`
  const sentenceQuote = normalized.match(/^([^"]+?)\s+"([^"]+)"(.*)$/);
  if (sentenceQuote) {
    const cue = sentenceQuote[1].replace(/[:.,\s]+$/, "").trim();
    const tail = sentenceQuote[3].trim();
    const speech = tail
      ? `${sentenceQuote[2].trim()} ${tail}`
      : sentenceQuote[2].trim();
    return { cue: cue || null, speech };
  }

  // Pure narrative / non-verbal reaction
  return { cue: normalized, speech: null };
}

/** Characters that automatically illuminate as you glide through a sentence */
function isAutoGlideChar(ch: string): boolean {
  return !/[a-zA-Z0-9 ]/.test(ch);
}

/**
 * Advances past punctuation (', -, ,, ., ?, !) and collapses redundant spaces
 * immediately following an auto-glided hyphen/dash (e.g. "Got it - need" -> typing "got it need").
 */
function advanceWithGlide(
  text: string,
  fromIndex: number
): { nextIndex: number; skipped: Set<string> } {
  let idx = fromIndex;
  const skipped = new Set<string>();
  let skippedDash = false;

  while (idx < text.length && isAutoGlideChar(text[idx])) {
    const c = text[idx];
    skipped.add(c);
    if (c === "-") skippedDash = true;
    idx++;
  }

  // If we glided over " - " (a space followed by dash and another space), skip the second space smoothly
  if (
    skippedDash &&
    fromIndex > 0 &&
    text[fromIndex - 1] === " " &&
    idx < text.length &&
    text[idx] === " "
  ) {
    skipped.add(" ");
    idx++;
    while (idx < text.length && isAutoGlideChar(text[idx])) {
      skipped.add(text[idx]);
      idx++;
    }
  }

  return { nextIndex: idx, skipped };
}

function shuffleChoices(choices: ScenarioChoice[]): ScenarioChoice[] {
  const arr = [...choices];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const QUALITY_META: Record<
  ChoiceQuality,
  {
    bubbleClass: string;
    dotClass: string;
    label: string;
  }
> = {
  grounded: {
    bubbleClass:
      "border-emerald-300/22 bg-emerald-400/[0.09] text-zinc-50",
    dotClass: "bg-emerald-300/80",
    label: "Grounded",
  },
  mixed: {
    bubbleClass:
      "border-amber-200/22 bg-amber-300/[0.08] text-zinc-100",
    dotClass: "bg-amber-200/80",
    label: "Mixed",
  },
  reactive: {
    bubbleClass:
      "border-rose-300/22 bg-rose-400/[0.08] text-zinc-100",
    dotClass: "bg-rose-300/80",
    label: "Reactive",
  },
};

export function QuietKeysScenariosStage({
  active,
  soundOn,
  reducedMotion,
  particleRef,
  onClose,
  onTelemetryChange,
}: QuietKeysScenariosStageProps) {
  const catalog = useMemo(() => buildOrderedCatalog(), []);

  const [catalogIdx, setCatalogIdx] = useState(0);
  const [scenario, setScenario] = useState<ScenarioChain | null>(null);
  const [playStyle, setPlayStyle] = useState<PlayStyle>("guided");

  const [phase, setPhase] = useState<StagePhase>("loading");
  const [activeNode, setActiveNode] = useState<ScenarioNode | null>(null);
  const [turnIndex, setTurnIndex] = useState(0); // 0, 1, 2
  const [thread, setThread] = useState<ThreadItem[]>([]);

  // Active reply typing state
  const [activeChoice, setActiveChoice] = useState<ScenarioChoice | null>(null);
  const [shuffledOptions, setShuffledOptions] = useState<ScenarioChoice[]>([]);
  const [targetText, setTargetText] = useState("");
  const [typedIndex, setTypedIndex] = useState(0);
  const [mistypedChar, setMistypedChar] = useState<{
    index: number;
    wrongKey: string;
  } | null>(null);
  const [missNudgeKey, setMissNudgeKey] = useState(0);

  // Metrics & history
  const [turnsSentTotal, setTurnsSentTotal] = useState(0);
  const [completedScenarios, setCompletedScenarios] = useState<
    CompletedScenarioRecord[]
  >([]);
  const [currentTurnsLog, setCurrentTurnsLog] = useState<CompletedTurnRecord[]>(
    []
  );
  const [reviewOpen, setReviewOpen] = useState(false);
  const [selectedReviewId, setSelectedReviewId] = useState<string | null>(null);

  const [sessionWpm, setSessionWpm] = useState(0);
  const [sessionAccuracy, setSessionAccuracy] = useState(100);
  const [mobileFocused, setMobileFocused] = useState(false);

  // Refs for timers, forgiving skip memory, & scrolling
  const timersRef = useRef<number[]>([]);
  const justSkippedRef = useRef<Set<string>>(new Set());
  const typingStartRef = useRef<number | null>(null);
  const totalCorrectCharsRef = useRef(0);
  const totalAttemptCharsRef = useRef(0);
  const scenarioCorrectCharsRef = useRef(0);
  const scenarioAttemptCharsRef = useRef(0);
  const scenarioStartRef = useRef<number | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const mobileInputRef = useRef<HTMLInputElement | null>(null);
  const loadTokenRef = useRef(0);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  // Scroll thread smoothly whenever messages or typing state change
  useEffect(() => {
    if (!active || reviewOpen) return;
    const id = window.setTimeout(() => {
      threadEndRef.current?.scrollIntoView({
        behavior: reducedMotion ? "auto" : "smooth",
        block: "end",
      });
    }, 45);
    return () => window.clearTimeout(id);
  }, [active, phase, reviewOpen, reducedMotion, thread.length]);

  // Report subtle telemetry up to Quiet Keys footer
  useEffect(() => {
    onTelemetryChange?.({
      scenariosCleared: completedScenarios.length,
      turnsSent: turnsSentTotal,
      wpm: sessionWpm,
      accuracy: sessionAccuracy,
    });
  }, [
    completedScenarios.length,
    onTelemetryChange,
    sessionAccuracy,
    sessionWpm,
    turnsSentTotal,
  ]);

  // Prepare a specific choice into the ghost-text composer
  const armChoiceForTyping = useCallback((choice: ScenarioChoice) => {
    const cleaned = cleanReplyText(choice.label);
    const { nextIndex, skipped } = advanceWithGlide(cleaned, 0);
    justSkippedRef.current = skipped;
    setActiveChoice(choice);
    setTargetText(cleaned);
    setTypedIndex(nextIndex);
    setMistypedChar(null);
    setPhase(nextIndex >= cleaned.length ? "ready_to_send" : "typing");
  }, []);

  // Begin a turn inside the current scenario thread
  const startNodeTurn = useCallback(
    (
      node: ScenarioNode,
      style: PlayStyle,
      stepIdx: number,
      sceneHook?: string
    ) => {
      clearTimers();
      setActiveNode(node);
      setTurnIndex(stepIdx);
      setActiveChoice(null);
      setTargetText("");
      setTypedIndex(0);
      setMistypedChar(null);

      // Show only a concise 1-line scene cue on Turn 1 (keeps live thread quiet and minimal)
      if (stepIdx === 0 && sceneHook) {
        setThread((prev) => [
          ...prev,
          {
            id: `ctx-${node.id}-${Date.now()}`,
            kind: "context",
            text: sceneHook,
          },
        ]);
      }

      // Show brief natural typing indicator for the incoming message
      setPhase("incoming_typing");
      const incomingDelay = reducedMotion ? 120 : 500;

      scheduleTimer(() => {
        const parsed = parseDialogueLine(node.speakerLine);
        setThread((prev) => [
          ...prev,
          parsed.speech
            ? {
                id: `in-${node.id}-${Date.now()}`,
                kind: "incoming",
                cue: null,
                text: parsed.speech,
              }
            : {
                id: `nar-${node.id}-${Date.now()}`,
                kind: "narrative",
                text: parsed.cue ?? node.speakerLine,
              },
        ]);
        if (soundOn) sfx.messageArrive();

        scheduleTimer(() => {
          if (style === "choose") {
            setShuffledOptions(shuffleChoices(node.choices));
            setPhase("choosing");
          } else {
            const grounded =
              node.choices.find((c) => c.quality === "grounded") ??
              node.choices[0];
            if (grounded) {
              armChoiceForTyping(grounded);
            }
          }
        }, reducedMotion ? 60 : 180);
      }, incomingDelay);
    },
    [armChoiceForTyping, clearTimers, reducedMotion, scheduleTimer, soundOn]
  );

  // Load a scenario by catalog index and begin Turn 1
  const loadScenarioAt = useCallback(
    async (index: number, styleOverride?: PlayStyle) => {
      const token = ++loadTokenRef.current;
      clearTimers();
      const entry = catalog[index % catalog.length];
      if (!entry) return;

      setReviewOpen(false);
      setPhase("loading");
      setThread([]);
      setActiveNode(null);
      setActiveChoice(null);
      setTargetText("");
      setTypedIndex(0);
      setMistypedChar(null);
      setCurrentTurnsLog([]);
      scenarioCorrectCharsRef.current = 0;
      scenarioAttemptCharsRef.current = 0;
      scenarioStartRef.current = null;

      let loaded: ScenarioChain | null = entry.featuredChain ?? null;
      if (!loaded && entry.chunk) {
        loaded = await loadExtraScenarioById(entry.id, entry.chunk);
      }
      if (token !== loadTokenRef.current) return;

      const resolved = loaded ?? FEATURED_SCENARIOS[0];
      setScenario(resolved);
      const effectiveStyle = styleOverride ?? playStyle;
      const firstNode = resolved.nodes[0];
      if (firstNode) {
        startNodeTurn(firstNode, effectiveStyle, 0, resolved.hook);
      }
    },
    [catalog, clearTimers, playStyle, startNodeTurn]
  );

  // Boot the first scenario whenever Scenarios mode becomes active
  useEffect(() => {
    if (!active) {
      clearTimers();
      return;
    }
    particleRef.current?.setEnergy(1, 0);
    if (!scenario) {
      void loadScenarioAt(catalogIdx);
    }
  }, [active, catalogIdx, clearTimers, loadScenarioAt, particleRef, scenario]);

  // Clean up timers on unmount
  useEffect(() => () => clearTimers(), [clearTimers]);

  // Send the completed message bubble & play the other person's reaction
  const sendCurrentReply = useCallback(() => {
    if (
      phase !== "ready_to_send" ||
      !activeChoice ||
      !activeNode ||
      !scenario
    ) {
      return;
    }

    const choice = activeChoice;
    const node = activeNode;
    const sentText = targetText;

    if (soundOn) sfx.messageSend();
    const burstTier: 1 | 2 | 3 | 4 =
      choice.quality === "grounded"
        ? (Math.min(4, turnIndex + 2) as 2 | 3 | 4)
        : 1;
    particleRef.current?.burstWord(burstTier);
    particleRef.current?.setEnergy(burstTier, sessionWpm);

    // Lift into the thread as a sent bubble
    setThread((prev) => [
      ...prev,
      {
        id: `out-${node.id}-${Date.now()}`,
        kind: "outgoing",
        text: sentText,
        quality: choice.quality,
      },
    ]);

    setTurnsSentTotal((n) => n + 1);
    setActiveChoice(null);
    setTargetText("");
    setTypedIndex(0);
    setMistypedChar(null);

    const parsedIncoming = parseDialogueLine(node.speakerLine);
    const turnRecord: CompletedTurnRecord = {
      stepNumber: node.stepNumber,
      incomingLine: parsedIncoming.speech ?? node.speakerLine,
      replyText: sentText,
      quality: choice.quality,
      reaction: choice.partnerReaction,
      insight: choice.insight,
    };
    const nextTurnsLog = [...currentTurnsLog, turnRecord];
    setCurrentTurnsLog(nextTurnsLog);

    setPhase("reaction_typing");

    const reactionDelay = reducedMotion ? 160 : 660;
    scheduleTimer(() => {
      const parsedReaction = parseDialogueLine(choice.partnerReaction);
      setThread((prev) => [
        ...prev,
        parsedReaction.speech
          ? {
              id: `rx-${node.id}-${Date.now()}`,
              kind: "incoming",
              cue: null,
              text: parsedReaction.speech,
            }
          : {
              id: `rx-nar-${node.id}-${Date.now()}`,
              kind: "narrative",
              text: parsedReaction.cue ?? choice.partnerReaction,
            },
      ]);
      if (soundOn) sfx.messageArrive();

      const nextNode = choice.nextNodeId
        ? scenario.nodes.find((n) => n.id === choice.nextNodeId) ?? null
        : null;

      if (nextNode) {
        setPhase("turn_pause");
        scheduleTimer(() => {
          startNodeTurn(nextNode, playStyle, turnIndex + 1);
        }, reducedMotion ? 220 : 950);
      } else {
        // Scenario complete!
        scheduleTimer(() => {
          setPhase("complete");
          if (soundOn) sfx.tempoResolve();
          particleRef.current?.tierWave(3);

          const elapsedMin = scenarioStartRef.current
            ? Math.max(0.05, (Date.now() - scenarioStartRef.current) / 60000)
            : 0.2;
          const scWpm = Math.min(
            180,
            Math.round(scenarioCorrectCharsRef.current / 5 / elapsedMin)
          );
          const scAcc =
            scenarioAttemptCharsRef.current > 0
              ? Math.round(
                  (scenarioCorrectCharsRef.current /
                    scenarioAttemptCharsRef.current) *
                    100
                )
              : 100;

          const record: CompletedScenarioRecord = {
            id: `${scenario.id}-${Date.now()}`,
            scenarioId: scenario.id,
            title: scenario.title,
            dimensionLabel: scenario.dimensionLabel,
            hook: scenario.hook,
            turns: nextTurnsLog,
            wpm: scWpm,
            accuracy: scAcc,
          };
          setCompletedScenarios((prev) => [
            record,
            ...prev.filter((r) => r.scenarioId !== scenario.id),
          ]);
        }, reducedMotion ? 160 : 520);
      }
    }, reactionDelay);
  }, [
    activeChoice,
    activeNode,
    currentTurnsLog,
    particleRef,
    phase,
    playStyle,
    reducedMotion,
    scenario,
    scheduleTimer,
    sessionWpm,
    soundOn,
    startNodeTurn,
    targetText,
    turnIndex,
  ]);

  // Process a single typed character against the ghost-text composer
  const processChar = useCallback(
    (rawChar: string) => {
      if (phase === "ready_to_send") {
        // Gracefully absorb trailing punctuation if typed right at sentence end
        if (justSkippedRef.current.has(rawChar)) {
          return;
        }
        return;
      }

      if (phase !== "typing" || !targetText) return;

      const expected = targetText[typedIndex];
      if (!expected) return;

      const isLetterOrDigit = /^[a-zA-Z0-9]$/.test(rawChar);
      const isSpace = rawChar === " ";
      const isPunct = isAutoGlideChar(rawChar);

      // Harmlessly absorb punctuation or a redundant space that we just auto-glided past
      if (
        (isPunct || isSpace) &&
        rawChar !== expected &&
        justSkippedRef.current.has(rawChar)
      ) {
        return;
      }

      if (!isLetterOrDigit && !isSpace && !isPunct) return;

      if (!typingStartRef.current) {
        typingStartRef.current = Date.now();
      }
      if (!scenarioStartRef.current) {
        scenarioStartRef.current = Date.now();
      }

      const matched =
        rawChar.toLowerCase() === expected.toLowerCase() ||
        (expected === "-" && isSpace);

      totalAttemptCharsRef.current += 1;
      scenarioAttemptCharsRef.current += 1;

      if (matched) {
        totalCorrectCharsRef.current += 1;
        scenarioCorrectCharsRef.current += 1;
        setMistypedChar(null);

        const { nextIndex, skipped } = advanceWithGlide(
          targetText,
          typedIndex + 1
        );
        justSkippedRef.current = skipped;
        setTypedIndex(nextIndex);

        if (soundOn) {
          sfx.keyThock({
            spacebar: isSpace,
            streakIndex: totalCorrectCharsRef.current,
            intensity: 0.92,
            flowLevel: Math.min(3, turnIndex + 1) as 1 | 2 | 3,
          });
        }
        particleRef.current?.pulseKeystroke(
          (Math.min(4, turnIndex + 1) as 1 | 2 | 3 | 4)
        );

        // Update calm pace & accuracy
        const elapsedMin = Math.max(
          0.04,
          (Date.now() - typingStartRef.current) / 60000
        );
        const wpm = Math.min(
          180,
          Math.round(totalCorrectCharsRef.current / 5 / elapsedMin)
        );
        const acc = Math.round(
          (totalCorrectCharsRef.current / totalAttemptCharsRef.current) * 100
        );
        setSessionWpm(wpm);
        setSessionAccuracy(acc);

        if (nextIndex >= targetText.length) {
          setPhase("ready_to_send");
          if (soundOn) sfx.tick(620);
        }
      } else {
        // Gentle mistype cue (Monkeytype-inspired calm dusty-clay highlight)
        if (soundOn) sfx.keyMiss();
        setMistypedChar({ index: typedIndex, wrongKey: rawChar });
        setMissNudgeKey((n) => n + 1);
        const acc = Math.round(
          (totalCorrectCharsRef.current / totalAttemptCharsRef.current) * 100
        );
        setSessionAccuracy(acc);
      }
    },
    [particleRef, phase, soundOn, targetText, turnIndex, typedIndex]
  );

  // Advance to the next scenario in the catalog
  const handleNextScenario = useCallback(() => {
    if (soundOn) sfx.tick(540);
    const nextIdx = (catalogIdx + 1) % catalog.length;
    setCatalogIdx(nextIdx);
    void loadScenarioAt(nextIdx);
  }, [catalog.length, catalogIdx, loadScenarioAt, soundOn]);

  const handleReplayScenario = useCallback(() => {
    if (soundOn) sfx.tick(500);
    void loadScenarioAt(catalogIdx);
  }, [catalogIdx, loadScenarioAt, soundOn]);

  const handleTogglePlayStyle = useCallback(
    (nextStyle: PlayStyle) => {
      if (nextStyle === playStyle) return;
      if (soundOn) sfx.tick(520);
      setPlayStyle(nextStyle);

      // Seamlessly adapt the current turn if user hasn't started typing yet
      if (activeNode) {
        if (nextStyle === "choose" && phase === "typing" && typedIndex <= 1) {
          setShuffledOptions(shuffleChoices(activeNode.choices));
          setActiveChoice(null);
          setTargetText("");
          setTypedIndex(0);
          setMistypedChar(null);
          setPhase("choosing");
        } else if (nextStyle === "guided" && phase === "choosing") {
          const grounded =
            activeNode.choices.find((c) => c.quality === "grounded") ??
            activeNode.choices[0];
          if (grounded) armChoiceForTyping(grounded);
        }
      }
    },
    [activeNode, armChoiceForTyping, phase, playStyle, soundOn, typedIndex]
  );

  // Desktop global keyboard handler while Scenarios mode is active
  useEffect(() => {
    if (!active) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        if (reviewOpen) {
          if (soundOn) sfx.tick(460);
          setReviewOpen(false);
          return;
        }
        if (soundOn) sfx.tick(440);
        onClose();
        return;
      }

      // Master/Detail Review navigation
      if (reviewOpen) {
        if (completedScenarios.length > 1) {
          if (
            e.key === "ArrowDown" ||
            e.key === "ArrowRight" ||
            e.key === "ArrowUp" ||
            e.key === "ArrowLeft"
          ) {
            e.preventDefault();
            const cur = Math.max(
              0,
              completedScenarios.findIndex((r) => r.id === selectedReviewId)
            );
            const delta =
              e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : -1;
            const next =
              (cur + delta + completedScenarios.length) %
              completedScenarios.length;
            setSelectedReviewId(completedScenarios[next].id);
            if (soundOn) sfx.tick(500);
          }
        }
        return;
      }

      // Let hidden mobile input handle character events cleanly on touch devices
      if (document.activeElement === mobileInputRef.current) {
        if (e.key === "Enter") {
          e.preventDefault();
          if (phase === "ready_to_send") sendCurrentReply();
          else if (phase === "complete") handleNextScenario();
        } else if (e.key === " ") {
          e.preventDefault();
          processChar(" ");
        }
        return;
      }

      if (e.key === "Enter") {
        e.preventDefault();
        e.stopPropagation();
        if (phase === "ready_to_send") {
          sendCurrentReply();
        } else if (phase === "complete") {
          handleNextScenario();
        }
        return;
      }

      // Quick 1 / 2 / 3 selection in Choose mode
      if (phase === "choosing" && ["1", "2", "3"].includes(e.key)) {
        e.preventDefault();
        e.stopPropagation();
        const chosen = shuffledOptions[Number(e.key) - 1];
        if (chosen) {
          if (soundOn) sfx.tick(540);
          armChoiceForTyping(chosen);
        }
        return;
      }

      if (e.key.length === 1) {
        e.preventDefault();
        e.stopPropagation();
        processChar(e.key);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (!soundOn || reviewOpen) return;
      if (
        (phase === "typing" || phase === "ready_to_send") &&
        e.key.length === 1 &&
        /^[a-zA-Z0-9 -]$/.test(e.key)
      ) {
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
    active,
    armChoiceForTyping,
    completedScenarios,
    handleNextScenario,
    onClose,
    phase,
    processChar,
    reviewOpen,
    selectedReviewId,
    sendCurrentReply,
    shuffledOptions,
    soundOn,
  ]);

  const progressRatio =
    targetText.length > 0 ? Math.min(1, typedIndex / targetText.length) : 0;

  // ==================== MASTER / DETAIL SCENARIO REVIEW ====================
  if (reviewOpen && completedScenarios.length > 0) {
    const activeIdx = Math.max(
      0,
      completedScenarios.findIndex((r) => r.id === selectedReviewId)
    );
    const selected = completedScenarios[activeIdx] ?? completedScenarios[0];

    return (
      <motion.div
        key="scenarios-review"
        initial={{ opacity: 0, y: 10, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.34, ease: EASE_PEACE }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-card-solid)]/92 backdrop-blur-xl p-5 sm:p-6 space-y-5 shadow-2xl text-left my-auto"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-[var(--border-subtle)] pb-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[10.5px] uppercase tracking-[0.16em] text-zinc-500">
              <Sparkles className="h-3 w-3 text-emerald-300" />
              Scenarios Practiced
            </div>
            <h2 className="font-serif-soft text-2xl text-zinc-50 leading-tight">
              {completedScenarios.length}{" "}
              {completedScenarios.length === 1 ? "exchange" : "exchanges"}{" "}
              rehearsed
            </h2>
          </div>

          <button
            type="button"
            onClick={() => {
              if (soundOn) sfx.tick(480);
              setReviewOpen(false);
            }}
            className="self-start sm:self-auto inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.03] hover:bg-white/[0.08] px-3 py-1.5 text-xs text-zinc-300 hover:text-zinc-100 transition cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Back to thread
          </button>
        </div>

        <div className="space-y-3 sm:space-y-0 sm:grid sm:grid-cols-12 sm:gap-4">
          {/* Mobile horizontal pill strip */}
          <div className="sm:hidden flex flex-nowrap overflow-x-auto no-scrollbar gap-1.5 pb-1">
            {completedScenarios.map((item) => {
              const isSel = item.id === selected.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelectedReviewId(item.id);
                    if (soundOn) sfx.tick(520);
                  }}
                  className={`shrink-0 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition cursor-pointer ${
                    isSel
                      ? "border-[var(--border-strong)] bg-white/[0.09] text-zinc-50 font-medium"
                      : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400"
                  }`}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-300/75" />
                  <span>{item.title}</span>
                </button>
              );
            })}
          </div>

          {/* Desktop left master list */}
          <div className="hidden sm:flex sm:col-span-5 flex-col space-y-1.5 max-h-[300px] overflow-y-auto pr-1">
            {completedScenarios.map((item) => {
              const isSel = item.id === selected.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelectedReviewId(item.id);
                    if (soundOn) sfx.tick(520);
                  }}
                  className={`w-full flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition cursor-pointer ${
                    isSel
                      ? "border-[var(--border-strong)] bg-white/[0.07] text-zinc-50"
                      : "border-transparent bg-white/[0.015] text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium truncate">
                      {item.title}
                    </div>
                    <div className="text-[10.5px] text-zinc-500 mt-0.5">
                      {item.dimensionLabel}
                    </div>
                  </div>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                </button>
              );
            })}
          </div>

          {/* Right detail pane: phrases rehearsed + coaching insights */}
          <div className="sm:col-span-7 rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-4 space-y-3 max-h-[300px] overflow-y-auto">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[10.5px] uppercase tracking-[0.14em] text-emerald-200/80">
                  {selected.dimensionLabel}
                </div>
                <h3 className="font-serif-soft text-lg text-zinc-50">
                  {selected.title}
                </h3>
              </div>
              <div className="text-[11px] font-mono text-zinc-500">
                {selected.wpm > 0 ? `${selected.wpm} wpm · ` : ""}
                {selected.accuracy}%
              </div>
            </div>

            <div className="space-y-2.5">
              {selected.turns.map((t, i) => (
                <div
                  key={`${selected.id}-t-${i}`}
                  className="rounded-xl border border-[var(--border-subtle)] bg-white/[0.02] p-3 space-y-1.5"
                >
                  <div className="text-[11px] text-zinc-500">
                    Turn {t.stepNumber} · You practiced:
                  </div>
                  <div className="text-xs text-zinc-100 leading-relaxed">
                    &ldquo;{t.replyText}&rdquo;
                  </div>
                  <div className="text-[11px] text-emerald-200/80 leading-relaxed">
                    {t.insight}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={handleNextScenario}
            className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 hover:bg-white text-zinc-950 px-4 py-2 text-xs font-medium transition cursor-pointer"
          >
            <span>Next scenario</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </motion.div>
    );
  }

  // ==================== MAIN QUIET THREAD CHAT STAGE ====================
  const totalTurns = 3;
  // Keep only the most recent 3 items in the focal window so older turns dissolve softly upward
  const visibleThread = thread.slice(-3);

  return (
    <div
      onClick={() => {
        if (phase === "typing" || phase === "ready_to_send") {
          mobileInputRef.current?.focus();
        }
      }}
      className="w-full max-w-2xl mx-auto h-full flex flex-col justify-center gap-5 sm:gap-7 px-1 sm:px-2 text-left"
    >
      {/* Hidden input for smooth mobile touch typing */}
      <input
        ref={mobileInputRef}
        type="text"
        inputMode="text"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        aria-label="Type your grounded reply"
        value=""
        onFocus={() => setMobileFocused(true)}
        onBlur={() => setMobileFocused(false)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            if (phase === "ready_to_send") sendCurrentReply();
            else if (phase === "complete") handleNextScenario();
          }
        }}
        onChange={(e) => {
          const val = e.target.value;
          if (!val) return;
          for (const ch of val) {
            processChar(ch);
          }
        }}
        className="pointer-events-none fixed opacity-0 h-0 w-0 -top-10"
      />

      {/* ==================== WHISPER-MINIMAL THREAD BAR (BORDERLESS) ==================== */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="shrink-0 flex items-center justify-between gap-3 px-1"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-xs sm:text-[13px] font-medium text-zinc-300/90 truncate">
            {scenario?.title ?? "Loading..."}
          </span>
          <div
            className="flex items-center gap-1 shrink-0"
            aria-label={
              phase === "complete"
                ? "Exchange complete"
                : `Turn ${Math.min(totalTurns, turnIndex + 1)} of ${totalTurns}`
            }
          >
            {Array.from({ length: totalTurns }).map((_, i) => {
              const isDone =
                phase === "complete" || i < currentTurnsLog.length;
              const isCurrent = phase !== "complete" && i === turnIndex;
              return (
                <span
                  key={i}
                  className={`h-1 rounded-full transition-all duration-300 ${
                    isDone
                      ? "w-3 bg-emerald-300/70"
                      : isCurrent
                        ? "w-2.5 bg-zinc-300/75"
                        : "w-1.5 bg-zinc-700/80"
                  }`}
                />
              );
            })}
          </div>
        </div>

        {/* Quiet ghost controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div
            role="group"
            aria-label="Reply style"
            className="inline-flex items-center rounded-full bg-white/[0.025] p-0.5 text-[10.5px]"
          >
            <button
              type="button"
              onClick={() => handleTogglePlayStyle("guided")}
              title="Automatically cue the healthiest reply"
              className={`rounded-full px-2 py-0.5 transition cursor-pointer ${
                playStyle === "guided"
                  ? "bg-white/[0.1] text-zinc-200"
                  : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              Guided
            </button>
            <button
              type="button"
              onClick={() => handleTogglePlayStyle("choose")}
              title="Pick between 3 responses before typing"
              className={`rounded-full px-2 py-0.5 transition cursor-pointer ${
                playStyle === "choose"
                  ? "bg-white/[0.1] text-zinc-200"
                  : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              Choose
            </button>
          </div>

          {completedScenarios.length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (soundOn) sfx.tick(520);
                setSelectedReviewId(completedScenarios[0]?.id ?? null);
                setReviewOpen(true);
              }}
              title="Review completed exchanges"
              className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10.5px] text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.05] transition cursor-pointer"
            >
              <BookOpen className="h-3 w-3 text-emerald-300/75" />
              <span className="font-mono">{completedScenarios.length}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleNextScenario}
            title="Next scenario"
            aria-label="Next scenario"
            className="flex h-6 w-6 items-center justify-center rounded-full text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.05] transition cursor-pointer"
          >
            <Shuffle className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* ==================== FOCUSED FADE-MASKED CONVERSATION WINDOW ==================== */}
      {phase === "complete" && scenario ? (
        /* Calm End-of-Exchange Reflection Card */
        <motion.div
          key="thread-complete-card"
          initial={{ opacity: 0, y: 12, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.4, ease: EASE_PEACE }}
          onClick={(e) => e.stopPropagation()}
          className="rounded-3xl border border-[var(--border-subtle)] bg-white/[0.025] backdrop-blur-xl p-5 sm:p-7 space-y-5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.15em] text-emerald-200/80">
              <Check className="h-3.5 w-3.5" />
              <span>{scenario.dimensionLabel}</span>
            </div>
            <span className="text-[11px] font-mono text-zinc-500">
              {sessionWpm > 0 ? `${sessionWpm} wpm · ` : ""}
              {sessionAccuracy}% steady
            </span>
          </div>

          <h3 className="font-serif-soft text-2xl sm:text-[1.75rem] text-zinc-50 leading-snug">
            {scenario.title}
          </h3>

          {currentTurnsLog.length > 0 && (
            <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
              {currentTurnsLog.map((t, i) => (
                <div key={i} className="flex items-start gap-2.5">
                  <span
                    className={`mt-2 h-1.5 w-1.5 rounded-full shrink-0 ${
                      QUALITY_META[t.quality].dotClass
                    }`}
                  />
                  <p className="text-xs sm:text-[13px] leading-relaxed text-zinc-300/90">
                    {t.insight}
                  </p>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={handleNextScenario}
              className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 hover:bg-white text-zinc-950 px-4 py-2 text-xs font-medium transition cursor-pointer"
            >
              <span>Next scenario</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleReplayScenario}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.03] hover:bg-white/[0.07] px-3.5 py-2 text-xs text-zinc-300 hover:text-zinc-100 transition cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Replay</span>
            </button>
            {completedScenarios.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (soundOn) sfx.tick(520);
                  setSelectedReviewId(completedScenarios[0]?.id ?? null);
                  setReviewOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.07] px-3.5 py-2 text-xs text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
              >
                <BookOpen className="h-3 w-3 text-emerald-300/80" />
                <span>Review ({completedScenarios.length})</span>
              </button>
            )}
          </div>
        </motion.div>
      ) : (
        <>
          {/* Fixed-Height Soft-Faded Conversation Window (anchored bottom-up so hairline never shifts) */}
          <div className="relative h-[225px] sm:h-[260px] shrink-0 overflow-hidden [mask-image:linear-gradient(to_bottom,transparent_0%,rgba(0,0,0,0.45)_22%,black_44%,black_88%,transparent_100%)]">
            <div className="h-full overflow-y-auto no-scrollbar flex flex-col justify-end py-5 space-y-3.5">
              <AnimatePresence initial={false} mode="popLayout">
              {visibleThread.map((item, idx) => {
                const ageFromEnd = visibleThread.length - 1 - idx;
                const isTypingNow =
                  phase === "incoming_typing" || phase === "reaction_typing";
                const effectiveAge = isTypingNow ? ageFromEnd + 1 : ageFromEnd;
                const recencyOpacity =
                  effectiveAge === 0
                    ? 1
                    : effectiveAge === 1
                      ? 0.5
                      : 0.24;

                if (item.kind === "context") {
                  return (
                    <motion.div
                      key={item.id}
                      layout
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: Math.min(0.65, recencyOpacity), y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.4, ease: EASE_PEACE }}
                      className="max-w-lg text-[12.5px] sm:text-[13.5px] leading-relaxed text-zinc-400 px-1"
                    >
                      {item.text}
                    </motion.div>
                  );
                }

                if (item.kind === "narrative") {
                  return (
                    <motion.div
                      key={item.id}
                      layout
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: recencyOpacity * 0.85, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.4, ease: EASE_PEACE }}
                      className="flex justify-start"
                    >
                      <div className="rounded-2xl bg-white/[0.03] px-4 py-2.5 text-[15px] sm:text-[16.5px] italic text-zinc-300/90 max-w-[90%] leading-relaxed">
                        {item.text}
                      </div>
                    </motion.div>
                  );
                }

                if (item.kind === "incoming") {
                  return (
                    <motion.div
                      key={item.id}
                      layout
                      initial={{ opacity: 0, y: 10, scale: 0.985 }}
                      animate={{ opacity: recencyOpacity, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -12 }}
                      transition={{ duration: 0.38, ease: EASE_PEACE }}
                      className="flex flex-col items-start max-w-[90%]"
                    >
                      <div className="rounded-2xl rounded-bl-sm bg-white/[0.045] px-4 sm:px-5 py-3 text-[16.5px] sm:text-[19px] leading-[1.52] text-zinc-100/95">
                        {item.text}
                      </div>
                    </motion.div>
                  );
                }

                if (item.kind === "outgoing") {
                  return (
                    <motion.div
                      key={item.id}
                      layout
                      initial={{ opacity: 0, y: 12, scale: 0.98 }}
                      animate={{ opacity: recencyOpacity, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -12 }}
                      transition={{ duration: 0.36, ease: EASE_PEACE }}
                      className="flex flex-col items-end"
                    >
                      <div className="max-w-[88%] rounded-2xl rounded-br-sm bg-emerald-400/[0.08] px-4 sm:px-5 py-2.5 text-[15.5px] sm:text-[17px] leading-[1.52] text-zinc-200">
                        {item.text}
                      </div>
                    </motion.div>
                  );
                }

                return null;
              })}

              {/* Gentle "..." typing indicator */}
              {(phase === "incoming_typing" || phase === "reaction_typing") && (
                <motion.div
                  key="typing-indicator"
                  layout
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.25, ease: EASE_PEACE }}
                  className="flex items-start"
                >
                  <div className="inline-flex items-center gap-1.5 rounded-2xl rounded-bl-sm bg-white/[0.035] px-4 py-3">
                    {[0, 1, 2].map((dot) => (
                      <motion.span
                        key={dot}
                        animate={
                          reducedMotion
                            ? { opacity: 0.55 }
                            : { opacity: [0.25, 0.75, 0.25] }
                        }
                        transition={{
                          duration: 1.4,
                          repeat: Infinity,
                          delay: dot * 0.22,
                          ease: "easeInOut",
                        }}
                        className="h-1.5 w-1.5 rounded-full bg-zinc-400"
                      />
                    ))}
                  </div>
                </motion.div>
              )}
              </AnimatePresence>

              <div ref={threadEndRef} className="h-1 shrink-0" />
            </div>
          </div>

          {/* ==================== OPEN LARGE-TYPE GHOST REPLY STAGE (FIXED RESERVED HEIGHT) ==================== */}
          <div
            onClick={(e) => {
              e.stopPropagation();
              if (phase === "typing" || phase === "ready_to_send") {
                mobileInputRef.current?.focus();
              }
            }}
            className="relative shrink-0 min-h-[152px] sm:min-h-[176px] border-t border-[var(--border-subtle)] pt-5 flex flex-col justify-between gap-3"
          >
            {/* Persistent Hair-Thin Progress Gleam resting along the anchored hairline */}
            <div
              aria-hidden
              className="pointer-events-none absolute -top-[1px] left-0 right-0 h-[1.5px] overflow-hidden"
            >
              <div
                style={{
                  transform: `scaleX(${
                    phase === "typing" || phase === "ready_to_send"
                      ? progressRatio
                      : 0
                  })`,
                  transformOrigin: "left",
                }}
                className={`h-full w-full transition-transform duration-150 ease-out ${
                  phase === "ready_to_send"
                    ? "bg-emerald-300/65"
                    : "bg-zinc-300/30"
                }`}
              />
            </div>

            {/* Optional "Choose" Mode Draft Picker (clean, minimal) */}
            {phase === "choosing" && shuffledOptions.length > 0 ? (
              <motion.div
                key="choose-drafts"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24, ease: EASE_PEACE }}
                className="space-y-1.5"
              >
                {shuffledOptions.map((opt, idx) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      if (soundOn) sfx.tick(540);
                      armChoiceForTyping(opt);
                      mobileInputRef.current?.focus();
                    }}
                    className="w-full flex items-baseline gap-3 rounded-2xl bg-white/[0.02] hover:bg-white/[0.06] px-3.5 py-2.5 text-left transition cursor-pointer group"
                  >
                    <span className="text-xs font-mono text-zinc-500 group-hover:text-zinc-200 shrink-0">
                      {idx + 1}
                    </span>
                    <span className="font-serif-soft text-[16.5px] sm:text-[18px] leading-relaxed text-zinc-200/95">
                      {cleanReplyText(opt.label)}
                    </span>
                  </button>
                ))}
              </motion.div>
            ) : (phase === "typing" || phase === "ready_to_send") &&
              targetText ? (
              <motion.div
                key={`composer-${activeNode?.id}-${activeChoice?.id}`}
                initial={{ opacity: 0, y: 6 }}
                animate={
                  missNudgeKey > 0
                    ? { opacity: 1, y: 0, x: [0, -3.5, 3, -1.5, 0] }
                    : { opacity: 1, y: 0, x: 0 }
                }
                transition={{ duration: 0.22, ease: EASE_PEACE }}
                className="flex items-start gap-4"
              >
                {/* Large Editorial Ghost-Text (kerning/ligatures disabled + breakable space = zero line-wrap jitter) */}
                {(() => {
                  const typedPrefix = targetText.slice(0, typedIndex);
                  const currentChar =
                    phase === "typing" ? (targetText[typedIndex] ?? "") : "";
                  const remainingAll =
                    phase === "typing" && typedIndex < targetText.length
                      ? targetText.slice(typedIndex + 1)
                      : "";

                  // Keep the next ~26 characters (rounded to word end) softly readable, hushed beyond
                  let nearEnd = Math.min(remainingAll.length, 26);
                  while (
                    nearEnd < remainingAll.length &&
                    remainingAll[nearEnd] !== " "
                  ) {
                    nearEnd++;
                  }
                  const nearAhead = remainingAll.slice(0, nearEnd);
                  const farAhead = remainingAll.slice(nearEnd);

                  const isCurrentSpace = currentChar === " ";
                  const isMiss =
                    currentChar.length > 0 &&
                    mistypedChar !== null &&
                    mistypedChar.index === typedIndex;

                  return (
                    <div
                      aria-live="polite"
                      className="flex-1 min-w-0 px-0.5 py-0.5 font-serif-soft text-[1.22rem] sm:text-[1.52rem] leading-[1.52] tracking-[-0.005em] whitespace-pre-wrap break-words [font-kerning:none] [font-variant-ligatures:none]"
                    >
                      {typedPrefix && (
                        <span className="text-zinc-50 transition-colors duration-100">
                          {typedPrefix}
                        </span>
                      )}
                      {currentChar && (
                        <span
                          aria-label={isCurrentSpace ? "space" : undefined}
                          className={`relative ${
                            isMiss
                              ? "rounded-[4px] bg-rose-400/22 text-rose-100 shadow-[inset_0_-2px_0_rgba(207,163,151,0.85)] transition-colors duration-100"
                              : "text-zinc-200 shadow-[inset_0_-2px_0_rgba(212,202,189,0.72)]"
                          }`}
                        >
                          {isCurrentSpace ? " " : currentChar}
                          {isCurrentSpace && isMiss && (
                            <span
                              aria-hidden
                              className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-0.5 font-mono text-[0.52em] leading-none text-rose-200/90"
                            >
                              ␣
                            </span>
                          )}
                        </span>
                      )}
                      {nearAhead && (
                        <span className="text-zinc-400/75 transition-colors duration-200">
                          {nearAhead}
                        </span>
                      )}
                      {farAhead && (
                        <span className="text-zinc-600/42 transition-colors duration-200">
                          {farAhead}
                        </span>
                      )}
                    </div>
                  );
                })()}

                {/* Subtle Send Arrow (quiet while typing, illuminates warmly when complete) */}
                <button
                  type="button"
                  disabled={phase !== "ready_to_send"}
                  onClick={(e) => {
                    e.stopPropagation();
                    sendCurrentReply();
                  }}
                  aria-label="Send grounded reply"
                  title={
                    phase === "ready_to_send"
                      ? "Send reply (Enter)"
                      : "Finish typing to send"
                  }
                  className={`mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-all duration-300 ${
                    phase === "ready_to_send"
                      ? "border-emerald-200/40 bg-zinc-100 text-zinc-950 hover:bg-white cursor-pointer opacity-100 scale-100"
                      : "border-transparent bg-transparent text-zinc-600/50 cursor-default opacity-40 scale-95"
                  }`}
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
              </motion.div>
            ) : (
              <div className="text-sm text-zinc-600/70 italic pt-1 select-none">
                Listening...
              </div>
            )}

            {/* Quiet Helper Whisper */}
            <div className="h-[22px] shrink-0 flex items-center justify-start px-0.5">
              <AnimatePresence mode="wait">
                {mistypedChar &&
                phase === "typing" &&
                targetText[mistypedChar.index] ? (
                  <motion.span
                    key={`miss-${mistypedChar.index}-${mistypedChar.wrongKey}`}
                    initial={{ opacity: 0, y: 3 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -3 }}
                    transition={{ duration: 0.16, ease: EASE_PEACE }}
                    className="inline-flex items-center gap-1.5 text-[11px] font-mono text-rose-200/80"
                  >
                    <span>next</span>
                    <kbd className="rounded-md border border-rose-300/35 bg-rose-400/12 px-1.5 py-0.5 text-[10.5px] text-rose-100">
                      {targetText[mistypedChar.index] === " "
                        ? "space"
                        : targetText[mistypedChar.index].toLowerCase()}
                    </kbd>
                  </motion.span>
                ) : phase === "ready_to_send" ? (
                  <motion.span
                    key="ready-hint"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -3 }}
                    transition={{ duration: 0.22, ease: EASE_PEACE }}
                    className="inline-flex items-center gap-1.5 text-[11px] text-emerald-200/85"
                  >
                    <span>Press</span>
                    <kbd className="rounded-md border border-emerald-300/30 bg-emerald-400/10 px-1.5 py-0.5 font-mono text-[10.5px] text-emerald-100">
                      Enter
                    </kbd>
                    <span>to send</span>
                  </motion.span>
                ) : phase === "typing" &&
                  turnsSentTotal === 0 &&
                  typedIndex === 0 ? (
                  <motion.span
                    key="intro-hint"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="text-[11px] text-zinc-500"
                  >
                    {mobileFocused
                      ? "Type softly · punctuation glides automatically"
                      : "Start typing · casing & punctuation glide automatically"}
                  </motion.span>
                ) : null}
              </AnimatePresence>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
