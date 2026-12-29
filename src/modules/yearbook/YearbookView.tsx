"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  Compass,
  Download,
  Eye,
  EyeOff,
  Feather,
  Flower2,
  Heart,
  Home,
  Layers,
  ListChecks,
  Play,
  Plus,
  Shield,
  Sparkles,
  Sun,
  Users,
  Wind,
  X,
} from "lucide-react";
import { EASE_PEACE } from "@/lib/motion";
import { isWebMode } from "@/lib/runtime";
import { sfx } from "@/lib/sfx";
import { CLOUD_SYNCED_EVENT } from "@/lib/syncEvents";
import { showCalmToast } from "@/lib/toastStore";
import {
  webListCheckIns,
  webListConnections,
  webListEpiphanies,
  webListSoftSpots,
  webListWins,
} from "@/lib/webStore";
import type {
  CareConnectionRecord,
  CheckInRecord,
  EpiphanyRecord,
  SmallWinRecord,
  SoftSpotRecord,
} from "@/types/mirror";
import {
  ALL_YEARBOOK_PROMPTS,
  YEARBOOK_CHAPTERS,
  YEARBOOK_CHAPTER_MAP,
} from "./prompts";
import {
  buildYearbookStorySlides,
  countChapterBonusAnswers,
  createEmptyYearbookEntry,
  exportYearbookMarkdown,
  getYearbookCompletion,
  isChapterComplete,
  hydrateYearbookFromServer,
  loadYearbookStore,
  persistYearbookEntry,
} from "./storage";
import type {
  YearbookChapter,
  YearbookChapterId,
  YearbookCover,
  YearbookEntry,
  YearbookStepId,
  YearbookStore,
  YearbookWhisperSource,
} from "./types";

const ReviewStoryDeck = dynamic(
  () => import("@/components/ReviewStoryDeck").then((m) => m.ReviewStoryDeck),
  { ssr: false }
);

type YearbookViewMode = "overview" | "studio" | "compare";

const EDGE_MOTES_CHAPTER = [
  { left: "4%", top: "18%", dx: -6, dy: -16, delay: 0 },
  { left: "96%", top: "24%", dx: 6, dy: -18, delay: 0.1 },
  { left: "8%", top: "78%", dx: -8, dy: -14, delay: 0.18 },
  { left: "93%", top: "72%", dx: 7, dy: -15, delay: 0.24 },
  { left: "50%", top: "4%", dx: 2, dy: -12, delay: 0.14 },
] as const;

const EDGE_MOTES_COMPLETE = [
  { left: "3%", top: "22%", dx: -8, dy: -22, delay: 0 },
  { left: "97%", top: "18%", dx: 8, dy: -24, delay: 0.12 },
  { left: "6%", top: "54%", dx: -7, dy: -20, delay: 0.24 },
  { left: "94%", top: "58%", dx: 7, dy: -20, delay: 0.18 },
  { left: "14%", top: "90%", dx: -6, dy: -18, delay: 0.3 },
  { left: "86%", top: "88%", dx: 6, dy: -20, delay: 0.36 },
  { left: "26%", top: "6%", dx: -4, dy: -16, delay: 0.08 },
  { left: "74%", top: "6%", dx: 4, dy: -16, delay: 0.22 },
] as const;

const ORDERED_STEPS: YearbookStepId[] = [
  ...YEARBOOK_CHAPTERS.map((c) => c.id),
  "cover",
];

const CHAPTER_ICONS: Record<YearbookChapterId, typeof Sparkles> = {
  plot: Flower2,
  identity: Compass,
  emotions: Wind,
  mindset: Feather,
  boundaries: Shield,
  wellness: Heart,
  rhythm: Home,
  people: Users,
  work_values: Sun,
  next_chapter: Sparkles,
};

const TONE_ACCENT: Record<
  YearbookChapter["tone"],
  { pill: string; icon: string; dot: string }
> = {
  sage: {
    pill: "border-emerald-400/25 bg-emerald-500/10 text-emerald-200",
    icon: "text-emerald-300/90",
    dot: "bg-emerald-300",
  },
  oat: {
    pill: "border-amber-300/25 bg-amber-400/10 text-amber-200",
    icon: "text-amber-300/90",
    dot: "bg-amber-300",
  },
  clay: {
    pill: "border-rose-300/25 bg-rose-400/10 text-rose-200",
    icon: "text-rose-300/90",
    dot: "bg-rose-300",
  },
  slate: {
    pill: "border-cyan-300/25 bg-cyan-400/10 text-cyan-200",
    icon: "text-cyan-300/90",
    dot: "bg-cyan-300",
  },
};

interface YearNotesDataset {
  wins: SmallWinRecord[];
  checkIns: CheckInRecord[];
  patterns: SoftSpotRecord[];
  epiphanies: EpiphanyRecord[];
  connections: CareConnectionRecord[];
}

const EMPTY_NOTES: YearNotesDataset = {
  wins: [],
  checkIns: [],
  patterns: [],
  epiphanies: [],
  connections: [],
};

function matchesYear(iso?: string | null, year?: number): boolean {
  if (!iso || !year) return false;
  return iso.startsWith(`${year}-`);
}

interface WhisperItem {
  id: string;
  label: string;
  detail?: string;
  insertText: string;
}

function buildMemoryWhispers(
  source: YearbookWhisperSource,
  year: number,
  notes: YearNotesDataset
): WhisperItem[] {
  if (source === "none") return [];

  if (source === "wins") {
    const yearWins = notes.wins.filter(
      (w) => matchesYear(w.winDate, year) || matchesYear(w.createdAt, year)
    );
    const list = yearWins.length > 0 ? yearWins : notes.wins.slice(0, 5);
    return list.slice(0, 6).map((w) => ({
      id: `win-${w.id}`,
      label: w.title,
      detail: w.note || undefined,
      insertText: w.note ? `${w.title} (${w.note})` : w.title,
    }));
  }

  if (source === "feelings") {
    const yearCheckIns = notes.checkIns.filter(
      (c) => matchesYear(c.entryDate, year) || matchesYear(c.createdAt, year)
    );
    const list = yearCheckIns.length > 0 ? yearCheckIns : notes.checkIns.slice(0, 40);
    const counts = new Map<string, number>();
    for (const c of list) {
      for (const word of c.feelingWords || []) {
        const clean = word.trim();
        if (!clean) continue;
        counts.set(clean, (counts.get(clean) || 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([word, count]) => ({
        id: `feel-${word}`,
        label: word,
        detail: count > 1 ? `${count} check-ins` : "1 check-in",
        insertText: word,
      }));
  }

  if (source === "patterns") {
    const yearPatterns = notes.patterns.filter(
      (p) => matchesYear(p.updatedAt, year) || matchesYear(p.createdAt, year)
    );
    const list = yearPatterns.length > 0 ? yearPatterns : notes.patterns.slice(0, 6);
    return list.slice(0, 6).map((p) => ({
      id: `pat-${p.id}`,
      label: p.title,
      detail: p.protecting || undefined,
      insertText: p.title,
    }));
  }

  if (source === "epiphanies") {
    const yearEp = notes.epiphanies.filter(
      (e) => matchesYear(e.entryDate, year) || matchesYear(e.createdAt, year)
    );
    const list = yearEp.length > 0 ? yearEp : notes.epiphanies.slice(0, 5);
    return list.slice(0, 6).map((e) => ({
      id: `epi-${e.id}`,
      label: e.insight,
      detail: e.context || undefined,
      insertText: e.insight,
    }));
  }

  if (source === "people") {
    return notes.connections.slice(0, 6).map((c) => ({
      id: `conn-${c.id}`,
      label: c.name,
      detail: c.role || undefined,
      insertText: c.name,
    }));
  }

  return [];
}

/** Auto-growing calm textarea with zero iOS focus zoom (16px on mobile) */
function AutoGrowTextarea({
  value,
  onChange,
  onBlur,
  placeholder,
  ariaLabel,
  minRows = 4,
}: {
  value: string;
  onChange: (next: string) => void;
  onBlur?: () => void;
  placeholder: string;
  ariaLabel: string;
  minRows?: number;
}) {
  const ref = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.max(el.scrollHeight, minRows * 28)}px`;
  }, [value, minRows]);

  return (
    <textarea
      ref={ref}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onBlur}
      rows={minRows}
      aria-label={ariaLabel}
      placeholder={placeholder}
      className="w-full resize-none rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-4 py-3.5 text-base sm:text-[15px] leading-relaxed text-zinc-100 placeholder:text-zinc-500/80 focus:border-[var(--composer-focus-border)] focus:bg-[var(--composer-focus-bg)] focus:outline-none transition-colors"
    />
  );
}

/** Quiet radial progress ring for the Yearbook Hero */
function YearbookProgressEmblem({
  year,
  completed,
  total,
  isComplete,
}: {
  year: number;
  completed: number;
  total: number;
  isComplete: boolean;
}) {
  const size = 96;
  const stroke = 4.5;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = total > 0 ? Math.min(1, Math.max(0, completed / total)) : 0;
  const offset = circumference - ratio * circumference;

  return (
    <div
      style={{ width: size, height: size }}
      className="relative flex items-center justify-center shrink-0"
    >
      <svg width={size} height={size} className="-rotate-90 overflow-visible" aria-hidden>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--border-strong)"
          strokeWidth={stroke}
          opacity={0.45}
        />
        {completed > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={isComplete ? "var(--color-emerald-400)" : "var(--theme-accent)"}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-all duration-500 ease-out"
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-serif-soft text-2xl text-zinc-50 leading-none tabular-nums">
          {year}
        </span>
        <span className="text-[10px] text-zinc-500 mt-1 tabular-nums">
          {isComplete ? "Complete" : `${completed}/${total}`}
        </span>
      </div>
    </div>
  );
}

export function YearbookView() {
  const prefersReducedMotion = useReducedMotion();
  const currentCalendarYear = useMemo(() => new Date().getFullYear(), []);
  const [store, setStore] = useState<YearbookStore>({ version: 1, entries: {} });
  const [activeYear, setActiveYear] = useState<number>(currentCalendarYear);
  const [view, setView] = useState<YearbookViewMode>("overview");
  const [activeStepId, setActiveStepId] = useState<YearbookStepId>("plot");
  const [activePromptIndex, setActivePromptIndex] = useState<number>(0);
  const [coverExtrasOpen, setCoverExtrasOpen] = useState(false);
  const [mobileRailOpen, setMobileRailOpen] = useState(false);
  const [peekOpen, setPeekOpen] = useState(false);
  const [whispersOpen, setWhispersOpen] = useState(false);
  const [addYearOpen, setAddYearOpen] = useState(false);
  const [storyOpen, setStoryOpen] = useState(false);
  const [notes, setNotes] = useState<YearNotesDataset>(EMPTY_NOTES);
  const [savedNotice, setSavedNotice] = useState(false);
  const [promptBloomId, setPromptBloomId] = useState<string | null>(null);
  const [chapterSettleNotice, setChapterSettleNotice] = useState<{
    id: number;
    stepId: YearbookStepId;
    label: string;
    completedSteps: number;
    totalSteps: number;
  } | null>(null);
  const [yearCompleteBanner, setYearCompleteBanner] = useState(false);
  const [compareFilter, setCompareFilter] = useState<"answered" | "all">("answered");
  const [compareChapter, setCompareChapter] = useState<YearbookChapterId | "all">("all");

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedBadgeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const promptBloomTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chapterNoticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingEntryRef = useRef<YearbookEntry | null>(null);
  const baselineYearRef = useRef<number | null>(null);
  const knownAnsweredRef = useRef<Set<string>>(new Set());
  const knownCompletedStepsRef = useRef<Set<YearbookStepId>>(new Set());
  const knownYearCompleteRef = useRef<boolean>(false);

  const syncMilestoneBaseline = useCallback((entry: YearbookEntry) => {
    baselineYearRef.current = entry.year;
    const answered = new Set<string>();
    for (const [k, v] of Object.entries(entry.answers)) {
      if (v.text.trim().length > 0) answered.add(k);
    }
    knownAnsweredRef.current = answered;
    const completedSteps = new Set<YearbookStepId>();
    for (const ch of YEARBOOK_CHAPTERS) {
      if (isChapterComplete(entry, ch.id)) completedSteps.add(ch.id);
    }
    const comp = getYearbookCompletion(entry);
    if (comp.coverComplete) completedSteps.add("cover");
    knownCompletedStepsRef.current = completedSteps;
    knownYearCompleteRef.current = comp.isComplete;
  }, []);

  // Hydrate yearbook from localStorage + local SQLite (when running locally) + cloud sync
  useEffect(() => {
    const initial = loadYearbookStore();
    setStore(initial);
    syncMilestoneBaseline(
      initial.entries[String(currentCalendarYear)] ??
        createEmptyYearbookEntry(currentCalendarYear)
    );
    void hydrateYearbookFromServer().then((merged) => {
      setStore(merged);
      const yr = baselineYearRef.current ?? currentCalendarYear;
      syncMilestoneBaseline(
        merged.entries[String(yr)] ?? createEmptyYearbookEntry(yr)
      );
    });

    const onCloudSynced = () => {
      const nextStore = loadYearbookStore();
      setStore(nextStore);
      const yr = baselineYearRef.current ?? currentCalendarYear;
      syncMilestoneBaseline(
        nextStore.entries[String(yr)] ?? createEmptyYearbookEntry(yr)
      );
    };
    window.addEventListener(CLOUD_SYNCED_EVENT, onCloudSynced);
    return () => {
      window.removeEventListener(CLOUD_SYNCED_EVENT, onCloudSynced);
    };
  }, [currentCalendarYear, syncMilestoneBaseline]);

  // Load Memory Whispers dataset lazily
  useEffect(() => {
    let cancelled = false;
    if (isWebMode()) {
      setNotes({
        wins: webListWins(),
        checkIns: webListCheckIns(240),
        patterns: webListSoftSpots(),
        epiphanies: webListEpiphanies(),
        connections: webListConnections(),
      });
      return;
    }

    Promise.all([
      fetch("/api/wins").then((r) => (r.ok ? r.json() : { wins: [] })),
      fetch("/api/check-ins?limit=240").then((r) => (r.ok ? r.json() : { checkIns: [] })),
      fetch("/api/soft-spots").then((r) => (r.ok ? r.json() : { softSpots: [] })),
      fetch("/api/epiphanies").then((r) => (r.ok ? r.json() : { epiphanies: [] })),
      fetch("/api/connections").then((r) => (r.ok ? r.json() : { connections: [] })),
    ])
      .then(([w, c, s, e, conn]) => {
        if (cancelled) return;
        setNotes({
          wins: w?.wins || [],
          checkIns: c?.checkIns || [],
          patterns: s?.softSpots || [],
          epiphanies: e?.epiphanies || [],
          connections: conn?.connections || [],
        });
      })
      .catch(() => {
        // ignore offline notes load
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Flush any pending debounced write on unmount
  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      if (savedBadgeTimerRef.current) clearTimeout(savedBadgeTimerRef.current);
      if (promptBloomTimerRef.current) clearTimeout(promptBloomTimerRef.current);
      if (chapterNoticeTimerRef.current) clearTimeout(chapterNoticeTimerRef.current);
      if (pendingEntryRef.current) {
        void persistYearbookEntry(pendingEntryRef.current);
        pendingEntryRef.current = null;
      }
    };
  }, []);

  const availableYears = useMemo(() => {
    const set = new Set<number>([currentCalendarYear, currentCalendarYear - 1]);
    for (const k of Object.keys(store.entries)) {
      const y = Number(k);
      if (Number.isFinite(y)) set.add(y);
    }
    set.add(activeYear);
    return Array.from(set).sort((a, b) => b - a);
  }, [store.entries, currentCalendarYear, activeYear]);

  const activeEntry = useMemo<YearbookEntry>(() => {
    return store.entries[String(activeYear)] ?? createEmptyYearbookEntry(activeYear);
  }, [store.entries, activeYear]);

  const completion = useMemo(
    () => getYearbookCompletion(activeEntry),
    [activeEntry]
  );

  const storySlides = useMemo(
    () => buildYearbookStorySlides(activeEntry),
    [activeEntry]
  );

  const evaluateMilestones = useCallback((savedEntry: YearbookEntry) => {
    if (baselineYearRef.current !== savedEntry.year) {
      syncMilestoneBaseline(savedEntry);
      return;
    }

    const comp = getYearbookCompletion(savedEntry);

    // Collect newly answered prompts (at least 2 non-whitespace chars so accidental taps don't fire)
    const newlyAnsweredPromptIds: string[] = [];
    for (const [promptId, ans] of Object.entries(savedEntry.answers)) {
      if (ans.text.trim().length >= 2 && !knownAnsweredRef.current.has(promptId)) {
        newlyAnsweredPromptIds.push(promptId);
      }
    }

    // Collect newly completed essential steps (chapters 1..10 or cover)
    let newlyCompletedStep: { stepId: YearbookStepId; label: string } | null = null;
    for (const ch of YEARBOOK_CHAPTERS) {
      if (!knownCompletedStepsRef.current.has(ch.id) && isChapterComplete(savedEntry, ch.id)) {
        const essentialPrompt = ch.prompts.find((p) => p.essential);
        const textLen = essentialPrompt
          ? (savedEntry.answers[essentialPrompt.id]?.text?.trim().length || 0)
          : 0;
        if (textLen >= 2) {
          knownCompletedStepsRef.current.add(ch.id);
          newlyCompletedStep = { stepId: ch.id, label: ch.title };
        }
      }
    }
    if (!knownCompletedStepsRef.current.has("cover") && comp.coverComplete) {
      const coverLen =
        Math.max(
          savedEntry.cover.themeWord.trim().length,
          savedEntry.cover.oneLineTitle.trim().length
        );
      if (coverLen >= 2) {
        knownCompletedStepsRef.current.add("cover");
        newlyCompletedStep = { stepId: "cover", label: `${savedEntry.year} Cover` };
      }
    }

    for (const id of newlyAnsweredPromptIds) {
      knownAnsweredRef.current.add(id);
    }

    // Tier 3: Whole Yearbook complete (11 / 11)
    if (!knownYearCompleteRef.current && comp.isComplete) {
      knownYearCompleteRef.current = true;
      sfx.yearbookComplete();
      setYearCompleteBanner(true);
      setChapterSettleNotice(null);
      return;
    }

    // Tier 2: Chapter (or Cover) newly finished
    if (newlyCompletedStep) {
      sfx.chapterSettle();
      setChapterSettleNotice({
        id: Date.now(),
        stepId: newlyCompletedStep.stepId,
        label: newlyCompletedStep.label,
        completedSteps: comp.completedSteps,
        totalSteps: comp.totalSteps,
      });
      if (chapterNoticeTimerRef.current) clearTimeout(chapterNoticeTimerRef.current);
      chapterNoticeTimerRef.current = setTimeout(() => {
        setChapterSettleNotice(null);
      }, 2800);
      if (newlyAnsweredPromptIds[0]) {
        setPromptBloomId(newlyAnsweredPromptIds[0]);
        if (promptBloomTimerRef.current) clearTimeout(promptBloomTimerRef.current);
        promptBloomTimerRef.current = setTimeout(() => setPromptBloomId(null), 950);
      }
      return;
    }

    // Tier 1: Individual bonus question newly answered (very subtle whisper nod)
    if (newlyAnsweredPromptIds.length > 0) {
      sfx.tick(580);
      setPromptBloomId(newlyAnsweredPromptIds[0]);
      if (promptBloomTimerRef.current) clearTimeout(promptBloomTimerRef.current);
      promptBloomTimerRef.current = setTimeout(() => setPromptBloomId(null), 950);
    }
  }, [syncMilestoneBaseline]);

  const flushPendingSave = useCallback(() => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (pendingEntryRef.current) {
      const toSave = pendingEntryRef.current;
      pendingEntryRef.current = null;
      void persistYearbookEntry(toSave);
      evaluateMilestones(toSave);
    }
  }, [evaluateMilestones]);

  const schedulePersist = useCallback(
    (nextEntry: YearbookEntry) => {
      pendingEntryRef.current = nextEntry;
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        saveTimerRef.current = null;
        if (pendingEntryRef.current) {
          const toSave = pendingEntryRef.current;
          pendingEntryRef.current = null;
          void persistYearbookEntry(toSave);
          evaluateMilestones(toSave);
        }
        setSavedNotice(true);
        if (savedBadgeTimerRef.current) clearTimeout(savedBadgeTimerRef.current);
        savedBadgeTimerRef.current = setTimeout(() => setSavedNotice(false), 1500);
      }, 650);
    },
    [evaluateMilestones]
  );

  const updateAnswer = useCallback(
    (promptId: string, text: string) => {
      const now = new Date().toISOString();
      const base = store.entries[String(activeYear)] ?? createEmptyYearbookEntry(activeYear);
      const nextEntry: YearbookEntry = {
        ...base,
        answers: {
          ...base.answers,
          [promptId]: { text, updatedAt: now },
        },
        updatedAt: now,
      };
      setStore((prev) => ({
        version: 1,
        entries: {
          ...prev.entries,
          [String(activeYear)]: nextEntry,
        },
      }));
      schedulePersist(nextEntry);
    },
    [activeYear, store.entries, schedulePersist]
  );

  const updateCoverField = useCallback(
    (updater: (cover: YearbookCover) => YearbookCover) => {
      const now = new Date().toISOString();
      const base = store.entries[String(activeYear)] ?? createEmptyYearbookEntry(activeYear);
      const nextEntry: YearbookEntry = {
        ...base,
        cover: updater(base.cover),
        updatedAt: now,
      };
      setStore((prev) => ({
        version: 1,
        entries: {
          ...prev.entries,
          [String(activeYear)]: nextEntry,
        },
      }));
      schedulePersist(nextEntry);
    },
    [activeYear, store.entries, schedulePersist]
  );

  const getOtherYearAnswers = useCallback(
    (promptId: string) => {
      const list: { year: number; text: string }[] = [];
      for (const [k, entry] of Object.entries(store.entries)) {
        const y = Number(k);
        if (!Number.isFinite(y) || y === activeYear) continue;
        const text = entry.answers[promptId]?.text?.trim();
        if (text) list.push({ year: y, text });
      }
      return list.sort((a, b) => b.year - a.year);
    },
    [store.entries, activeYear]
  );

  const jumpToStep = useCallback(
    (stepId: YearbookStepId, promptIdx = 0) => {
      flushPendingSave();
      sfx.tick(520);
      setActiveStepId(stepId);
      setActivePromptIndex(promptIdx);
      setView("studio");
      setPeekOpen(false);
      setWhispersOpen(false);
      setMobileRailOpen(false);
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    },
    [flushPendingSave]
  );

  const handleSelectYear = useCallback(
    (year: number) => {
      flushPendingSave();
      sfx.tick(500);
      setActiveYear(year);
      syncMilestoneBaseline(
        store.entries[String(year)] ?? createEmptyYearbookEntry(year)
      );
      setChapterSettleNotice(null);
      setYearCompleteBanner(false);
      setPeekOpen(false);
      setWhispersOpen(false);
      setAddYearOpen(false);
      setMobileRailOpen(false);
    },
    [flushPendingSave, store.entries, syncMilestoneBaseline]
  );

  const handleExportMarkdown = useCallback(() => {
    sfx.tick(540);
    const md = exportYearbookMarkdown(activeEntry);
    try {
      const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `lovemyself-yearbook-${activeYear}.md`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showCalmToast({
        message: `Downloaded ${activeYear} Yearbook (.md)`,
        tone: "sage",
        durationMs: 2400,
      });
    } catch {
      void navigator.clipboard?.writeText(md);
      showCalmToast({
        message: `Copied ${activeYear} Yearbook to clipboard`,
        tone: "sage",
        durationMs: 2400,
      });
    }
  }, [activeEntry, activeYear]);

  const addableYears = useMemo(() => {
    const candidates: number[] = [];
    for (let y = currentCalendarYear + 1; y >= currentCalendarYear - 5; y--) {
      if (!availableYears.includes(y)) candidates.push(y);
    }
    return candidates;
  }, [currentCalendarYear, availableYears]);

  // Active chapter & piecemeal prompt inside Studio
  const activeChapter = useMemo(
    () =>
      activeStepId === "cover"
        ? null
        : YEARBOOK_CHAPTER_MAP.get(activeStepId) ?? YEARBOOK_CHAPTERS[0],
    [activeStepId]
  );

  const activeStepIndex = useMemo(
    () => ORDERED_STEPS.indexOf(activeStepId),
    [activeStepId]
  );

  const activePrompt = useMemo(() => {
    if (!activeChapter) return null;
    const safeIdx = Math.max(
      0,
      Math.min(activeChapter.prompts.length - 1, activePromptIndex)
    );
    return activeChapter.prompts[safeIdx] ?? activeChapter.prompts[0];
  }, [activeChapter, activePromptIndex]);

  const activeWhispers = useMemo(() => {
    if (!activeChapter) return [];
    return buildMemoryWhispers(activeChapter.whisperSource, activeYear, notes);
  }, [activeChapter, activeYear, notes]);

  const handleInsertWhisper = useCallback(
    (item: WhisperItem) => {
      if (!activePrompt) return;
      sfx.tick(540);
      const existing = activeEntry.answers[activePrompt.id]?.text || "";
      const next = existing.trim()
        ? `${existing.trimEnd()}\n- ${item.insertText}`
        : item.insertText;
      updateAnswer(activePrompt.id, next);
      showCalmToast({
        message: "Added to your reflection",
        tone: "sage",
        durationMs: 1800,
      });
    },
    [activePrompt, activeEntry.answers, updateAnswer]
  );

  const nextRemainingStepAfterCurrent = useMemo<YearbookStepId | null>(() => {
    // Prefer the next incomplete step after current index, wrapping around if needed
    const total = ORDERED_STEPS.length;
    for (let offset = 1; offset < total; offset++) {
      const candidate = ORDERED_STEPS[(activeStepIndex + offset) % total];
      if (candidate === "cover") {
        if (!completion.coverComplete) return "cover";
      } else if (!isChapterComplete(activeEntry, candidate)) {
        return candidate;
      }
    }
    return null;
  }, [activeStepIndex, activeEntry, completion.coverComplete]);

  // Prompts list for "Across Years" 5-year diary lens
  const compareRows = useMemo(() => {
    const yearsDesc = Object.keys(store.entries)
      .map(Number)
      .filter((y) => Number.isFinite(y))
      .sort((a, b) => b - a);

    return ALL_YEARBOOK_PROMPTS.filter(
      (p) => compareChapter === "all" || p.chapterId === compareChapter
    )
      .map((prompt) => {
        const byYear = yearsDesc
          .map((year) => ({
            year,
            text: store.entries[String(year)]?.answers[prompt.id]?.text?.trim() || "",
          }))
          .filter((x) => x.text.length > 0);
        return { prompt, byYear };
      })
      .filter((row) => (compareFilter === "answered" ? row.byYear.length > 0 : true));
  }, [store.entries, compareFilter, compareChapter]);

  // Shared Chapter Rail list (used in Desktop Left Rail & Mobile Jump Drawer)
  const renderChapterRailItems = () => (
    <nav aria-label={`${activeYear} reflection chapters`} className="space-y-1">
      {YEARBOOK_CHAPTERS.map((chapter, idx) => {
        const done = isChapterComplete(activeEntry, chapter.id);
        const bonusCount = countChapterBonusAnswers(activeEntry, chapter.id);
        const isCurrent = activeStepId === chapter.id;

        return (
          <button
            key={chapter.id}
            type="button"
            onClick={() => jumpToStep(chapter.id, 0)}
            className={`w-full flex items-center justify-between gap-2.5 rounded-2xl px-3 py-2 text-left text-xs sm:text-[13px] transition-colors cursor-pointer ${
              isCurrent
                ? "bg-white/[0.11] text-zinc-50 font-medium"
                : "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04]"
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] tabular-nums transition-all duration-300 ${
                  done
                    ? chapterSettleNotice?.stepId === chapter.id
                      ? "border-emerald-300/80 bg-emerald-400/25 text-emerald-200 ring-4 ring-emerald-400/20"
                      : "border-emerald-400/50 bg-emerald-500/18 text-emerald-300"
                    : isCurrent
                      ? "border-zinc-300/60 bg-white/[0.08] text-zinc-100"
                      : "border-[var(--border-strong)] text-zinc-500"
                }`}
              >
                {done ? <Check className="h-3 w-3" /> : idx + 1}
              </span>
              <span className="truncate">{chapter.title}</span>
            </span>

            {bonusCount > 0 && (
              <span className="shrink-0 rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-amber-200/85 tabular-nums">
                +{bonusCount}
              </span>
            )}
          </button>
        );
      })}

      {/* Step 11: Year Cover & Title */}
      <div className="pt-1.5 mt-1.5 border-t border-[var(--border-subtle)]">
        <button
          type="button"
          onClick={() => jumpToStep("cover", 0)}
          className={`w-full flex items-center justify-between gap-2.5 rounded-2xl px-3 py-2 text-left text-xs sm:text-[13px] transition-colors cursor-pointer ${
            activeStepId === "cover"
              ? "bg-white/[0.11] text-zinc-50 font-medium"
              : "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04]"
          }`}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <span
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] transition-colors ${
                completion.coverComplete
                  ? "border-emerald-400/50 bg-emerald-500/18 text-emerald-300"
                  : activeStepId === "cover"
                    ? "border-amber-200/60 bg-amber-400/12 text-amber-200"
                    : "border-[var(--border-strong)] text-zinc-500"
              }`}
            >
              {completion.coverComplete ? (
                <Check className="h-3 w-3" />
              ) : (
                <BookOpen className="h-2.5 w-2.5" />
              )}
            </span>
            <span className="truncate">Cover & Title</span>
          </span>
          <span className="text-[10px] text-zinc-500 shrink-0">Final</span>
        </button>
      </div>
    </nav>
  );

  return (
    <div className="max-w-5xl mx-auto space-y-5 sm:space-y-6 pb-8">
      {/* ==================== TOP HEADER (Hidden inside Studio for low cognitive load) ==================== */}
      {view !== "studio" && (
        <>
          <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.16em] text-zinc-500">
                <BookOpen className="h-3.5 w-3.5 text-amber-200/80" />
                <span>Annual Keepsake</span>
              </div>
              <h1 className="font-serif-soft text-3xl sm:text-4xl text-zinc-50 leading-tight">
                Yearbook
              </h1>
              <p className="text-sm text-zinc-400 leading-relaxed max-w-lg">
                Track who you are becoming from year to year, one unhurried question at a time.
              </p>
            </div>

            {/* Clean 2-tab switch: This Year vs Across Years */}
            <div
              role="tablist"
              aria-label="Yearbook view"
              className="grid grid-cols-2 sm:inline-flex items-center rounded-2xl sm:rounded-full border border-[var(--border-subtle)] bg-white/[0.02] p-1 gap-1 shrink-0"
            >
              {(
                [
                  { id: "overview", label: `${activeYear} Chapter` },
                  { id: "compare", label: "Across Years" },
                ] as { id: "overview" | "compare"; label: string }[]
              ).map((item) => {
                const active = view === item.id;
                return (
                  <button
                    key={item.id}
                    role="tab"
                    aria-selected={active}
                    type="button"
                    onClick={() => {
                      flushPendingSave();
                      sfx.tick(520);
                      setView(item.id);
                    }}
                    className={`rounded-xl sm:rounded-full px-3.5 py-1.5 text-xs sm:text-[13px] whitespace-nowrap text-center transition-colors cursor-pointer ${
                      active
                        ? "bg-white/[0.12] text-zinc-50 font-medium"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </header>

          {/* Scrollable Year Shelf */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {availableYears.map((y) => {
                const yComp = getYearbookCompletion(store.entries[String(y)]);
                const isSelected = y === activeYear;
                return (
                  <button
                    key={y}
                    type="button"
                    onClick={() => handleSelectYear(y)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs sm:text-sm transition-colors shrink-0 cursor-pointer ${
                      isSelected
                        ? "bg-white/[0.12] text-zinc-50 border border-[var(--border-strong)] font-medium"
                        : "border border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05]"
                    }`}
                  >
                    <CalendarDays className="h-3.5 w-3.5 opacity-75" />
                    <span className="tabular-nums">{y}</span>
                    {yComp.isComplete ? (
                      <Check className="h-3 w-3 text-emerald-300" aria-label="Completed" />
                    ) : yComp.hasStarted ? (
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-300/85" aria-hidden />
                    ) : null}
                  </button>
                );
              })}

              {addableYears.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    sfx.tick(500);
                    setAddYearOpen((v) => !v);
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-dashed border-[var(--border-strong)] px-3 py-1.5 text-xs text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04] transition-colors shrink-0 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add year</span>
                </button>
              )}
            </div>

            <AnimatePresence initial={false}>
              {addYearOpen && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.18, ease: EASE_PEACE }}
                  className="overflow-hidden"
                >
                  <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-2.5">
                    <span className="text-xs text-zinc-500 px-1.5">Jump to year:</span>
                    {addableYears.map((y) => (
                      <button
                        key={y}
                        type="button"
                        onClick={() => handleSelectYear(y)}
                        className="rounded-full border border-[var(--border-subtle)] bg-white/[0.03] hover:bg-white/[0.09] px-3 py-1 text-xs text-zinc-200 tabular-nums transition-colors cursor-pointer"
                      >
                        {y}
                      </button>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        </>
      )}

      {/* ==================== VIEW 1: ADAPTIVE VISUAL-FORWARD OVERVIEW ==================== */}
      {view === "overview" && (
        <div className="space-y-6">
          {/* Adaptive Hero Card: Reflect on YYYY -> Continue YYYY -> Read YYYY Story */}
          <section className="mirror-card rounded-3xl p-5 sm:p-7 space-y-5 relative overflow-hidden">
            <div className="flex flex-col sm:flex-row sm:items-center gap-5 sm:gap-6">
              <YearbookProgressEmblem
                year={activeYear}
                completed={completion.completedSteps}
                total={completion.totalSteps}
                isComplete={completion.isComplete}
              />

              <div className="flex-1 min-w-0 space-y-2">
                {completion.isComplete ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-medium text-emerald-200">
                        <Check className="h-3 w-3" />
                        Complete
                      </span>
                      {activeEntry.cover.themeWord.trim() && (
                        <span className="inline-flex items-center rounded-full border border-amber-300/25 bg-amber-400/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-200">
                          {activeEntry.cover.themeWord.trim()}
                        </span>
                      )}
                    </div>
                    <h2 className="font-serif-soft text-2xl sm:text-3xl text-zinc-50 leading-tight">
                      {activeEntry.cover.oneLineTitle.trim() ||
                        `Your ${activeYear} Yearbook is ready`}
                    </h2>
                    <p className="text-sm text-zinc-400 leading-relaxed">
                      All {completion.totalChapters} essential chapters and your cover are saved
                      {completion.bonusAnsweredCount > 0
                        ? `, along with ${completion.bonusAnsweredCount} deeper bonus observation${
                            completion.bonusAnsweredCount === 1 ? "" : "s"
                          }.`
                        : "."}
                    </p>
                  </>
                ) : completion.hasStarted ? (
                  <>
                    <div className="text-xs uppercase tracking-[0.14em] text-amber-200/80">
                      {completion.completedSteps} of {completion.totalSteps} essential steps reflected
                      {completion.bonusAnsweredCount > 0
                        ? ` · +${completion.bonusAnsweredCount} bonus`
                        : ""}
                    </div>
                    <h2 className="font-serif-soft text-2xl sm:text-3xl text-zinc-50 leading-tight">
                      {activeEntry.cover.oneLineTitle.trim() ||
                        `Pick up your ${activeYear} reflection`}
                    </h2>
                    <p className="text-sm text-zinc-400 leading-relaxed">
                      Your answers are saved automatically. Finish the remaining essential chapters and cover at your own pace to unlock your {activeYear} Story.
                    </p>
                  </>
                ) : (
                  <>
                    <div className="text-xs uppercase tracking-[0.14em] text-zinc-500">
                      10 Essential Chapters · 1 Cover · Go at your own pace
                    </div>
                    <h2 className="font-serif-soft text-2xl sm:text-3xl text-zinc-50 leading-tight">
                      Reflect on {activeYear}
                    </h2>
                    <p className="text-sm text-zinc-400 leading-relaxed">
                      Move through one calm question at a time, in any order you like. Pause anytime and return right where you left off.
                    </p>
                  </>
                )}

                {/* Single Clear Primary CTA + Quiet Secondary Actions */}
                <div className="flex flex-wrap items-center gap-2.5 pt-2">
                  {completion.isComplete ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          sfx.chime();
                          setStoryOpen(true);
                        }}
                        className="inline-flex items-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2.5 text-sm font-medium transition-colors cursor-pointer"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>Read {activeYear} Story</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => jumpToStep(YEARBOOK_CHAPTERS[0].id, 0)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.03] hover:bg-white/[0.08] px-4 py-2.5 text-xs sm:text-sm text-zinc-200 transition-colors cursor-pointer"
                      >
                        <span>Revisit chapters</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleExportMarkdown}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.06] px-3.5 py-2.5 text-xs text-zinc-300 transition-colors cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Export</span>
                      </button>
                    </>
                  ) : completion.hasStarted ? (
                    <>
                      <button
                        type="button"
                        onClick={() => jumpToStep(completion.nextIncompleteStep, 0)}
                        className="inline-flex items-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2.5 text-sm font-medium transition-colors cursor-pointer"
                      >
                        <span>Continue {activeYear}</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                      {completion.totalAnsweredCount >= 3 && (
                        <button
                          type="button"
                          onClick={() => {
                            sfx.tick(520);
                            setStoryOpen(true);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.07] px-3.5 py-2.5 text-xs text-zinc-300 hover:text-zinc-100 transition-colors cursor-pointer"
                        >
                          <Play className="h-3 w-3" />
                          <span>Preview draft</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleExportMarkdown}
                        aria-label={`Export ${activeYear} notes`}
                        title="Export notes (.md)"
                        className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.06] text-zinc-400 hover:text-zinc-100 transition-colors cursor-pointer"
                      >
                        <Download className="h-4 w-4" />
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => jumpToStep(YEARBOOK_CHAPTERS[0].id, 0)}
                      className="inline-flex items-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2.5 text-sm font-medium transition-colors cursor-pointer"
                    >
                      <span>Reflect on {activeYear}</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Quiet Leaving Behind / Carrying Forward preview if filled */}
            {(activeEntry.cover.leavingBehind.trim() ||
              activeEntry.cover.carryingForward.trim()) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-3 border-t border-[var(--border-subtle)]">
                {activeEntry.cover.leavingBehind.trim() && (
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2.5">
                    <div className="text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                      Leaving behind
                    </div>
                    <p className="text-xs sm:text-sm text-zinc-200 mt-0.5 leading-relaxed">
                      {activeEntry.cover.leavingBehind.trim()}
                    </p>
                  </div>
                )}
                {activeEntry.cover.carryingForward.trim() && (
                  <div className="rounded-2xl border border-emerald-400/20 bg-emerald-500/[0.06] px-3.5 py-2.5">
                    <div className="text-[10px] uppercase tracking-[0.14em] text-emerald-300/80">
                      Carrying forward
                    </div>
                    <p className="text-xs sm:text-sm text-zinc-100 mt-0.5 leading-relaxed">
                      {activeEntry.cover.carryingForward.trim()}
                    </p>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Direct Chapter Map - Jump into any chapter or Cover in any order */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <h3 className="text-xs uppercase tracking-[0.16em] text-zinc-500">
                10 Chapters & Cover
              </h3>
              <span className="text-xs text-zinc-500">Jump in anywhere</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {YEARBOOK_CHAPTERS.map((chapter, idx) => {
                const Icon = CHAPTER_ICONS[chapter.id];
                const tone = TONE_ACCENT[chapter.tone];
                const done = isChapterComplete(activeEntry, chapter.id);
                const bonusCount = countChapterBonusAnswers(activeEntry, chapter.id);
                const totalBonus = chapter.prompts.length - 1;

                return (
                  <button
                    key={chapter.id}
                    type="button"
                    onClick={() => jumpToStep(chapter.id, 0)}
                    className="group mirror-card rounded-3xl p-4 text-left hover:border-[var(--border-strong)] transition-all flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border ${
                          done
                            ? "border-emerald-400/35 bg-emerald-500/12 text-emerald-300"
                            : "border-[var(--border-subtle)] bg-white/[0.03]"
                        }`}
                      >
                        {done ? (
                          <Check className="h-4.5 w-4.5" />
                        ) : (
                          <Icon className={`h-4.5 w-4.5 ${tone.icon}`} />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-zinc-500 tabular-nums">
                            {String(idx + 1).padStart(2, "0")}
                          </span>
                          <span className="font-serif-soft text-[17px] text-zinc-100 group-hover:text-zinc-50 truncate">
                            {chapter.title}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-500 mt-0.5">
                          <span className={done ? "text-emerald-300/90" : ""}>
                            {done ? "Essential complete" : "1 essential prompt"}
                          </span>
                          {bonusCount > 0 ? (
                            <span className="text-amber-200/80">
                              · +{bonusCount} bonus
                            </span>
                          ) : (
                            <span>· +{totalBonus} deeper</span>
                          )}
                        </div>
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 text-zinc-500 group-hover:text-zinc-200 group-hover:translate-x-0.5 transition-all shrink-0" />
                  </button>
                );
              })}

              {/* Step 11: Cover & Title Card */}
              <button
                type="button"
                onClick={() => jumpToStep("cover", 0)}
                className="group mirror-card rounded-3xl p-4 text-left hover:border-[var(--border-strong)] transition-all flex items-center justify-between gap-3 sm:col-span-2 cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border ${
                      completion.coverComplete
                        ? "border-emerald-400/35 bg-emerald-500/12 text-emerald-300"
                        : "border-amber-300/25 bg-amber-400/10 text-amber-200"
                    }`}
                  >
                    {completion.coverComplete ? (
                      <Check className="h-4.5 w-4.5" />
                    ) : (
                      <BookOpen className="h-4.5 w-4.5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-zinc-500 tabular-nums">11</span>
                      <span className="font-serif-soft text-[17px] text-zinc-100 group-hover:text-zinc-50 truncate">
                        Cover, Word & Keepsake Details
                      </span>
                    </div>
                    <p className="text-xs text-zinc-500 mt-0.5 truncate">
                      {completion.coverComplete
                        ? activeEntry.cover.oneLineTitle.trim() ||
                          `Word: ${activeEntry.cover.themeWord.trim()}`
                        : `Name ${activeYear} with a word or title, plus optional leaving behind & favorites.`}
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-zinc-500 group-hover:text-zinc-200 group-hover:translate-x-0.5 transition-all shrink-0" />
              </button>
            </div>
          </section>
        </div>
      )}

      {/* ==================== VIEW 2: PIECEMEAL STEP-BY-STEP STUDIO WITH CHAPTER RAIL ==================== */}
      {view === "studio" && (
        <div className="space-y-4">
          {/* Mobile Compact Sticky Chapter Rail Bar (< lg) */}
          <div className="lg:hidden space-y-2">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  flushPendingSave();
                  sfx.tick(490);
                  setView("overview");
                  setMobileRailOpen(false);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.07] px-3 py-1.5 text-xs text-zinc-300 transition-colors cursor-pointer shrink-0"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>{activeYear}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  sfx.tick(510);
                  setMobileRailOpen((v) => !v);
                }}
                aria-expanded={mobileRailOpen}
                className="flex flex-1 items-center justify-center gap-1.5 min-w-0 rounded-full border border-[var(--border-strong)] bg-white/[0.04] hover:bg-white/[0.08] px-2.5 py-1.5 text-xs text-zinc-100 transition-colors cursor-pointer"
              >
                <ListChecks className="h-3.5 w-3.5 text-emerald-300/85 shrink-0" />
                <span className="truncate">
                  {activeChapter
                    ? `${activeStepIndex + 1}. ${activeChapter.title}`
                    : "11. Cover & Title"}
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-zinc-400 shrink-0 transition-transform ${
                    mobileRailOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              <span className="text-xs text-zinc-500 tabular-nums shrink-0">
                {completion.completedSteps}/{completion.totalSteps}
              </span>
            </div>

            {/* Thin calm progress line */}
            <div className="h-1 w-full rounded-full bg-white/[0.06] overflow-hidden">
              <div
                style={{
                  width: `${Math.round(
                    (completion.completedSteps / completion.totalSteps) * 100
                  )}%`,
                }}
                className="h-full rounded-full bg-emerald-400/75 transition-[width] duration-300"
              />
            </div>

            {/* Mobile Chapter Jump Sheet */}
            <AnimatePresence initial={false}>
              {mobileRailOpen && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.2, ease: EASE_PEACE }}
                  className="overflow-hidden"
                >
                  <div className="mirror-card rounded-3xl p-3 space-y-2">
                    <div className="flex items-center justify-between px-2 pt-0.5">
                      <span className="text-[11px] uppercase tracking-[0.14em] text-zinc-500">
                        Jump to any chapter
                      </span>
                      <button
                        type="button"
                        onClick={() => setMobileRailOpen(false)}
                        aria-label="Close chapters list"
                        className="p-1 text-zinc-400 hover:text-zinc-100 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {renderChapterRailItems()}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Desktop 2-Column Split: Left Sticky Chapter Rail + Right Piecemeal Stage */}
          <div className="lg:grid lg:grid-cols-[264px_minmax(0,1fr)] lg:gap-8 lg:items-start">
            {/* Left Chapter Rail (lg+) */}
            <aside
              aria-label="Yearbook chapter navigation"
              className="hidden lg:block sticky top-6 space-y-4"
            >
              <button
                type="button"
                onClick={() => {
                  flushPendingSave();
                  sfx.tick(490);
                  setView("overview");
                }}
                className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-100 transition-colors cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to {activeYear} overview</span>
              </button>

              <div className="mirror-card rounded-3xl p-3.5 space-y-3">
                <div className="px-2 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-serif-soft text-lg text-zinc-100 tabular-nums">
                      {activeYear}
                    </span>
                    <span className="text-[11px] text-zinc-400 tabular-nums">
                      {completion.completedSteps} of {completion.totalSteps}
                    </span>
                  </div>
                  <div className="h-1 w-full rounded-full bg-white/[0.06] overflow-hidden">
                    <div
                      style={{
                        width: `${Math.round(
                          (completion.completedSteps / completion.totalSteps) * 100
                        )}%`,
                      }}
                      className="h-full rounded-full bg-emerald-400/75 transition-[width] duration-300"
                    />
                  </div>
                </div>

                {renderChapterRailItems()}

                {completion.isComplete && (
                  <div className="pt-2 border-t border-[var(--border-subtle)]">
                    <button
                      type="button"
                      onClick={() => {
                        flushPendingSave();
                        sfx.chime();
                        setStoryOpen(true);
                      }}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer"
                    >
                      <Play className="h-3 w-3 fill-current" />
                      <span>Read {activeYear} Story</span>
                    </button>
                  </div>
                )}
              </div>
            </aside>

            {/* Right Focused Piecemeal Stage (ONE single prompt or Cover at a time) */}
            <div className="min-w-0 max-w-2xl space-y-3.5 relative">
              {/* Tier 3: Calm Keepsake Ceremony Banner when all 11 essential steps complete */}
              <AnimatePresence>
                {yearCompleteBanner && completion.isComplete && (
                  <motion.div
                    initial={{ opacity: 0, y: -8, scale: 0.99 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.99 }}
                    transition={{ duration: 0.32, ease: EASE_PEACE }}
                    className="relative overflow-hidden rounded-3xl border border-emerald-400/35 bg-gradient-to-br from-emerald-500/[0.11] via-[var(--bg-surface)] to-amber-400/[0.08] p-5 sm:p-6 shadow-[0_14px_40px_-16px_rgba(153,167,141,0.35)]"
                  >
                    {/* Edge-only soft drifting fireflies (never obstructing center text) */}
                    {!prefersReducedMotion && (
                      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
                        {EDGE_MOTES_COMPLETE.map((m, idx) => (
                          <motion.span
                            key={idx}
                            style={{ left: m.left, top: m.top }}
                            initial={{ opacity: 0, scale: 0.6, x: 0, y: 0 }}
                            animate={{
                              opacity: [0, 0.7, 0.35, 0],
                              scale: [0.6, 1.15, 0.9, 0.6],
                              x: [0, m.dx],
                              y: [0, m.dy],
                            }}
                            transition={{
                              duration: 3.4,
                              delay: m.delay,
                              repeat: Infinity,
                              repeatDelay: 0.6,
                              ease: "easeInOut",
                            }}
                            className={`absolute h-1.5 w-1.5 rounded-full ${
                              idx % 2 === 0
                                ? "bg-emerald-300/80 shadow-[0_0_10px_rgba(153,167,141,0.6)]"
                                : "bg-amber-200/80 shadow-[0_0_10px_rgba(212,189,160,0.55)]"
                            }`}
                          />
                        ))}
                      </div>
                    )}

                    <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.15em] text-emerald-300/90">
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>{activeYear} Keepsake Complete</span>
                        </div>
                        <h3 className="font-serif-soft text-xl sm:text-2xl text-zinc-50 leading-snug">
                          Your {activeYear} Yearbook is complete.
                        </h3>
                        <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                          All 10 chapters and your cover are saved privately
                          {completion.bonusAnsweredCount > 0
                            ? `, plus ${completion.bonusAnsweredCount} deeper observation${
                                completion.bonusAnsweredCount === 1 ? "" : "s"
                              }.`
                            : "."}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            flushPendingSave();
                            sfx.chime();
                            setYearCompleteBanner(false);
                            setStoryOpen(true);
                          }}
                          className="inline-flex items-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer"
                        >
                          <Play className="h-3.5 w-3.5 fill-current" />
                          <span>Read {activeYear} Story</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setYearCompleteBanner(false)}
                          className="rounded-full border border-[var(--border-subtle)] bg-white/[0.03] hover:bg-white/[0.07] px-3 py-2 text-xs text-zinc-300 transition-colors cursor-pointer"
                        >
                          Keep writing
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Tier 2: Quiet Non-Blocking Chapter Settled Ribbon */}
              <AnimatePresence>
                {chapterSettleNotice && !yearCompleteBanner && (
                  <motion.div
                    key={chapterSettleNotice.id}
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.24, ease: EASE_PEACE }}
                    role="status"
                    aria-live="polite"
                    className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-400/25 bg-emerald-500/[0.08] px-4 py-2.5 text-xs text-emerald-100"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <Check className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
                      <span className="truncate">
                        {chapterSettleNotice.label} settled
                      </span>
                    </span>
                    <span className="text-[11px] text-emerald-200/80 tabular-nums shrink-0">
                      {chapterSettleNotice.completedSteps} of {chapterSettleNotice.totalSteps}
                    </span>
                  </motion.div>
                )}
              </AnimatePresence>

              {activeChapter && activePrompt ? (() => {
                const Icon = CHAPTER_ICONS[activeChapter.id];
                const tone = TONE_ACCENT[activeChapter.tone];
                const bonusPrompts = activeChapter.prompts.filter((p) => !p.essential);
                const isEssentialPrompt = activePrompt.essential;
                const bonusPosition = isEssentialPrompt
                  ? 0
                  : activePromptIndex; // 1-based index among bonus prompts
                const currentText = activeEntry.answers[activePrompt.id]?.text || "";
                const otherYearAnswers = getOtherYearAnswers(activePrompt.id);
                const hasMoreBonus =
                  !isEssentialPrompt &&
                  activePromptIndex < activeChapter.prompts.length - 1;
                const nextStep =
                  activeStepIndex < ORDERED_STEPS.length - 1
                    ? ORDERED_STEPS[activeStepIndex + 1]
                    : null;
                const prevStep =
                  activeStepIndex > 0 ? ORDERED_STEPS[activeStepIndex - 1] : null;
                const nextStepLabel =
                  nextStep === "cover"
                    ? "Cover & Title"
                    : nextStep
                      ? YEARBOOK_CHAPTER_MAP.get(nextStep)?.title || "Next chapter"
                      : null;

                return (
                  <motion.div
                    key={`${activeYear}-${activeChapter.id}-${activePrompt.id}`}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, ease: EASE_PEACE }}
                    className="space-y-4"
                  >
                    {/* Focused Single-Prompt Card */}
                    <section
                      className={`relative mirror-card rounded-3xl p-5 sm:p-7 space-y-5 transition-[border-color,box-shadow] duration-500 ${
                        chapterSettleNotice?.stepId === activeChapter.id
                          ? "border-emerald-400/35 shadow-[0_0_28px_-12px_rgba(153,167,141,0.35)]"
                          : ""
                      }`}
                    >
                      {/* Tier 2 subtle edge-only light motes on chapter settle */}
                      {chapterSettleNotice?.stepId === activeChapter.id && !prefersReducedMotion && (
                        <div
                          key={`motes-${chapterSettleNotice.id}`}
                          aria-hidden
                          className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl"
                        >
                          {EDGE_MOTES_CHAPTER.map((m, idx) => (
                            <motion.span
                              key={idx}
                              style={{ left: m.left, top: m.top }}
                              initial={{ opacity: 0, scale: 0.6, x: 0, y: 0 }}
                              animate={{
                                opacity: [0, 0.75, 0],
                                scale: [0.6, 1.1, 0.7],
                                x: [0, m.dx],
                                y: [0, m.dy],
                              }}
                              transition={{
                                duration: 1.5,
                                delay: m.delay,
                                ease: "easeOut",
                              }}
                              className={`absolute h-1.5 w-1.5 rounded-full ${
                                idx % 2 === 0
                                  ? "bg-emerald-300/80"
                                  : "bg-amber-200/75"
                              }`}
                            />
                          ))}
                        </div>
                      )}
                      {/* Chapter Context + Essential/Bonus Pill + Saved Notice */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-white/[0.03]">
                            <Icon className={`h-4 w-4 ${tone.icon}`} />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-zinc-200 truncate">
                              {activeChapter.title}
                            </div>
                            <div className="text-[11px] text-zinc-500 truncate">
                              {activeChapter.subtitle}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {savedNotice && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300/90">
                              <Check className="h-3 w-3" />
                              Saved
                            </span>
                          )}
                          {!isEssentialPrompt && (
                            <span className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-white/[0.03] px-2.5 py-0.5 text-[11px] text-zinc-400">
                              Optional · {bonusPosition}/{bonusPrompts.length}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Quiet Sub-Prompt Switcher within this chapter (Essential + Bonus pills) */}
                      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                        {activeChapter.prompts.map((p, idx) => {
                          const answered =
                            (activeEntry.answers[p.id]?.text?.trim().length || 0) > 0;
                          const selected = idx === activePromptIndex;
                          const blooming = promptBloomId === p.id;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                flushPendingSave();
                                sfx.tick(500);
                                setActivePromptIndex(idx);
                                setPeekOpen(false);
                              }}
                              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] whitespace-nowrap transition-all duration-300 shrink-0 cursor-pointer ${
                                blooming
                                  ? "bg-emerald-500/18 text-emerald-100 border border-emerald-400/50 ring-2 ring-emerald-400/25 font-medium"
                                  : selected
                                    ? "bg-white/[0.12] text-zinc-50 font-medium border border-[var(--border-strong)]"
                                    : "border border-[var(--border-subtle)] bg-white/[0.015] text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.05]"
                              }`}
                            >
                              {answered ? (
                                <Check className="h-2.5 w-2.5 text-emerald-300" />
                              ) : (
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    p.essential ? "bg-amber-300/75" : "bg-zinc-600"
                                  }`}
                                />
                              )}
                              <span>{p.essential ? "Essential" : `Bonus ${idx}`}</span>
                            </button>
                          );
                        })}
                      </div>

                      {/* The Single Focused Question */}
                      <div className="space-y-2 pt-1">
                        <h2 className="font-serif-soft text-xl sm:text-[1.6rem] text-zinc-50 leading-snug">
                          {activePrompt.question}
                        </h2>
                        {activePrompt.hint && (
                          <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                            {activePrompt.hint}
                          </p>
                        )}
                      </div>

                      {/* Optional Helper Pills: Peek at Last Year + Memory Whispers */}
                      {(otherYearAnswers.length > 0 || activeWhispers.length > 0) && (
                        <div className="space-y-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            {otherYearAnswers.length > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  sfx.tick(510);
                                  setPeekOpen((v) => !v);
                                }}
                                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.06] px-3 py-1.5 text-xs text-zinc-300 transition-colors cursor-pointer"
                              >
                                {peekOpen ? (
                                  <EyeOff className="h-3.5 w-3.5 opacity-80" />
                                ) : (
                                  <Eye className="h-3.5 w-3.5 opacity-80" />
                                )}
                                <span>
                                  {peekOpen
                                    ? "Hide past year"
                                    : otherYearAnswers.length === 1
                                      ? `Peek at ${otherYearAnswers[0].year}`
                                      : `Peek at ${otherYearAnswers.length} past years`}
                                </span>
                              </button>
                            )}

                            {activeWhispers.length > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  sfx.tick(510);
                                  setWhispersOpen((v) => !v);
                                }}
                                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.06] px-3 py-1.5 text-xs text-zinc-300 transition-colors cursor-pointer"
                              >
                                <Sparkles className="h-3.5 w-3.5 text-amber-200/80" />
                                <span>
                                  {activeChapter.whisperTitle} ({activeWhispers.length})
                                </span>
                                <ChevronDown
                                  className={`h-3.5 w-3.5 transition-transform ${
                                    whispersOpen ? "rotate-180" : ""
                                  }`}
                                />
                              </button>
                            )}
                          </div>

                          <AnimatePresence initial={false}>
                            {peekOpen && otherYearAnswers.length > 0 && (
                              <motion.div
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: "auto" }}
                                exit={{ opacity: 0, height: 0 }}
                                transition={{ duration: 0.2, ease: EASE_PEACE }}
                                className="overflow-hidden"
                              >
                                <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-3 space-y-2.5">
                                  {otherYearAnswers.map((prev) => (
                                    <div key={prev.year} className="space-y-1">
                                      <div className="text-[11px] font-medium uppercase tracking-[0.12em] text-amber-200/80">
                                        In {prev.year}, you wrote
                                      </div>
                                      <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed whitespace-pre-wrap">
                                        {prev.text}
                                      </p>
                                    </div>
                                  ))}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>

                          <AnimatePresence initial={false}>
                            {whispersOpen && activeWhispers.length > 0 && (
                              <motion.div
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: "auto" }}
                                exit={{ opacity: 0, height: 0 }}
                                transition={{ duration: 0.2, ease: EASE_PEACE }}
                                className="overflow-hidden"
                              >
                                <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-3.5 space-y-2">
                                  <p className="text-[11px] text-zinc-400">
                                    Tap any note from {activeYear} to bring it into your reflection:
                                  </p>
                                  <div className="flex flex-wrap gap-1.5">
                                    {activeWhispers.map((item) => (
                                      <button
                                        key={item.id}
                                        type="button"
                                        onClick={() => handleInsertWhisper(item)}
                                        className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.03] hover:bg-white/[0.08] px-3 py-1.5 text-left text-xs text-zinc-200 transition-colors cursor-pointer max-w-full"
                                      >
                                        <span className="line-clamp-1">{item.label}</span>
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      )}

                      {/* Single Calm Writing Area */}
                      <AutoGrowTextarea
                        value={currentText}
                        onChange={(text) => updateAnswer(activePrompt.id, text)}
                        onBlur={flushPendingSave}
                        ariaLabel={activePrompt.question}
                        placeholder="Write as little or as much as feels honest..."
                        minRows={5}
                      />

                      {/* Clean Piecemeal Step Controls */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
                        <div className="flex items-center gap-2">
                          {!isEssentialPrompt ? (
                            <button
                              type="button"
                              onClick={() => {
                                flushPendingSave();
                                sfx.tick(490);
                                setActivePromptIndex((i) => Math.max(0, i - 1));
                                setPeekOpen(false);
                              }}
                              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.07] px-3.5 py-2 text-xs text-zinc-300 transition-colors cursor-pointer"
                            >
                              <ArrowLeft className="h-3.5 w-3.5" />
                              <span>
                                {activePromptIndex === 1 ? "Back to Essential" : "Prev bonus"}
                              </span>
                            </button>
                          ) : prevStep ? (
                            <button
                              type="button"
                              onClick={() => jumpToStep(prevStep, 0)}
                              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.07] px-3.5 py-2 text-xs text-zinc-300 transition-colors cursor-pointer"
                            >
                              <ArrowLeft className="h-3.5 w-3.5" />
                              <span>Previous</span>
                            </button>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2">
                          {isEssentialPrompt && bonusPrompts.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                flushPendingSave();
                                sfx.tick(510);
                                setActivePromptIndex(1);
                                setPeekOpen(false);
                              }}
                              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.07] px-3.5 py-2 text-xs text-zinc-300 hover:text-zinc-100 transition-colors cursor-pointer"
                            >
                              <Layers className="h-3.5 w-3.5 opacity-80" />
                              <span>Go deeper (+{bonusPrompts.length})</span>
                            </button>
                          )}

                          {hasMoreBonus && (
                            <button
                              type="button"
                              onClick={() => {
                                flushPendingSave();
                                sfx.tick(510);
                                setActivePromptIndex((i) => i + 1);
                                setPeekOpen(false);
                              }}
                              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.04] hover:bg-white/[0.09] px-3.5 py-2 text-xs text-zinc-100 transition-colors cursor-pointer"
                            >
                              <span>Next bonus</span>
                              <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                          )}

                          {nextStep && (
                            <button
                              type="button"
                              onClick={() => jumpToStep(nextStep, 0)}
                              className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer"
                            >
                              <span>
                                {nextStep === "cover"
                                  ? "Finish Cover"
                                  : `Next · ${nextStepLabel}`}
                              </span>
                              <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </section>
                  </motion.div>
                );
              })() : (
                /* ==================== STEP 11: YEAR COVER & TITLE STAGE ==================== */
                <motion.div
                  key={`${activeYear}-cover-step`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: EASE_PEACE }}
                  className="space-y-4"
                >
                  <section className="mirror-card rounded-3xl p-5 sm:p-7 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-300/25 bg-amber-400/10 text-amber-200">
                          <BookOpen className="h-4 w-4" />
                        </div>
                        <div>
                          <div className="text-xs font-medium text-zinc-200">
                            Cover & Title
                          </div>
                          <div className="text-[11px] text-zinc-500">
                            Step 11 of 11 · {activeYear}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {savedNotice && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300/90">
                            <Check className="h-3 w-3" />
                            Saved
                          </span>
                        )}
                        <span className="inline-flex items-center rounded-full border border-amber-300/25 bg-amber-400/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-200">
                          Essential
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <h2 className="font-serif-soft text-xl sm:text-[1.6rem] text-zinc-50 leading-snug">
                        How would you name {activeYear}?
                      </h2>
                      <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                        Add a single word, a chapter title, or both to complete your {activeYear} cover.
                      </p>
                    </div>

                    {/* Essential Cover Inputs */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <label className="space-y-1.5 block">
                        <span className="text-xs text-zinc-300">One word or theme</span>
                        <input
                          type="text"
                          value={activeEntry.cover.themeWord}
                          onChange={(e) =>
                            updateCoverField((c) => ({ ...c, themeWord: e.target.value }))
                          }
                          onBlur={flushPendingSave}
                          placeholder="e.g. Grounding, Honesty"
                          className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-3.5 py-2.5 text-base sm:text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[var(--composer-focus-border)] focus:outline-none"
                        />
                      </label>
                      <label className="space-y-1.5 block">
                        <span className="text-xs text-zinc-300">Chapter title</span>
                        <input
                          type="text"
                          value={activeEntry.cover.oneLineTitle}
                          onChange={(e) =>
                            updateCoverField((c) => ({ ...c, oneLineTitle: e.target.value }))
                          }
                          onBlur={flushPendingSave}
                          placeholder="e.g. The year I slowed down"
                          className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-3.5 py-2.5 text-base sm:text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[var(--composer-focus-border)] focus:outline-none"
                        />
                      </label>
                    </div>

                    {/* Optional Bonus Keepsake Details (collapsed by default to keep cognitive load low) */}
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          sfx.tick(500);
                          setCoverExtrasOpen((v) => !v);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.06] px-3.5 py-1.5 text-xs text-zinc-300 transition-colors cursor-pointer"
                      >
                        <Layers className="h-3.5 w-3.5 opacity-80" />
                        <span>
                          {coverExtrasOpen
                            ? "Hide optional keepsake details"
                            : "Add leaving behind, carrying forward & favorites (optional)"}
                        </span>
                        <ChevronDown
                          className={`h-3.5 w-3.5 transition-transform ${
                            coverExtrasOpen ? "rotate-180" : ""
                          }`}
                        />
                      </button>

                      <AnimatePresence initial={false}>
                        {coverExtrasOpen && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: "auto" }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.22, ease: EASE_PEACE }}
                            className="overflow-hidden"
                          >
                            <div className="space-y-3.5 pt-4">
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <label className="space-y-1.5 block">
                                  <span className="text-xs text-zinc-400">Leaving behind</span>
                                  <input
                                    type="text"
                                    value={activeEntry.cover.leavingBehind}
                                    onChange={(e) =>
                                      updateCoverField((c) => ({
                                        ...c,
                                        leavingBehind: e.target.value,
                                      }))
                                    }
                                    onBlur={flushPendingSave}
                                    placeholder="e.g. Apologizing for rest"
                                    className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-3.5 py-2.5 text-base sm:text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[var(--composer-focus-border)] focus:outline-none"
                                  />
                                </label>
                                <label className="space-y-1.5 block">
                                  <span className="text-xs text-zinc-400">Carrying forward</span>
                                  <input
                                    type="text"
                                    value={activeEntry.cover.carryingForward}
                                    onChange={(e) =>
                                      updateCoverField((c) => ({
                                        ...c,
                                        carryingForward: e.target.value,
                                      }))
                                    }
                                    onBlur={flushPendingSave}
                                    placeholder="e.g. Slow mornings & direct asks"
                                    className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-3.5 py-2.5 text-base sm:text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[var(--composer-focus-border)] focus:outline-none"
                                  />
                                </label>
                              </div>

                              <label className="space-y-1.5 block">
                                <span className="text-xs text-zinc-400">
                                  A favorite memory from {activeYear}
                                </span>
                                <input
                                  type="text"
                                  value={activeEntry.cover.favoriteMemory}
                                  onChange={(e) =>
                                    updateCoverField((c) => ({
                                      ...c,
                                      favoriteMemory: e.target.value,
                                    }))
                                  }
                                  onBlur={flushPendingSave}
                                  placeholder="A moment you never want to forget..."
                                  className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-3.5 py-2.5 text-base sm:text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[var(--composer-focus-border)] focus:outline-none"
                                />
                              </label>

                              <div className="space-y-2 pt-1">
                                <p className="text-[11px] uppercase tracking-[0.14em] text-zinc-500">
                                  Culture & small anchors
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                  <input
                                    type="text"
                                    value={activeEntry.cover.favorites.bookOrRead}
                                    onChange={(e) =>
                                      updateCoverField((c) => ({
                                        ...c,
                                        favorites: {
                                          ...c.favorites,
                                          bookOrRead: e.target.value,
                                        },
                                      }))
                                    }
                                    onBlur={flushPendingSave}
                                    placeholder="Favorite book or read"
                                    aria-label="Favorite book or read"
                                    className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-3.5 py-2 text-base sm:text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[var(--composer-focus-border)] focus:outline-none"
                                  />
                                  <input
                                    type="text"
                                    value={activeEntry.cover.favorites.songOrAlbum}
                                    onChange={(e) =>
                                      updateCoverField((c) => ({
                                        ...c,
                                        favorites: {
                                          ...c.favorites,
                                          songOrAlbum: e.target.value,
                                        },
                                      }))
                                    }
                                    onBlur={flushPendingSave}
                                    placeholder="Song or album on repeat"
                                    aria-label="Song or album on repeat"
                                    className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-3.5 py-2 text-base sm:text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[var(--composer-focus-border)] focus:outline-none"
                                  />
                                  <input
                                    type="text"
                                    value={activeEntry.cover.favorites.showOrFilm}
                                    onChange={(e) =>
                                      updateCoverField((c) => ({
                                        ...c,
                                        favorites: {
                                          ...c.favorites,
                                          showOrFilm: e.target.value,
                                        },
                                      }))
                                    }
                                    onBlur={flushPendingSave}
                                    placeholder="Favorite show or film"
                                    aria-label="Favorite show or film"
                                    className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-3.5 py-2 text-base sm:text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[var(--composer-focus-border)] focus:outline-none"
                                  />
                                  <input
                                    type="text"
                                    value={activeEntry.cover.favorites.smallJoy}
                                    onChange={(e) =>
                                      updateCoverField((c) => ({
                                        ...c,
                                        favorites: {
                                          ...c.favorites,
                                          smallJoy: e.target.value,
                                        },
                                      }))
                                    }
                                    onBlur={flushPendingSave}
                                    placeholder="Small everyday joy"
                                    aria-label="Small everyday joy"
                                    className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-3.5 py-2 text-base sm:text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[var(--composer-focus-border)] focus:outline-none"
                                  />
                                </div>
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>

                    {/* Cover Bottom Controls */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--border-subtle)]">
                      <button
                        type="button"
                        onClick={() =>
                          jumpToStep(YEARBOOK_CHAPTERS[YEARBOOK_CHAPTERS.length - 1].id, 0)
                        }
                        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.07] px-3.5 py-2 text-xs text-zinc-300 transition-colors cursor-pointer"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        <span>Previous</span>
                      </button>

                      {completion.isComplete ? (
                        <button
                          type="button"
                          onClick={() => {
                            flushPendingSave();
                            sfx.chime();
                            setView("overview");
                            setStoryOpen(true);
                          }}
                          className="inline-flex items-center gap-2 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer"
                        >
                          <Play className="h-3.5 w-3.5 fill-current" />
                          <span>Read {activeYear} Story</span>
                        </button>
                      ) : nextRemainingStepAfterCurrent ? (
                        <button
                          type="button"
                          onClick={() => jumpToStep(nextRemainingStepAfterCurrent, 0)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer"
                        >
                          <span>
                            Finish {completion.totalSteps - completion.completedSteps} remaining
                          </span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            flushPendingSave();
                            sfx.tick(520);
                            setView("overview");
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.05] hover:bg-white/[0.1] px-4 py-2 text-xs sm:text-sm text-zinc-100 transition-colors cursor-pointer"
                        >
                          <span>Save & return</span>
                        </button>
                      )}
                    </div>
                  </section>
                </motion.div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== VIEW 3: ACROSS YEARS (5-YEAR DIARY LENS) ==================== */}
      {view === "compare" && (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-white/[0.02] p-0.5 self-start">
              {(
                [
                  { id: "answered", label: "Answered" },
                  { id: "all", label: "All prompts" },
                ] as { id: "answered" | "all"; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    sfx.tick(500);
                    setCompareFilter(tab.id);
                  }}
                  className={`rounded-full px-3 py-1 text-xs transition-colors cursor-pointer ${
                    compareFilter === tab.id
                      ? "bg-white/[0.12] text-zinc-50 font-medium"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <button
                type="button"
                onClick={() => {
                  sfx.tick(490);
                  setCompareChapter("all");
                }}
                className={`rounded-full px-3 py-1 text-xs shrink-0 transition-colors cursor-pointer ${
                  compareChapter === "all"
                    ? "bg-white/[0.12] text-zinc-50 font-medium"
                    : "border border-[var(--border-subtle)] text-zinc-400 hover:text-zinc-200"
                }`}
              >
                All chapters
              </button>
              {YEARBOOK_CHAPTERS.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => {
                    sfx.tick(490);
                    setCompareChapter(ch.id);
                  }}
                  className={`rounded-full px-3 py-1 text-xs shrink-0 transition-colors cursor-pointer ${
                    compareChapter === ch.id
                      ? "bg-white/[0.12] text-zinc-50 font-medium"
                      : "border border-[var(--border-subtle)] text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {ch.title}
                </button>
              ))}
            </div>
          </div>

          {compareRows.length === 0 ? (
            <div className="mirror-card rounded-3xl p-8 text-center space-y-3">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-white/[0.03] text-amber-200/85">
                <BookOpen className="h-5 w-5" />
              </div>
              <p className="font-serif-soft text-xl text-zinc-100">
                Your year-to-year timeline starts with one honest line
              </p>
              <p className="text-sm text-zinc-400 max-w-md mx-auto leading-relaxed">
                As you reflect across {currentCalendarYear - 1}, {currentCalendarYear}, and future years, every year stacks here so you can watch how you evolve.
              </p>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => jumpToStep(completion.nextIncompleteStep, 0)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer"
                >
                  <span>
                    {completion.hasStarted
                      ? `Continue ${activeYear}`
                      : `Reflect on ${activeYear}`}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3.5">
              {compareRows.map(({ prompt, byYear }) => {
                const chapter = YEARBOOK_CHAPTER_MAP.get(prompt.chapterId);
                const hasActiveYear = byYear.some((x) => x.year === activeYear);
                const promptIndexInChapter = chapter
                  ? Math.max(
                      0,
                      chapter.prompts.findIndex((p) => p.id === prompt.id)
                    )
                  : 0;

                return (
                  <article
                    key={prompt.id}
                    className="mirror-card rounded-3xl p-4 sm:p-5 space-y-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        {chapter && (
                          <span className="text-[11px] uppercase tracking-[0.14em] text-zinc-500">
                            {chapter.title}
                          </span>
                        )}
                        <span className="text-[10px] text-zinc-500">
                          · {prompt.essential ? "Essential" : "Bonus"}
                        </span>
                      </div>
                      <h3 className="text-[15px] sm:text-base font-medium text-zinc-100 leading-snug">
                        {prompt.question}
                      </h3>
                    </div>

                    {byYear.length > 0 ? (
                      <div className="space-y-2.5 border-l border-[var(--border-strong)] pl-3.5">
                        {byYear.map((row) => (
                          <div key={row.year} className="space-y-0.5">
                            <div className="text-xs font-medium text-amber-200/85 tabular-nums">
                              {row.year}
                            </div>
                            <p className="text-sm text-zinc-200 leading-relaxed whitespace-pre-wrap">
                              {row.text}
                            </p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-zinc-500">No reflections saved yet.</p>
                    )}

                    {!hasActiveYear && (
                      <button
                        type="button"
                        onClick={() =>
                          jumpToStep(prompt.chapterId, promptIndexInChapter)
                        }
                        className="inline-flex items-center gap-1.5 text-xs text-emerald-300/90 hover:text-emerald-200 transition-colors cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add your {activeYear} answer</span>
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ==================== STORY DECK PLAYBACK ==================== */}
      {storyOpen && (
        <ReviewStoryDeck
          open={storyOpen}
          slides={storySlides}
          storyLabel={`${activeYear} Yearbook`}
          onClose={() => setStoryOpen(false)}
          onOpenTrends={() => {
            setStoryOpen(false);
            window.dispatchEvent(
              new CustomEvent("lovemyself:journey-tab", {
                detail: { tab: "trends" },
              })
            );
          }}
        />
      )}
    </div>
  );
}
