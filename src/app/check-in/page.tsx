"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { RotatingCalmText } from "@/components/RotatingCalmText";
import { radialGlow } from "@/lib/glow";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Feather,
  Flower2,
  Loader2,
  MessageCircleHeart,
  Mic,
  PenLine,
  Shuffle,
  Sparkles,
  Trash2,
  Wind,
} from "lucide-react";
import {
  CONTEXT_TAG_OPTIONS,
  FEELING_WORD_PALETTE,
  type BodyTensionPoint,
  type CheckInRecord,
  type ProsodyMetrics,
  type SoftSpotRecord,
  type SoftSpotStage,
} from "@/types/mirror";
import { DraftRestoredPill } from "@/components/DraftRestoredPill";
import { LinguisticScoreCard } from "@/components/LinguisticScoreCard";
import { PatternStatusGlyph } from "@/components/PatternStatusGlyph";
import { MirrorSparkleIcon } from "@/components/SemanticIcons";
import { SpeakButton } from "@/components/SpeakButton";
import { TodayWaveTimeline } from "@/components/TodayWaveTimeline";

const PatternPicker = dynamic(
  () => import("@/components/PatternPicker").then((m) => m.PatternPicker),
  { ssr: false }
);
const SteadinessCheckModal = dynamic(
  () =>
    import("@/components/SteadinessCheckModal").then(
      (m) => m.SteadinessCheckModal
    ),
  { ssr: false }
);
import { getPersonalNames, subscribePersonalNames } from "@/lib/appSpace";
import { getWorkspacePrefs, subscribeWorkspacePrefs } from "@/lib/workspacePrefs";
import { audioSanctuary } from "@/lib/audioController";
import { formatLocalTime, getLocalDateKey, isTodayEntry } from "@/lib/dateUtils";
import { checkWarmReturnState } from "@/lib/gentlePresence";
import { readDraft, useAutoDraft } from "@/lib/draftStore";
import {
  handleActionModEnter,
  useSubmitShortcutLabel,
} from "@/lib/keyboardShortcuts";
import { sfx } from "@/lib/sfx";
import { showCalmToast } from "@/lib/toastStore";
import {
  isWebMode,
  webAddWin,
  webDeleteCheckIn,
  webDeleteWin,
  webListCheckIns,
  webListSoftSpots,
  webSaveCheckIn,
  webTouchSoftSpot,
} from "@/lib/webStore";

const BodyTensionMap = dynamic(
  () => import("@/components/BodyTensionMap").then((m) => m.BodyTensionMap),
  { ssr: false }
);
const BiometricHud = dynamic(
  () => import("@/components/BiometricHud").then((m) => m.BiometricHud),
  {
    ssr: false,
    loading: () => (
      <div className="h-72 rounded-3xl mirror-shimmer" />
    ),
  }
);
const MediaRecorderPanel = dynamic(
  () => import("@/components/MediaRecorderPanel").then((m) => m.MediaRecorderPanel),
  { ssr: false }
);

const FEELING_STATES = [
  { id: "still", label: "Calm", anxiety: 2, mood: 9 },
  { id: "steady", label: "Steady", anxiety: 4, mood: 7 },
  { id: "stirred", label: "Stirred", anxiety: 6, mood: 5 },
  { id: "heavy", label: "Heavy", anxiety: 7, mood: 4 },
  { id: "flooded", label: "Overwhelmed", anxiety: 9, mood: 2 },
] as const;

type TriChoice = "yes" | "partly" | "no";

const MICRO_PULSE_QUESTIONS = [
  { id: "grounded", prompt: "Did you stay grounded when stress came up today?" },
  { id: "plain", prompt: "Did you say what you meant kindly instead of holding it in?" },
  { id: "paused", prompt: "Did you pause for a breath before reacting?" },
] as const;

type ReflectionPromptMood = "unwind" | "untangle" | "notice" | "kindness";

const REFLECTION_MOODS: { id: ReflectionPromptMood; label: string }[] = [
  { id: "unwind", label: "Unwind" },
  { id: "untangle", label: "Untangle" },
  { id: "notice", label: "Notice" },
  { id: "kindness", label: "Self-kindness" },
];

const REFLECTION_PROMPTS: Record<ReflectionPromptMood, string[]> = {
  unwind: [
    "What moment from today is still echoing in your mind?",
    "If you could set one heavy thing down tonight, what would it be?",
    "What took the most energy out of you today - and what gave a little back?",
    "If you drop your shoulders and exhale right now, what do you notice?",
  ],
  untangle: [
    "Did something small sting more than you expected today? What might be underneath it?",
    "Is there something you wanted to say today, but held back?",
    "What story is your mind telling about a tense moment - and what's a gentler reading?",
    "Where did you feel the urge to defend yourself or pull away recently?",
  ],
  notice: [
    "What's one small moment today where you met yourself with patience?",
    "When did you feel most like yourself over the past couple of days?",
    "What boundary or pause are you quietly proud of trying lately?",
    "What do you genuinely need most over the next 24 hours?",
  ],
  kindness: [
    "If a close friend were carrying what you're carrying today, what would you tell them?",
    "What part of you is working overtime right now to keep you safe?",
    "What's one small thing you can forgive yourself for from this week?",
    "What would a slower, gentler version of tomorrow look like?",
  ],
};

function getHeavinessLabel(score: number): string {
  if (score <= 2) return "Light";
  if (score <= 4) return "Gentle";
  if (score <= 6) return "Stirred";
  if (score <= 8) return "Heavy";
  return "Overwhelming";
}

function getPulseWaveMeta(anxietyScore: number): { label: string; stage: SoftSpotStage } {
  if (anxietyScore <= 2) return { label: "Calm", stage: "softening" };
  if (anxietyScore <= 4) return { label: "Steady", stage: "softening" };
  if (anxietyScore <= 6) return { label: "Stirred", stage: "noticing" };
  if (anxietyScore <= 8) return { label: "Heavy", stage: "tender" };
  return { label: "Overwhelmed", stage: "tender" };
}

function openPauseGround() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("lovemyself:open-pause"));
  }
}

function getTimeOfDayGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

const STEP_EASE = [0.16, 1, 0.3, 1] as const;

const stepVariants = {
  enter: (direction: number) => ({
    opacity: 0,
    y: direction >= 0 ? 12 : -10,
  }),
  center: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.34, ease: STEP_EASE },
  },
  exit: (direction: number) => ({
    opacity: 0,
    y: direction >= 0 ? -8 : 10,
    transition: { duration: 0.22, ease: STEP_EASE },
  }),
};

function DailyContent() {
  const searchParams = useSearchParams();
  const submitShortcut = useSubmitShortcutLabel();
  const initialMode = searchParams.get("mode") === "biometric" ? "biometric" : "pulse";

  const [mode, setMode] = useState<"pulse" | "biometric">(initialMode);
  const [entryDate, setEntryDate] = useState(() => getLocalDateKey());

  // Mode A: Guided Step-by-Step 20s Daily Pulse state
  // 0 = calming arrival intro, 1 = feeling, 2..4 = 3 reflections, 5 = optional note & context
  const [pulseStep, setPulseStep] = useState(0);
  const [steadinessOpen, setSteadinessOpen] = useState(false);
  const [stepDirection, setStepDirection] = useState(1);
  const [greeting, setGreeting] = useState("Take a quiet breath");
  const [isWarmReturn, setIsWarmReturn] = useState(false);
  const [feelingId, setFeelingId] = useState<
    (typeof FEELING_STATES)[number]["id"] | null
  >(null);
  const [feelingWords, setFeelingWords] = useState<string[]>([]);
  const [pulseAnswers, setPulseAnswers] = useState<
    Partial<Record<string, TriChoice>>
  >({});
  const [quickNote, setQuickNote] = useState("");
  const [contextTags, setContextTags] = useState<string[]>([]);
  const [softSpots, setSoftSpots] = useState<SoftSpotRecord[]>([]);
  const [visitedSoftSpotIds, setVisitedSoftSpotIds] = useState<string[]>([]);
  const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Mode B: My Reflection state (defaults to calm writing; camera & voice are 1-tap opt-ins)
  const [diveCaptureMode, setDiveCaptureMode] = useState<"camera" | "voice" | "write">("write");
  const [promptMood, setPromptMood] = useState<ReflectionPromptMood>("unwind");
  const [promptIdx, setPromptIdx] = useState(0);
  const [anxietyScore, setAnxietyScore] = useState(5);
  const [tensionMap, setTensionMap] = useState<BodyTensionPoint[]>([]);
  const [showBodyMap, setShowBodyMap] = useState(false);
  const [journalText, setJournalText] = useState("");
  const [mediaBlob, setMediaBlob] = useState<Blob | null>(null);
  const [mediaType, setMediaType] = useState<"audio" | "video" | null>(null);
  const [prosody, setProsody] = useState<ProsodyMetrics | null>(null);
  const [quietSyncCaption, setQuietSyncCaption] = useState<string | null>(null);

  // Shared persistence & recent history
  const [saving, setSaving] = useState(false);
  const [reflectingId, setReflectingId] = useState<string | null>(null);
  const [savedRecord, setSavedRecord] = useState<CheckInRecord | null>(null);
  const [savedSourceMode, setSavedSourceMode] = useState<"pulse" | "biometric">("pulse");
  const [savedPulseSummary, setSavedPulseSummary] = useState<{
    feelingLabel: string;
    quietWins: string[];
    patternTitles: string[];
    customNote: string;
    feelingWords: string[];
  } | null>(null);
  const [savedAsWin, setSavedAsWin] = useState(false);
  const [showLanguageNotes, setShowLanguageNotes] = useState(false);
  const [transcriptionNote, setTranscriptionNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recentLogs, setRecentLogs] = useState<CheckInRecord[]>([]);
  const [showRecent, setShowRecent] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showScores, setShowScores] = useState(false);
  const [expandedAnalysisIds, setExpandedAnalysisIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setShowScores(getWorkspacePrefs().showScores);
    return subscribeWorkspacePrefs(() => {
      setShowScores(getWorkspacePrefs().showScores);
    });
  }, []);

  const checkInDraft = useAutoDraft(
    "today_checkin_draft",
    {
      mode,
      pulseStep,
      feelingId,
      feelingWords,
      pulseAnswers,
      quickNote,
      contextTags,
      visitedSoftSpotIds,
      diveCaptureMode,
      promptMood,
      promptIdx,
      anxietyScore,
      tensionMap,
      journalText,
    },
    {
      enabled: !savedRecord,
      isEmpty: (d) =>
        d.pulseStep <= 1 &&
        !d.quickNote.trim() &&
        !d.journalText.trim() &&
        d.feelingWords.length === 0 &&
        d.contextTags.length === 0 &&
        d.visitedSoftSpotIds.length === 0 &&
        d.tensionMap.length === 0,
    }
  );

  // Restore any in-progress Pulse or Reflection draft cleanly on mount
  useEffect(() => {
    const saved = readDraft<{
      mode?: "pulse" | "biometric";
      pulseStep?: number;
      feelingId?: typeof feelingId;
      feelingWords?: string[];
      pulseAnswers?: typeof pulseAnswers;
      quickNote?: string;
      contextTags?: string[];
      visitedSoftSpotIds?: string[];
      diveCaptureMode?: "camera" | "voice" | "write";
      promptMood?: ReflectionPromptMood;
      promptIdx?: number;
      anxietyScore?: number;
      tensionMap?: BodyTensionPoint[];
      journalText?: string;
    }>("today_checkin_draft");

    if (saved?.data) {
      const d = saved.data;
      const hasWork = Boolean(
        (d.pulseStep && d.pulseStep > 1) ||
          d.quickNote?.trim() ||
          d.journalText?.trim() ||
          (d.feelingWords && d.feelingWords.length > 0) ||
          (d.contextTags && d.contextTags.length > 0) ||
          (d.visitedSoftSpotIds && d.visitedSoftSpotIds.length > 0) ||
          (d.tensionMap && d.tensionMap.length > 0)
      );
      if (hasWork) {
        if (d.mode === "pulse" || d.mode === "biometric") setMode(d.mode);
        if (typeof d.pulseStep === "number") setPulseStep(d.pulseStep);
        if (d.feelingId) setFeelingId(d.feelingId);
        if (Array.isArray(d.feelingWords)) setFeelingWords(d.feelingWords);
        if (d.pulseAnswers) setPulseAnswers(d.pulseAnswers);
        if (typeof d.quickNote === "string") setQuickNote(d.quickNote);
        if (Array.isArray(d.contextTags)) setContextTags(d.contextTags);
        if (Array.isArray(d.visitedSoftSpotIds)) setVisitedSoftSpotIds(d.visitedSoftSpotIds);
        if (d.diveCaptureMode) setDiveCaptureMode(d.diveCaptureMode);
        if (d.promptMood) setPromptMood(d.promptMood);
        if (typeof d.promptIdx === "number") setPromptIdx(d.promptIdx);
        if (typeof d.anxietyScore === "number") setAnxietyScore(d.anxietyScore);
        if (Array.isArray(d.tensionMap)) setTensionMap(d.tensionMap);
        if (typeof d.journalText === "string") setJournalText(d.journalText);
        checkInDraft.markHydrated(saved.updatedAt);
      } else {
        checkInDraft.markHydrated(null);
      }
    } else {
      checkInDraft.markHydrated(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clearCheckInDraft = () => {
    checkInDraft.clearNow();
    setPulseStep(1);
    setFeelingWords([]);
    setQuickNote("");
    setContextTags([]);
    setVisitedSoftSpotIds([]);
    setJournalText("");
    setTensionMap([]);
    setAnxietyScore(5);
    sfx.tick(440);
  };

  useEffect(() => {
    setIsWarmReturn(checkWarmReturnState());
  }, []);

  const todayPulses = recentLogs.filter((log) => isTodayEntry(log.entryDate));
  const todayWave = [...todayPulses].reverse();
  const latestTodayPulse = todayPulses[0] ?? null;
  const highStressToday =
    todayPulses.length >= 3 && (latestTodayPulse?.anxietyScore ?? 0) >= 6;
  const latestFeelsHeavy = (latestTodayPulse?.anxietyScore ?? 0) >= 7;

  const runDeferredReflection = async (checkInId: string) => {
    if (isWebMode()) return;
    setReflectingId(checkInId);
    try {
      const res = await fetch(`/api/check-ins/${checkInId}`, {
        method: "POST",
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.transcriptionNote) {
        setTranscriptionNote(data.transcriptionNote);
      }
      if (data.checkIn) {
        setSavedRecord((curr) =>
          curr && curr.id === checkInId ? data.checkIn : curr
        );
      }
      loadRecent();
    } catch {
      // non-fatal - check-in is already safely stored in SQLite
    } finally {
      setReflectingId((curr) => (curr === checkInId ? null : curr));
    }
  };

  const loadRecent = () => {
    if (isWebMode()) {
      setRecentLogs(webListCheckIns(20));
      return;
    }
    fetch("/api/check-ins?limit=20")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.checkIns) setRecentLogs(d.checkIns);
      })
      .catch(() => {});
  };

  useEffect(() => {
    const updateGreeting = (name: string) => {
      const base = getTimeOfDayGreeting();
      setGreeting(name ? `${base}, ${name}` : base);
    };
    updateGreeting(getPersonalNames().myName);
    const unsubNames = subscribePersonalNames((n) => updateGreeting(n.myName));

    loadRecent();
    if (isWebMode()) {
      setSoftSpots(webListSoftSpots());
    } else {
      fetch("/api/soft-spots")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.softSpots) setSoftSpots(d.softSpots);
        })
        .catch(() => {});
    }
    return () => {
      unsubNames();
      if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
      audioSanctuary.stopSpeaking();
    };
  }, []);

  useEffect(() => {
    if (mode !== "pulse" || savedRecord) {
      audioSanctuary.stopSpeaking();
      return;
    }
    // Wait until the step's exit + blur-to-clear entrance settles (~680ms) plus a calm eye-adjust beat
    const PULSE_VISUAL_SETTLE_MS = 950;
    if (pulseStep === 0) {
      // Quietly pre-synthesize Step 1 while the user breathes on the arrival screen
      audioSanctuary.prefetch("How do you feel right now?");
    } else if (pulseStep === 1) {
      audioSanctuary.speak("How do you feel right now?", { delayMs: PULSE_VISUAL_SETTLE_MS });
      audioSanctuary.prefetch(MICRO_PULSE_QUESTIONS[0].prompt);
    } else if (pulseStep >= 2 && pulseStep <= 4) {
      const q = MICRO_PULSE_QUESTIONS[pulseStep - 2];
      if (q) audioSanctuary.speak(q.prompt, { delayMs: PULSE_VISUAL_SETTLE_MS });
      const nextQ = MICRO_PULSE_QUESTIONS[pulseStep - 1];
      if (nextQ) {
        audioSanctuary.prefetch(nextQ.prompt);
      } else {
        audioSanctuary.prefetch("Anything else you'd like to leave here today?");
      }
    } else if (pulseStep === 5) {
      audioSanctuary.speak("Anything else you'd like to leave here today?", {
        delayMs: PULSE_VISUAL_SETTLE_MS,
      });
    }
  }, [mode, pulseStep, savedRecord]);

  const goToStep = (next: number) => {
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    setStepDirection(next >= pulseStep ? 1 : -1);
    setPulseStep(next);
  };

  const scheduleNextStep = (next: number, delayMs = 360) => {
    if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    advanceTimerRef.current = setTimeout(() => {
      setStepDirection(1);
      setPulseStep(next);
      advanceTimerRef.current = null;
    }, delayMs);
  };

  useEffect(() => {
    if (searchParams.get("mode") === "biometric") {
      setMode("biometric");
    }
  }, [searchParams]);

  const toggleTag = (id: string) => {
    sfx.tick(520);
    setContextTags((prev) =>
      prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id]
    );
  };

  const applySomaticSync = (snapshot: {
    calmness: number;
    browTension: number;
    jawBracing: number;
  }) => {
    const suggestedAnxiety = Math.max(
      1,
      Math.min(10, Math.round((100 - snapshot.calmness) / 10) + 1)
    );
    setAnxietyScore(suggestedAnxiety);
    setTensionMap((prev) => {
      const next = new Map(prev.map((p) => [p.region, p.intensity]));
      if (snapshot.browTension >= 28) {
        next.set("head", snapshot.browTension >= 60 ? 3 : snapshot.browTension >= 42 ? 2 : 1);
      }
      if (snapshot.jawBracing >= 28) {
        next.set("jaw", snapshot.jawBracing >= 60 ? 3 : snapshot.jawBracing >= 42 ? 2 : 1);
      }
      return [...next.entries()].map(([region, intensity]) => ({ region, intensity }));
    });
    setQuietSyncCaption(`Synced from camera · Calm ${snapshot.calmness}%`);
  };

  const handleSavePulse = async () => {
    setSaving(true);
    setError(null);
    try {
      const state = FEELING_STATES.find((f) => f.id === feelingId) ?? FEELING_STATES[1];
      const wins: string[] = [];
      const frictions: string[] = [];
      if (pulseAnswers.grounded === "yes") wins.push("stayed grounded under stress");
      if (pulseAnswers.plain === "yes") wins.push("spoke plainly");
      if (pulseAnswers.paused === "yes") wins.push("paused before reacting");
      if (pulseAnswers.grounded === "no") frictions.push("felt ungrounded under stress");
      if (pulseAnswers.plain === "no") frictions.push("went quiet or hinted instead of saying it plainly");
      if (pulseAnswers.paused === "no") frictions.push("reacted quickly before pausing");

      const visitedNames = softSpots
        .filter((s) => visitedSoftSpotIds.includes(s.id))
        .map((s) => s.title);

      const triggerParts: string[] = [];
      if (frictions.length) triggerParts.push(`Daily pulse friction: ${frictions.join(", ")}`);
      if (visitedNames.length) triggerParts.push(`Patterns noticed: ${visitedNames.join("; ")}`);

      const feelingPrefix =
        feelingWords.length > 0
          ? `Feeling ${state.label.toLowerCase()} (${feelingWords.join(", ").toLowerCase()}).`
          : `Feeling ${state.label.toLowerCase()}.`;

      const payload = {
        entryDate,
        anxietyScore: state.anxiety,
        moodScore: state.mood,
        tensionMap: [],
        triggerText: triggerParts.join(" · "),
        underlyingFear: "",
        restraintWin: wins.length ? `Daily pulse: ${wins.join(", ")}.` : "",
        journalText:
          quickNote.trim() ||
          `${feelingPrefix} ${wins.length ? `Wins: ${wins.join(", ")}.` : ""} ${frictions.length ? `Edges: ${frictions.join(", ")}.` : ""}`.trim(),
        contextTags,
        feelingWords,
        linkedMarkerIds: [],
      };

      const quietWinChips: string[] = [];
      if (pulseAnswers.grounded === "yes") quietWinChips.push("Stayed grounded");
      if (pulseAnswers.plain === "yes") quietWinChips.push("Spoke plainly");
      if (pulseAnswers.paused === "yes") quietWinChips.push("Paused before reacting");

      const pulseMeta = {
        feelingLabel: state.label,
        quietWins: quietWinChips,
        patternTitles: visitedNames,
        customNote: quickNote.trim(),
        feelingWords: [...feelingWords],
      };

      if (isWebMode()) {
        const saved = webSaveCheckIn(payload);
        for (const spotId of visitedSoftSpotIds) {
          webTouchSoftSpot(spotId, "visited");
        }
        checkInDraft.clearNow();
        sfx.chime();
        setSavedSourceMode("pulse");
        setSavedPulseSummary(pulseMeta);
        setSavedAsWin(false);
        setShowLanguageNotes(false);
        setSavedRecord(saved);
        loadRecent();
        return;
      }

      // Optimistic 0ms transition to the Saved confirmation & Today's wave
      const tempId = `temp-pulse-${Date.now()}`;
      const nowIso = new Date().toISOString();
      const optimisticRecord: CheckInRecord = {
        id: tempId,
        entryDate: payload.entryDate,
        createdAt: nowIso,
        updatedAt: nowIso,
        anxietyScore: payload.anxietyScore,
        moodScore: payload.moodScore,
        tensionMap: [],
        triggerText: payload.triggerText,
        underlyingFear: "",
        restraintWin: payload.restraintWin,
        journalText: payload.journalText,
        contextTags: payload.contextTags,
        feelingWords: payload.feelingWords,
        linkedMarkerIds: [],
        mediaPath: null,
        mediaType: null,
        mediaDurationSec: null,
        transcript: null,
        transcriptSource: "none",
        prosody: null,
        isDemo: false,
        analysis: null,
      };
      const prevLogs = recentLogs;
      const spotIdsToTouch = [...visitedSoftSpotIds];

      sfx.chime();
      setSavedSourceMode("pulse");
      setSavedPulseSummary(pulseMeta);
      setSavedAsWin(false);
      setShowLanguageNotes(false);
      setSavedRecord(optimisticRecord);
      setRecentLogs((prev) => [optimisticRecord, ...prev]);

      const res = await fetch("/api/check-ins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setSavedRecord(null);
        setRecentLogs(prevLogs);
        throw new Error(data.error || "Could not save pulse");
      }

      checkInDraft.clearNow();
      setSavedRecord((curr) => (curr?.id === tempId ? data.checkIn : curr));
      setRecentLogs((prev) =>
        prev.map((item) => (item.id === tempId ? data.checkIn : item))
      );

      if (spotIdsToTouch.length > 0) {
        void Promise.all(
          spotIdsToTouch.map((spotId) =>
            fetch(`/api/soft-spots/${spotId}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "visited" }),
            }).catch(() => {})
          )
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveDeepDive = async () => {
    setSaving(true);
    setError(null);
    try {
      const payload = {
        entryDate,
        anxietyScore,
        moodScore: Math.max(1, Math.min(10, 11 - anxietyScore)),
        tensionMap,
        triggerText: "",
        underlyingFear: "",
        restraintWin: "",
        journalText,
        contextTags,
        linkedMarkerIds: [],
        prosody,
        mediaType,
        mediaDurationSec: prosody?.durationSec ?? null,
      };

      if (isWebMode()) {
        const saved = webSaveCheckIn(payload);
        checkInDraft.clearNow();
        sfx.chime();
        setSavedSourceMode("biometric");
        setSavedPulseSummary(null);
        setShowLanguageNotes(true);
        setSavedRecord(saved);
        setTranscriptionNote(
          mediaBlob
            ? "Face & vocal metrics were saved privately on your device (local audio transcription is available in the Mac app)."
            : null
        );
        loadRecent();
        return;
      }

      let res: Response;
      if (mediaBlob) {
        const fd = new FormData();
        fd.append("payload", JSON.stringify(payload));
        fd.append("media", mediaBlob, "deep-dive.webm");
        res = await fetch("/api/check-ins", { method: "POST", body: fd });
      } else {
        res = await fetch("/api/check-ins", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      }

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save reflection");

      checkInDraft.clearNow();
      sfx.chime();
      setSavedSourceMode("biometric");
      setSavedPulseSummary(null);
      setShowLanguageNotes(true);
      setSavedRecord(data.checkIn);
      setTranscriptionNote(null);
      loadRecent();

      // Defer heavy whisper.cpp transcription & Ollama parsing in the background
      // so the user gets immediate "Saved privately" feedback without waiting.
      if (data.checkIn?.id && (mediaBlob || journalText.trim().length > 20)) {
        void runDeferredReflection(data.checkIn.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const deleteLog = async (id: string) => {
    sfx.tick(320);
    if (isWebMode()) {
      webDeleteCheckIn(id);
      loadRecent();
      return;
    }
    const snapshot = recentLogs;
    setRecentLogs((prev) => prev.filter((item) => item.id !== id));
    try {
      const res = await fetch(`/api/check-ins/${id}`, { method: "DELETE" });
      if (!res.ok) {
        setRecentLogs(snapshot);
      }
    } catch {
      setRecentLogs(snapshot);
    }
  };

  const handleKeepPulseWin = async () => {
    if (!savedPulseSummary || savedPulseSummary.quietWins.length === 0 || savedAsWin) return;
    const winTitle = savedPulseSummary.quietWins.join(" & ");
    const winNote =
      savedPulseSummary.customNote ||
      `Noticed during a ${savedPulseSummary.feelingLabel.toLowerCase()} check-in.`;

    sfx.chime();
    setSavedAsWin(true);

    let createdId: string | null = null;

    if (isWebMode()) {
      const res = webAddWin({ title: winTitle, note: winNote, sticker: "sprout" });
      createdId = res.win.id;
    } else {
      try {
        const res = await fetch("/api/wins", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: winTitle,
            note: winNote,
            sticker: "sprout",
          }),
        });
        if (!res.ok) {
          setSavedAsWin(false);
          return;
        }
        const data = (await res.json()) as { win?: { id?: string } };
        createdId = data.win?.id ?? null;
      } catch {
        setSavedAsWin(false);
        return;
      }
    }

    showCalmToast({
      message: "Saved to Small Wins",
      tone: "sage",
      link: { label: "View", href: "/wins" },
      undo: createdId
        ? {
            onUndo: async () => {
              if (isWebMode()) {
                webDeleteWin(createdId!);
              } else {
                await fetch(`/api/wins/${encodeURIComponent(createdId!)}`, {
                  method: "DELETE",
                });
              }
              setSavedAsWin(false);
            },
          }
        : undefined,
    });
  };

  const reset = () => {
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    setSavedRecord(null);
    setSavedPulseSummary(null);
    setSavedAsWin(false);
    setShowLanguageNotes(false);
    setTranscriptionNote(null);
    setPulseStep(1);
    setStepDirection(1);
    setFeelingId(null);
    setFeelingWords([]);
    setPulseAnswers({});
    setQuickNote("");
    setJournalText("");
    setMediaBlob(null);
    setMediaType(null);
    setProsody(null);
    setTensionMap([]);
    setContextTags([]);
    setVisitedSoftSpotIds([]);
    setQuietSyncCaption(null);
  };

  if (savedRecord) {
    const isReflectingThis = reflectingId === savedRecord.id;
    const hasOllamaReflection = Boolean(
      savedRecord.analysis?.engine?.startsWith("ollama:")
    );
    const waveMeta = getPulseWaveMeta(savedRecord.anxietyScore);
    const isHeavy = savedRecord.anxietyScore >= 7;
    const isStirred = savedRecord.anxietyScore >= 5 && savedRecord.anxietyScore < 7;

    const haloGlowGradient =
      waveMeta.stage === "softening"
        ? radialGlow("153,167,141", 0.32)
        : waveMeta.stage === "noticing"
          ? radialGlow("194,168,136", 0.32)
          : radialGlow("194,142,128", 0.32);
    const haloRing =
      waveMeta.stage === "softening"
        ? "border-emerald-400/35 bg-emerald-400/12"
        : waveMeta.stage === "noticing"
          ? "border-amber-400/35 bg-amber-400/12"
          : "border-rose-400/35 bg-rose-400/12";

    const warmTitle = isHeavy
      ? "You don't have to carry it all at once."
      : isStirred
        ? "Noted. Glad you checked in."
        : "Held safely. You're in a steady place.";

    const hasUserNamedChips = Boolean(
      savedPulseSummary &&
        (savedPulseSummary.feelingWords.length > 0 ||
          savedPulseSummary.quietWins.length > 0 ||
          savedPulseSummary.patternTitles.length > 0 ||
          savedPulseSummary.customNote.length > 0)
    );

    const hasPatternNoticed = Boolean(
      savedPulseSummary && savedPulseSummary.patternTitles.length > 0
    );
    const hasQuietWins = Boolean(
      savedPulseSummary && savedPulseSummary.quietWins.length > 0
    );
    const shouldShowAnalysisCard =
      Boolean(savedRecord.analysis) &&
      (savedSourceMode === "biometric" || hasOllamaReflection || showLanguageNotes);

    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: STEP_EASE }}
        className="max-w-xl mx-auto space-y-5 sm:space-y-8 py-2 sm:py-6"
      >
        {/* 1. Emotion-Matched Breathing Halo + Warm Human Acknowledgment */}
        <div className="flex flex-col items-center text-center space-y-3 sm:space-y-4">
          <div className="relative flex h-24 w-24 sm:h-28 sm:w-28 items-center justify-center shrink-0">
            <motion.div
              aria-hidden
              animate={{ scale: [0.94, 1.04, 0.94], opacity: [0.45, 0.85, 0.45] }}
              transition={{ duration: 4.8, repeat: Infinity, ease: "easeInOut" }}
              style={{ background: haloGlowGradient }}
              className="pointer-events-none absolute -inset-3 rounded-full"
            />
            <div
              className={`relative flex h-14 w-14 items-center justify-center rounded-full border ${haloRing}`}
            >
              <PatternStatusGlyph
                stage={waveMeta.stage}
                className="h-7 w-7"
                showTooltip={false}
              />
            </div>
          </div>

          <div className="space-y-1.5 max-w-md">
            <h1 className="font-serif-soft text-2xl sm:text-3xl text-zinc-50 leading-snug">
              {warmTitle}
            </h1>
            <p className="text-xs text-zinc-400">
              Saved privately on your device.
            </p>
            {transcriptionNote && (
              <p className="text-xs text-amber-300/80 pt-1">{transcriptionNote}</p>
            )}
          </div>
        </div>

        {/* 2. Visual Centerpiece: Today's Wave Timeline + Quiet Chips of What You Named */}
        {(todayWave.length > 0 || hasUserNamedChips) && (
          <div className="mirror-card rounded-3xl p-4 sm:p-6 space-y-4 sm:space-y-5">
            {todayWave.length > 0 && (
              <TodayWaveTimeline entries={todayWave} showCount />
            )}

            {hasUserNamedChips && savedPulseSummary && (
              <div
                className={`space-y-3.5 ${
                  todayWave.length > 0
                    ? "border-t border-[var(--border-subtle)] pt-4"
                    : ""
                }`}
              >
                {savedPulseSummary.customNote && (
                  <p className="font-serif-soft text-base italic text-zinc-200 text-center leading-relaxed px-2">
                    &ldquo;{savedPulseSummary.customNote}&rdquo;
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-center gap-2">
                  {savedPulseSummary.feelingWords.map((word) => (
                    <span
                      key={word}
                      className="rounded-full border border-[var(--border-subtle)] bg-white/[0.03] px-3 py-1 text-xs text-zinc-300"
                    >
                      {word}
                    </span>
                  ))}

                  {savedPulseSummary.quietWins.map((win) => (
                    <span
                      key={win}
                      className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-200"
                    >
                      <Check className="h-3 w-3 text-emerald-300" />
                      {win}
                    </span>
                  ))}

                  {savedPulseSummary.patternTitles.map((pattern) => (
                    <span
                      key={pattern}
                      className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/25 bg-amber-500/10 px-3 py-1 text-xs text-amber-200/90"
                    >
                      <Feather className="h-3 w-3 text-amber-300/80" />
                      {pattern}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* 3. Contextual Gentle Next Steps */}
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          {isHeavy ? (
            <>
              <button
                type="button"
                onClick={openPauseGround}
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/90 text-zinc-950 hover:bg-emerald-300 px-5 py-2.5 text-xs font-medium transition cursor-pointer"
              >
                <Wind className="h-3.5 w-3.5" />
                Take a Breath (60s)
              </button>
              <Link
                href="/"
                onClick={() => sfx.tick(500)}
                className="rounded-full border border-[var(--border-strong)] px-5 py-2.5 text-xs text-zinc-200 hover:bg-white/[0.05] transition"
              >
                Back to Summary
              </Link>
            </>
          ) : (
            <>
              <Link
                href="/"
                onClick={() => sfx.tick(500)}
                className="rounded-full bg-zinc-100 text-zinc-950 px-5 py-2.5 text-xs font-medium hover:bg-white transition"
              >
                Back to Summary
              </Link>

              {isStirred || hasPatternNoticed ? (
                <Link
                  href="/talk"
                  onClick={() => sfx.tick(520)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] px-4 py-2.5 text-xs text-zinc-200 hover:bg-white/[0.05] transition"
                >
                  <MessageCircleHeart className="h-3.5 w-3.5 text-emerald-300/90" />
                  Talk it through
                </Link>
              ) : hasQuietWins ? (
                <button
                  type="button"
                  onClick={() => void handleKeepPulseWin()}
                  disabled={savedAsWin}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2.5 text-xs transition ${
                    savedAsWin
                      ? "border-emerald-400/30 bg-emerald-500/12 text-emerald-200 cursor-default"
                      : "border-[var(--border-strong)] text-zinc-200 hover:bg-white/[0.05] cursor-pointer"
                  }`}
                >
                  {savedAsWin ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-300" />
                      Kept in Small Wins
                    </>
                  ) : (
                    <>
                      <Flower2 className="h-3.5 w-3.5 text-amber-300/90" />
                      Keep as a Small Win
                    </>
                  )}
                </button>
              ) : (
                <Link
                  href="/practice"
                  onClick={() => sfx.tick(500)}
                  className="rounded-full border border-[var(--border-strong)] px-4 py-2.5 text-xs text-zinc-200 hover:bg-white/[0.05] transition"
                >
                  Try a 1-min Practice
                </Link>
              )}
            </>
          )}

          <button
            type="button"
            onClick={reset}
            className="px-3 py-2 text-xs text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
          >
            Check in again
          </button>
        </div>

        {/* Media / Biometric Recording Details (My Reflection) */}
        {(savedRecord.mediaPath || savedRecord.transcript || savedRecord.prosody) && (
          <div className="space-y-3 border-t border-[var(--border-subtle)] pt-6">
            {savedRecord.prosody && (
              <div className="flex flex-wrap gap-3 text-[11px] font-mono text-zinc-400">
                {savedRecord.prosody.calmnessIndex !== undefined && (
                  <span>Calm {savedRecord.prosody.calmnessIndex}%</span>
                )}
                {savedRecord.prosody.browTensionAvg !== undefined && (
                  <span>
                    Brow {savedRecord.prosody.browTensionAvg}% · Jaw{" "}
                    {savedRecord.prosody.jawBracingAvg ?? 0}%
                  </span>
                )}
                {savedRecord.prosody.gazeStabilityIndex !== undefined && (
                  <span>Gaze {savedRecord.prosody.gazeStabilityIndex}%</span>
                )}
                <span>{savedRecord.prosody.speechRateWpm} WPM</span>
              </div>
            )}
            {savedRecord.transcript && (
              <p className="text-sm text-zinc-300 leading-relaxed italic border-l border-white/15 pl-4">
                &ldquo;{savedRecord.transcript}&rdquo;
              </p>
            )}
            {savedRecord.mediaPath &&
              (savedRecord.mediaType === "video" ? (
                <video
                  src={`/api/media/${savedRecord.mediaPath}`}
                  controls
                  className="w-full max-h-64 rounded-xl bg-black"
                />
              ) : (
                <audio
                  src={`/api/media/${savedRecord.mediaPath}`}
                  controls
                  className="w-full h-9"
                />
              ))}
          </div>
        )}

        {/* 4. Optional Deeper Reflection Footer (Tucked away on quick Pulses; expanded for My Reflection or Local AI) */}
        {shouldShowAnalysisCard && savedRecord.analysis && (
          <LinguisticScoreCard analysis={savedRecord.analysis} />
        )}

        {!isWebMode() && isReflectingThis && (
          <div className="flex justify-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-white/[0.03] px-3.5 py-1.5 text-xs text-zinc-400">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400 shrink-0" />
              <RotatingCalmText
                phrases={
                  savedRecord.mediaPath && !savedRecord.transcript
                    ? [
                        "Listening back quietly in the background...",
                        "Noticing the feeling beneath what you shared...",
                        "Finding a steady reflection - feel free to leave anytime",
                      ]
                    : [
                        "Sitting with what you shared...",
                        "Noticing the feeling beneath it...",
                        "Finding a steady reflection - feel free to leave anytime",
                      ]
                }
              />
            </div>
          </div>
        )}

        {savedSourceMode === "pulse" && !hasOllamaReflection && !isReflectingThis && (
          <div className="flex flex-wrap items-center justify-center gap-4 border-t border-[var(--border-subtle)] pt-5">
            {!isWebMode() && !savedRecord.id.startsWith("temp-") && (
              <button
                type="button"
                onClick={() => {
                  sfx.tick(560);
                  void runDeferredReflection(savedRecord.id);
                }}
                className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5 text-emerald-400/90" />
                Reflect deeper with local AI
              </button>
            )}
            {savedPulseSummary?.customNote && savedRecord.analysis && (
              <button
                type="button"
                onClick={() => {
                  sfx.tick(480);
                  setShowLanguageNotes((v) => !v);
                }}
                className="text-xs text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
              >
                {showLanguageNotes ? "Hide language notes" : "See language notes"}
              </button>
            )}
          </div>
        )}
      </motion.div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-5 sm:space-y-9">
      {/* Header + Clean 2-Mode Switcher */}
      <div className="flex items-center justify-between gap-2 sm:gap-4">
        <div className="inline-flex items-center gap-1 rounded-full border border-white/[0.07] bg-white/[0.02] p-1 text-xs">
          <button
            type="button"
            onClick={() => {
              setMode("pulse");
              sfx.tick(520);
            }}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 sm:px-4 py-1.5 font-medium transition cursor-pointer whitespace-nowrap ${
              mode === "pulse"
                ? "bg-zinc-100 text-zinc-950"
                : "text-zinc-400 hover:text-zinc-100"
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            <span className="sm:hidden">Pulse</span>
            <span className="hidden sm:inline">Pulse · 20s</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("biometric");
              sfx.tick(580);
            }}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 sm:px-4 py-1.5 font-medium transition cursor-pointer whitespace-nowrap ${
              mode === "biometric"
                ? "bg-zinc-100 text-zinc-950"
                : "text-zinc-400 hover:text-zinc-100"
            }`}
          >
            <MirrorSparkleIcon className="h-3.5 w-3.5" />
            Mirror
          </button>
        </div>

        {showDatePicker ? (
          <input
            type="date"
            value={entryDate}
            onChange={(e) => {
              setEntryDate(e.target.value);
              setShowDatePicker(false);
            }}
            onBlur={() => setShowDatePicker(false)}
            autoFocus
            className="rounded-full border border-white/[0.12] bg-white/[0.03] px-2.5 sm:px-3 py-1 text-[11px] font-mono text-zinc-200 focus:outline-none focus:border-white/25 shrink-0"
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              sfx.tick(500);
              setShowDatePicker(true);
            }}
            title="Change entry date"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.07] bg-transparent hover:border-white/15 hover:text-zinc-200 px-3 py-1 text-xs text-zinc-400 transition cursor-pointer shrink-0"
          >
            <Calendar className="h-3 w-3 opacity-75" />
            <span>
              {entryDate === getLocalDateKey()
                ? "Today"
                : (() => {
                    const p = entryDate.split("-").map(Number);
                    if (p.length === 3 && p.every(Number.isFinite)) {
                      return new Date(p[0], p[1] - 1, p[2]).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                      });
                    }
                    return entryDate;
                  })()}
            </span>
          </button>
        )}
      </div>

      {checkInDraft.restoredAt && (
        <div className="flex justify-center">
          <DraftRestoredPill
            restoredAt={checkInDraft.restoredAt}
            label={
              mode === "biometric"
                ? "Mirror draft restored"
                : "Pulse progress restored"
            }
            onDiscard={clearCheckInDraft}
          />
        </div>
      )}

      <AnimatePresence mode="wait">
        {/* ==================== MODE A: STEP-BY-STEP 20s DAILY PULSE ==================== */}
        {mode === "pulse" ? (
          <motion.div
            key="pulse"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.28, ease: STEP_EASE }}
            className="space-y-6"
          >
            {/* Quiet Progress Dots (Steps 1-5) */}
            {pulseStep > 0 && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: STEP_EASE }}
                className="flex items-center justify-center gap-2 pt-1"
                aria-label={`Step ${pulseStep} of 5`}
              >
                {[1, 2, 3, 4, 5].map((dot) => {
                  const isActive = pulseStep === dot;
                  const isDone = pulseStep > dot;
                  return (
                    <button
                      key={dot}
                      type="button"
                      onClick={() => {
                        if (dot < pulseStep) {
                          sfx.tick(460);
                          goToStep(dot);
                        }
                      }}
                      disabled={dot >= pulseStep}
                      aria-label={`Step ${dot}`}
                      className={`h-1.5 rounded-full transition-[width,background-color] duration-300 ${
                        isActive
                          ? "w-7 bg-zinc-200"
                          : isDone
                            ? "w-2 bg-emerald-400/75 hover:bg-emerald-300 cursor-pointer"
                            : "w-1.5 bg-white/[0.12]"
                      }`}
                    />
                  );
                })}
              </motion.div>
            )}

            {/* Centered Calming Step Stage */}
            <div className="min-h-0 sm:min-h-[370px] flex flex-col justify-center py-1 sm:py-4">
              <AnimatePresence mode="wait" custom={stepDirection}>
                {/* STEP 0: CALMING BREATHING ARRIVAL INTRO */}
                {pulseStep === 0 && (
                  <motion.div
                    key="step-0"
                    custom={stepDirection}
                    variants={stepVariants}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    className="flex flex-col items-center text-center space-y-3.5 sm:space-y-7 py-1 sm:py-6"
                  >
                    {/* Softly Breathing Halo Orb (self-contained so radial glow never clips) */}
                    <div className="relative flex h-24 w-24 sm:h-28 sm:w-28 items-center justify-center shrink-0">
                      <motion.div
                        aria-hidden
                        animate={{
                          scale: [0.94, 1.04, 0.94],
                          opacity: [0.45, 0.85, 0.45],
                        }}
                        transition={{
                          duration: 4.8,
                          repeat: Infinity,
                          ease: "easeInOut",
                        }}
                        style={{
                          background: radialGlow("153,167,141", 0.32),
                        }}
                        className="pointer-events-none absolute -inset-3 rounded-full"
                      />
                      <motion.div
                        aria-hidden
                        animate={{
                          scale: [1, 1.07, 1],
                          opacity: [0.55, 0.9, 0.55],
                        }}
                        transition={{
                          duration: 4.8,
                          repeat: Infinity,
                          ease: "easeInOut",
                        }}
                        className="h-14 w-14 rounded-full border border-emerald-400/35 bg-emerald-400/12 flex items-center justify-center"
                      >
                        {latestTodayPulse ? (
                          <Check className="h-5 w-5 text-emerald-300" />
                        ) : (
                          <div className="h-3.5 w-3.5 rounded-full bg-emerald-300/85" />
                        )}
                      </motion.div>
                    </div>

                    <div className="space-y-2.5 max-w-md">
                      {latestTodayPulse ? (
                        <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-200">
                          <Check className="h-3.5 w-3.5 text-emerald-300" />
                          {todayPulses.length === 1
                            ? "1 check-in today"
                            : `${todayPulses.length} check-ins today`}{" "}
                          ·{" "}
                          {showScores
                            ? `Steadiness ${latestTodayPulse.moodScore ?? "-"}/10`
                            : getPulseWaveMeta(latestTodayPulse.anxietyScore).label}
                        </div>
                      ) : (
                        <div className="text-xs uppercase tracking-[0.16em] text-zinc-500">
                          Pulse · 20 seconds
                        </div>
                      )}
                      <h1 className="text-2xl sm:text-4xl text-zinc-50 leading-tight">
                        {greeting}.
                      </h1>
                      <p className="text-sm text-zinc-400 leading-relaxed">
                        {highStressToday
                          ? "You've checked in a few times while things feel heavy. You can log another pulse anytime, or pause for a 60-second breath."
                          : latestTodayPulse
                            ? "Check in as often as you need today. Watching how your mood moves helps remind you that hard waves pass."
                            : isWarmReturn
                              ? "Good to see you again. No catching up needed - a couple of quiet taps to notice how you feel right now."
                              : "Take one slow breath. Save in two quick taps, or linger a little longer whenever you'd like."}
                      </p>
                    </div>

                    {/* Today's Wave Timeline - shows how feelings rose & settled across the day */}
                    {todayWave.length > 0 && (
                      <div className="w-full max-w-lg rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] px-4 py-3.5">
                        <TodayWaveTimeline entries={todayWave} showCount={false} compact />
                      </div>
                    )}

                    <div className="flex flex-col items-center gap-3 pt-1">
                      <div className="flex flex-wrap items-center justify-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            sfx.tick(520);
                            goToStep(1);
                          }}
                          className={
                            latestTodayPulse
                              ? "inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-white/[0.05] text-zinc-100 hover:bg-white/[0.09] px-6 py-2.5 text-sm font-medium transition cursor-pointer"
                              : "inline-flex items-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-7 py-3 text-sm font-medium transition cursor-pointer"
                          }
                        >
                          {latestTodayPulse ? "Check in again" : "Begin check-in"}
                          <ArrowRight className="h-4 w-4" />
                        </button>

                        {(highStressToday || latestFeelsHeavy) && (
                          <button
                            type="button"
                            onClick={openPauseGround}
                            className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/12 hover:bg-emerald-500/20 px-5 py-2.5 text-sm font-medium text-emerald-200 transition cursor-pointer"
                          >
                            <Wind className="h-4 w-4" />
                            Take a Breath (60s)
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setMode("biometric");
                          sfx.tick(540);
                        }}
                        className="text-xs text-zinc-500 hover:text-zinc-200 transition cursor-pointer pt-1"
                      >
                        Or open Mirror (camera, voice, or writing) →
                      </button>
                    </div>
                  </motion.div>
                )}

                {/* STEP 1: GENERAL FEELING (5-CIRCLE SPECTRUM) */}
                {pulseStep === 1 && (
                  <motion.div
                    key="step-1"
                    custom={stepDirection}
                    variants={stepVariants}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    className="space-y-5 sm:space-y-8 text-center py-2 sm:py-4"
                  >
                    <div className="space-y-1.5 sm:space-y-2">
                      <div className="text-xs text-zinc-500">Quick Pulse · 2 taps</div>
                      <h1 className="text-2xl sm:text-4xl text-zinc-50 leading-tight">
                        How do you feel right now?
                      </h1>
                    </div>

                    <div className="space-y-3 sm:space-y-4">
                      <div className="flex items-center justify-center gap-3 sm:gap-6">
                        <span className="hidden sm:inline text-sm text-zinc-400 w-24 text-right select-none shrink-0">
                          Calm
                        </span>
                        <div className="flex items-center justify-center gap-3 sm:gap-5">
                          {FEELING_STATES.map((st, idx) => {
                            const active = feelingId === st.id;
                            const sizeClass =
                              idx === 0 || idx === 4
                                ? "h-12 w-12 sm:h-14 sm:w-14"
                                : idx === 1 || idx === 3
                                  ? "h-11 w-11"
                                  : "h-10 w-10";
                            const activeTone =
                              idx <= 1
                                ? "border-emerald-400 bg-emerald-400/85 scale-110"
                                : idx === 2
                                  ? "border-zinc-400 bg-zinc-400/75 scale-110"
                                  : idx === 3
                                    ? "border-amber-400 bg-amber-400/80 scale-110"
                                    : "border-rose-400 bg-rose-400/85 scale-110";
                            return (
                              <button
                                key={st.id}
                                type="button"
                                onClick={() => {
                                  if (feelingId !== st.id) {
                                    setFeelingId(st.id);
                                    setFeelingWords([]);
                                  }
                                  sfx.tick(460 + st.mood * 25);
                                }}
                                aria-label={st.label}
                                className={`rounded-full border-2 transition-[transform,border-color,background-color] duration-200 cursor-pointer flex items-center justify-center shrink-0 ${sizeClass} ${
                                  active
                                    ? activeTone
                                    : "border-[var(--border-strong)] bg-transparent hover:border-zinc-400 hover:scale-105"
                                }`}
                              >
                                {active && (
                                  <span className="h-2 w-2 rounded-full bg-[var(--bg-obsidian)]/60" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                        <span className="hidden sm:inline text-sm text-zinc-400 w-24 text-left select-none shrink-0">
                          Overwhelmed
                        </span>
                      </div>

                      {/* Mobile endpoint labels cleanly aligned beneath the 5 circles */}
                      <div className="flex sm:hidden items-center justify-between max-w-[292px] mx-auto text-xs text-zinc-400 select-none px-2">
                        <span>Calm</span>
                        <span>Overwhelmed</span>
                      </div>

                      <div className="h-5 text-sm text-zinc-300">
                        {feelingId
                          ? FEELING_STATES.find((f) => f.id === feelingId)?.label
                          : "Tap the circle that fits best"}
                      </div>

                      {/* Optional 1-tap emotional granularity words */}
                      <AnimatePresence>
                        {feelingId && (
                          <motion.div
                            key={feelingId}
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={{ duration: 0.24 }}
                            className="pt-3 space-y-2.5 max-w-md mx-auto"
                          >
                            <div className="text-xs text-zinc-500">
                              Want to name the flavor? (optional · up to 3)
                            </div>
                            <div className="flex flex-wrap items-center justify-center gap-2">
                              {FEELING_WORD_PALETTE[feelingId].map((word) => {
                                const picked = feelingWords.includes(word);
                                return (
                                  <button
                                    key={word}
                                    type="button"
                                    onClick={() => {
                                      sfx.tick(picked ? 450 : 570);
                                      setFeelingWords((prev) => {
                                        if (prev.includes(word)) {
                                          return prev.filter((w) => w !== word);
                                        }
                                        if (prev.length >= 3) {
                                          return [...prev.slice(1), word];
                                        }
                                        return [...prev, word];
                                      });
                                    }}
                                    className={`rounded-full px-3.5 py-1.5 text-xs border transition cursor-pointer ${
                                      picked
                                        ? "border-emerald-400/40 bg-emerald-500/14 text-emerald-200 font-medium"
                                        : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-300 hover:border-[var(--border-strong)] hover:text-zinc-100"
                                    }`}
                                  >
                                    {word}
                                  </button>
                                );
                              })}
                            </div>
                            {(feelingId === "heavy" || feelingId === "flooded") && (
                              <div className="pt-2 flex items-center justify-center">
                                <button
                                  type="button"
                                  onClick={openPauseGround}
                                  className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/10 hover:bg-emerald-500/18 px-3.5 py-1.5 text-xs text-emerald-200 transition cursor-pointer"
                                >
                                  <Wind className="h-3.5 w-3.5" />
                                  Need to settle first? Try 60s Take a Breath
                                </button>
                              </div>
                            )}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>

                    <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 max-w-md mx-auto pt-4">
                      {feelingId ? (
                        <>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={handleSavePulse}
                            className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-7 py-2.5 text-sm font-medium transition cursor-pointer disabled:opacity-60"
                          >
                            {saving ? (
                              <>
                                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving...
                              </>
                            ) : (
                              <>
                                Save Pulse
                                <Check className="h-4 w-4" />
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              sfx.tick(560);
                              goToStep(2);
                            }}
                            className="inline-flex w-full sm:w-auto items-center justify-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.03] hover:bg-white/[0.08] px-4 py-2.5 text-xs text-zinc-300 hover:text-zinc-100 transition cursor-pointer"
                          >
                            Go deeper (3 questions) <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </>
                      ) : null}
                    </div>
                  </motion.div>
                )}

                {/* STEPS 2, 3, 4: ONE GENTLE REFLECTION AT A TIME */}
                {pulseStep >= 2 && pulseStep <= 4 && (() => {
                  const qIndex = pulseStep - 2;
                  const q = MICRO_PULSE_QUESTIONS[qIndex];
                  const val = pulseAnswers[q.id];
                  const nextStep = pulseStep + 1;
                  return (
                    <motion.div
                      key={`step-${pulseStep}`}
                      custom={stepDirection}
                      variants={stepVariants}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      className="space-y-6 sm:space-y-9 text-center py-2 sm:py-4 max-w-xl mx-auto w-full"
                    >
                      <div className="space-y-3">
                        <div className="text-xs text-zinc-500">
                          Reflection {qIndex + 1} of 3
                        </div>
                        <h1 className="text-2xl sm:text-3xl text-zinc-50 leading-snug">
                          {q.prompt}
                        </h1>
                      </div>

                      <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-4">
                        {(["yes", "partly", "no"] as TriChoice[]).map((opt) => {
                          const selected = val === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => {
                                setPulseAnswers((prev) => ({ ...prev, [q.id]: opt }));
                                sfx.tick(
                                  opt === "yes" ? 600 : opt === "partly" ? 510 : 420
                                );
                                scheduleNextStep(nextStep, 340);
                              }}
                              className={`min-w-[88px] sm:min-w-[108px] rounded-full px-5 sm:px-6 py-3 text-sm capitalize transition-[transform,border-color,background-color,color] duration-200 cursor-pointer border ${
                                selected
                                  ? opt === "yes"
                                    ? "bg-emerald-500/22 text-emerald-100 border-emerald-400/60 font-medium scale-105"
                                    : opt === "partly"
                                      ? "bg-zinc-100 text-zinc-950 border-zinc-100 font-medium scale-105"
                                      : "bg-rose-500/20 text-rose-100 border-rose-400/55 font-medium scale-105"
                                  : "bg-white/[0.025] text-zinc-300 border-[var(--border-subtle)] hover:border-[var(--border-strong)] hover:bg-white/[0.05]"
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex items-center justify-between max-w-md mx-auto pt-4">
                        <button
                          type="button"
                          onClick={() => {
                            sfx.tick(440);
                            goToStep(pulseStep - 1);
                          }}
                          className="inline-flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
                        >
                          <ArrowLeft className="h-3.5 w-3.5" /> Back
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            sfx.tick(480);
                            goToStep(nextStep);
                          }}
                          className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
                        >
                          {val ? "Continue" : "Skip"}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </motion.div>
                  );
                })()}

                {/* STEP 5: OPTIONAL NOTE, CONTEXT & SOFT SPOTS + SAVE */}
                {pulseStep === 5 && (
                  <motion.div
                    key="step-5"
                    custom={stepDirection}
                    variants={stepVariants}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    className="space-y-5 sm:space-y-7 max-w-xl mx-auto w-full py-1 sm:py-2"
                  >
                    <div className="text-center space-y-1.5 sm:space-y-2">
                      <div className="text-xs text-zinc-500">Optional note</div>
                      <h1 className="text-xl sm:text-3xl text-zinc-50 leading-tight">
                        Anything you&apos;d like to leave here?
                      </h1>
                      <p className="text-xs text-zinc-500">
                        Everything below is optional - save whenever you&apos;re ready.
                      </p>
                    </div>

                    <div className="space-y-4 sm:space-y-5">
                      <input
                        type="text"
                        value={quickNote}
                        onChange={(e) => setQuickNote(e.target.value)}
                        onKeyDown={(e) =>
                          handleActionModEnter(e, () => void handleSavePulse(), !saving)
                        }
                        placeholder="Optional one-line note..."
                        className="w-full rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] px-4 py-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[var(--border-strong)]"
                      />

                      <div className="space-y-2">
                        <div className="text-xs text-zinc-500">Context today</div>
                        <div className="flex flex-wrap gap-1.5">
                          {CONTEXT_TAG_OPTIONS.slice(0, 7).map((tag) => {
                            const selected = contextTags.includes(tag.id);
                            return (
                              <button
                                key={tag.id}
                                type="button"
                                onClick={() => toggleTag(tag.id)}
                                className={`rounded-full px-3 py-1.5 text-xs transition cursor-pointer ${
                                  selected
                                    ? "bg-zinc-100 text-zinc-950 font-medium"
                                    : "bg-white/[0.03] text-zinc-400 hover:text-zinc-200"
                                }`}
                              >
                                {tag.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <PatternPicker
                        patterns={softSpots}
                        selectedIds={visitedSoftSpotIds}
                        onChangeSelected={setVisitedSoftSpotIds}
                        onPatternCreated={(nextPatterns, createdId) => {
                          setSoftSpots(nextPatterns);
                          setVisitedSoftSpotIds((prev) =>
                            prev.includes(createdId) ? prev : [...prev, createdId]
                          );
                        }}
                      />
                    </div>

                    {error && <div className="text-xs text-rose-300 text-center">{error}</div>}

                    <div className="flex items-center justify-between border-t border-white/[0.06] pt-5">
                      <button
                        type="button"
                        onClick={() => {
                          sfx.tick(440);
                          goToStep(4);
                        }}
                        className="inline-flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" /> Back
                      </button>

                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleSavePulse}
                        className="inline-flex items-center gap-2 rounded-full bg-zinc-100 text-zinc-950 px-7 py-2.5 text-sm font-medium hover:bg-white transition cursor-pointer disabled:opacity-60"
                      >
                        {saving ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving...
                          </>
                        ) : (
                          <>
                            Save Pulse
                            <kbd className="hidden sm:inline font-mono text-[10px] opacity-55">
                              {submitShortcut}
                            </kbd>
                          </>
                        )}
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        ) : (
          /* ==================== MODE B: MY REFLECTION ==================== */
          (() => {
            const moodPrompts = REFLECTION_PROMPTS[promptMood];
            const activePrompt = moodPrompts[promptIdx % moodPrompts.length];

            const shufflePrompt = () => {
              sfx.tick(540);
              setPromptIdx((i) => (i + 1) % moodPrompts.length);
            };

            return (
              <motion.div
                key="biometric"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.28, ease: STEP_EASE }}
                className="space-y-4 sm:space-y-7"
              >
                {/* Warm Header + Soft 3-Way Mode Toggle (full-width segmented bar on mobile) */}
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
                  <div className="hidden sm:block space-y-1">
                    <h1 className="text-2xl sm:text-3xl text-zinc-50 leading-tight">
                      Mirror
                    </h1>
                    <p className="text-sm text-zinc-400">
                      Talk or write through whatever is sitting with you - unhurried and completely private.
                    </p>
                  </div>

                  <div className="grid grid-cols-3 sm:inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] p-1 text-xs shrink-0 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => {
                        setDiveCaptureMode("camera");
                        sfx.tick(560);
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-1.5 sm:py-1 transition cursor-pointer ${
                        diveCaptureMode === "camera"
                          ? "bg-white/12 text-zinc-100 font-medium"
                          : "text-zinc-500 hover:text-zinc-200"
                      }`}
                    >
                      <Camera className="h-3.5 w-3.5" /> Camera
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDiveCaptureMode("voice");
                        sfx.tick(520);
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-1.5 sm:py-1 transition cursor-pointer ${
                        diveCaptureMode === "voice"
                          ? "bg-white/12 text-zinc-100 font-medium"
                          : "text-zinc-500 hover:text-zinc-200"
                      }`}
                    >
                      <Mic className="h-3.5 w-3.5" /> Voice
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDiveCaptureMode("write");
                        sfx.tick(490);
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-1.5 sm:py-1 transition cursor-pointer ${
                        diveCaptureMode === "write"
                          ? "bg-white/12 text-zinc-100 font-medium"
                          : "text-zinc-500 hover:text-zinc-200"
                      }`}
                    >
                      <PenLine className="h-3.5 w-3.5" /> Write
                    </button>
                  </div>
                </div>

                {/* Gentle Reflection Prompt Card */}
                <div className="mirror-card rounded-3xl p-4 sm:p-6 space-y-3 sm:space-y-4">
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <div className="flex flex-1 flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap items-center gap-1.5 min-w-0 pr-1">
                      {REFLECTION_MOODS.map((m) => {
                        const active = promptMood === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setPromptMood(m.id);
                              setPromptIdx(0);
                              sfx.tick(520);
                            }}
                            className={`shrink-0 whitespace-nowrap rounded-full px-2.5 sm:px-3 py-1 text-xs transition cursor-pointer ${
                              active
                                ? "bg-amber-500/18 text-amber-200 border border-amber-400/40 font-medium"
                                : "border border-transparent bg-white/[0.03] text-zinc-400 hover:text-zinc-200"
                            }`}
                          >
                            {m.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                      <SpeakButton
                        text={activePrompt}
                        variant="subtle"
                        title="Read prompt softly"
                      />
                      <button
                        type="button"
                        onClick={shufflePrompt}
                        aria-label="Another prompt"
                        title="Another prompt"
                        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.06] px-2.5 sm:px-3 py-1.5 sm:py-1 text-xs text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
                      >
                        <Shuffle className="h-3 w-3" />
                        <span className="hidden sm:inline">Another prompt</span>
                      </button>
                    </div>
                  </div>

                  <AnimatePresence mode="wait">
                    <motion.p
                      key={`${promptMood}-${promptIdx}`}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.26, ease: STEP_EASE }}
                      className="font-serif-soft text-base sm:text-xl text-zinc-100 leading-snug"
                    >
                      &ldquo;{activePrompt}&rdquo;
                    </motion.p>
                  </AnimatePresence>
                </div>

                {isWebMode() && diveCaptureMode !== "write" && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] px-4 py-3 text-xs">
                    <span className="text-zinc-400">
                      Gentle face &amp; voice cues run privately in your browser. Offline voice
                      transcription &amp; local AI reflections unlock when you run LoveMyself on Mac.
                    </span>
                    <a
                      href="https://github.com/tehjawn/lovemyself#run-fully-offline-on-apple-silicon-mac-full-local-ai-stack"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 font-medium shrink-0 transition"
                    >
                      Run locally on GitHub <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                  </div>
                )}

                {diveCaptureMode === "camera" && (
                  <div className="space-y-2">
                    <BiometricHud
                      compact
                      onSyncSomatic={applySomaticSync}
                      onCaptured={({ blob, mediaType: mt, prosody: p }) => {
                        setMediaBlob(blob);
                        setMediaType(mt);
                        setProsody(p);
                        if (p && p.calmnessIndex !== undefined) {
                          applySomaticSync({
                            calmness: p.calmnessIndex,
                            browTension: p.browTensionAvg ?? 0,
                            jawBracing: p.jawBracingAvg ?? 0,
                          });
                        }
                      }}
                    />
                    {quietSyncCaption && (
                      <div className="text-[11px] font-mono text-zinc-500 text-right">
                        {quietSyncCaption}
                      </div>
                    )}
                  </div>
                )}

                {diveCaptureMode === "voice" && (
                  <MediaRecorderPanel
                    onCaptured={({ blob, mediaType: mt, prosody: p }) => {
                      setMediaBlob(blob);
                      setMediaType(mt);
                      setProsody(p);
                    }}
                  />
                )}

                {/* Written Reflection Space */}
                <textarea
                  rows={diveCaptureMode === "write" ? 6 : 4}
                  value={journalText}
                  onChange={(e) => setJournalText(e.target.value)}
                  onKeyDown={(e) =>
                    handleActionModEnter(e, () => void handleSaveDeepDive(), !saving)
                  }
                  placeholder={
                    diveCaptureMode === "write"
                      ? "Write freely at your own pace - nothing needs to be polished..."
                      : "Jot down whatever comes to mind - or simply speak above..."
                  }
                  className="w-full rounded-2xl sm:rounded-3xl border border-[var(--border-subtle)] bg-white/[0.02] p-4 sm:p-5 text-sm leading-relaxed text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[var(--border-strong)]"
                />

                {/* Soft Heaviness Slider + Optional Body Tension Check */}
                <div className="space-y-3.5 sm:space-y-4 border-t border-[var(--border-subtle)] pt-4 sm:pt-6">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-300">How heavy does today feel?</span>
                    <span className="text-zinc-200">
                      {getHeavinessLabel(anxietyScore)}
                      {showScores && (
                        <span className="font-mono text-zinc-500 ml-1.5">
                          ({anxietyScore}/10)
                        </span>
                      )}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={10}
                    value={anxietyScore}
                    onChange={(e) => {
                      setAnxietyScore(Number(e.target.value));
                      sfx.tick(340 + Number(e.target.value) * 30);
                    }}
                    className="mirror-slider w-full"
                  />

                  <button
                    type="button"
                    onClick={() => {
                      setShowBodyMap((v) => !v);
                      sfx.tick(480);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer"
                  >
                    {showBodyMap ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                    Where are you holding tension? (optional)
                    {tensionMap.length > 0 && (
                      <span className="font-mono text-zinc-500">({tensionMap.length})</span>
                    )}
                  </button>

                  {showBodyMap && (
                    <BodyTensionMap value={tensionMap} onChange={setTensionMap} />
                  )}
                </div>

                {error && <div className="text-xs text-rose-300">{error}</div>}

                <div className="flex justify-end border-t border-[var(--border-subtle)] pt-4 sm:pt-5">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSaveDeepDive}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-zinc-100 text-zinc-950 px-7 py-2.5 text-sm font-medium hover:bg-white transition cursor-pointer disabled:opacity-60"
                  >
                    {saving ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-4 w-4" />
                        Save Reflection
                        <kbd className="hidden sm:inline font-mono text-[10px] opacity-55">
                          {submitShortcut}
                        </kbd>
                      </>
                    )}
                  </button>
                </div>
              </motion.div>
            );
          })()
        )}
      </AnimatePresence>

      {/* Quiet Collapsible Recent Logs */}
      {recentLogs.length > 0 && (
        <div className="border-t border-white/[0.06] pt-6 space-y-4">
          <button
            type="button"
            onClick={() => {
              setShowRecent((v) => !v);
              sfx.tick(480);
            }}
            className="flex w-full items-center justify-between text-xs text-zinc-500 hover:text-zinc-200 cursor-pointer"
          >
            <span>{`Past notes (${recentLogs.length})`}</span>
            {showRecent ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>

          {showRecent && (
            <div className="divide-y divide-white/[0.06]">
              {recentLogs.map((c) => {
                const waveMeta = getPulseWaveMeta(c.anxietyScore);
                const warmDate = (() => {
                  if (c.entryDate === getLocalDateKey()) return "Today";
                  const p = c.entryDate.split("-").map(Number);
                  if (p.length === 3 && p.every(Number.isFinite)) {
                    return new Date(p[0], p[1] - 1, p[2]).toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                    });
                  }
                  return c.entryDate;
                })();
                const isAnalysisOpen = Boolean(expandedAnalysisIds[c.id]);
                return (
                <div key={c.id} className="py-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2.5 text-zinc-400">
                      <span className="inline-flex items-center gap-1.5 text-zinc-200">
                        <PatternStatusGlyph stage={waveMeta.stage} className="h-3.5 w-3.5" showTooltip={false} />
                        <span>{waveMeta.label}</span>
                      </span>
                      <span className="text-zinc-500">
                        {warmDate}
                        {formatLocalTime(c.createdAt) ? ` · ${formatLocalTime(c.createdAt)}` : ""}
                      </span>
                      {showScores && (
                        <span className="font-mono text-[11px] text-zinc-500">
                          {c.anxietyScore}/10
                          {c.analysis ? ` · Steadiness ${c.analysis.restraint}` : ""}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {!isWebMode() && !c.analysis?.engine?.startsWith("ollama:") && (
                        <button
                          type="button"
                          disabled={reflectingId === c.id}
                          onClick={() => {
                            sfx.tick(540);
                            void runDeferredReflection(c.id);
                          }}
                          className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 py-0.5 text-[11px] text-zinc-400 hover:text-zinc-100 hover:border-[var(--border-strong)] transition cursor-pointer disabled:opacity-60"
                        >
                          {reflectingId === c.id ? (
                            <>
                              <Loader2 className="h-3 w-3 animate-spin" /> Reflecting...
                            </>
                          ) : (
                            <>
                              <Sparkles className="h-3 w-3 text-emerald-400" /> Reflect with AI
                            </>
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => deleteLog(c.id)}
                        className="text-zinc-600 hover:text-rose-300 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  {c.journalText && (
                    <p className="text-xs text-zinc-300 leading-relaxed">{c.journalText}</p>
                  )}
                  {c.mediaPath &&
                    (c.mediaType === "video" ? (
                      <video
                        src={`/api/media/${c.mediaPath}`}
                        controls
                        className="max-h-48 rounded-lg bg-black"
                      />
                    ) : (
                      <audio src={`/api/media/${c.mediaPath}`} controls className="w-full h-9" />
                    ))}
                  {c.analysis && (
                    <div className="space-y-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          sfx.tick(490);
                          setExpandedAnalysisIds((prev) => ({
                            ...prev,
                            [c.id]: !prev[c.id],
                          }));
                        }}
                        className="inline-flex items-center gap-1 text-[11px] text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
                      >
                        <span>{isAnalysisOpen ? "Hide language notes" : "Language notes"}</span>
                        {isAnalysisOpen ? (
                          <ChevronUp className="h-3 w-3" />
                        ) : (
                          <ChevronDown className="h-3 w-3" />
                        )}
                      </button>
                      {isAnalysisOpen && <LinguisticScoreCard analysis={c.analysis} compact />}
                    </div>
                  )}
                </div>
                );
              })}
            </div>
          )}
        </div>
      )}
      <SteadinessCheckModal
        open={steadinessOpen}
        mode="today"
        onClose={() => setSteadinessOpen(false)}
        onProceed={(opts) => {
          if (opts?.presetOverwhelmed) {
            setFeelingId("flooded");
            setFeelingWords([]);
          }
          goToStep(1);
        }}
      />
    </div>
  );
}

export default function CheckInPage() {
  return (
    <Suspense fallback={<div className="max-w-2xl mx-auto h-64 mirror-shimmer rounded-2xl" />}>
      <DailyContent />
    </Suspense>
  );
}
