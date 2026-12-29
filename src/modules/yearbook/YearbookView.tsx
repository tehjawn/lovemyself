"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, motion } from "framer-motion";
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
  Pencil,
  Play,
  Plus,
  Shield,
  Sparkles,
  Sun,
  Users,
  Wind,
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
  QUICK_YEARBOOK_PROMPTS,
  YEARBOOK_CHAPTERS,
  YEARBOOK_CHAPTER_MAP,
} from "./prompts";
import {
  buildYearbookStorySlides,
  countAnsweredPrompts,
  createEmptyYearbookEntry,
  exportYearbookMarkdown,
  hasCoverContent,
  hydrateYearbookFromServer,
  loadYearbookStore,
  persistYearbookEntry,
} from "./storage";
import type {
  YearbookChapter,
  YearbookChapterId,
  YearbookCover,
  YearbookEntry,
  YearbookPrompt,
  YearbookStore,
  YearbookWhisperSource,
} from "./types";

const ReviewStoryDeck = dynamic(
  () => import("@/components/ReviewStoryDeck").then((m) => m.ReviewStoryDeck),
  { ssr: false }
);

type YearbookPace = "quick" | "chapters" | "compare";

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
  onFocus,
  placeholder,
  ariaLabel,
  minRows = 3,
}: {
  value: string;
  onChange: (next: string) => void;
  onBlur?: () => void;
  onFocus?: () => void;
  placeholder: string;
  ariaLabel: string;
  minRows?: number;
}) {
  const ref = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.max(el.scrollHeight, minRows * 26)}px`;
  }, [value, minRows]);

  return (
    <textarea
      ref={ref}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onBlur}
      onFocus={onFocus}
      rows={minRows}
      aria-label={ariaLabel}
      placeholder={placeholder}
      className="w-full resize-none rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-3.5 py-3 text-base sm:text-[15px] leading-relaxed text-zinc-100 placeholder:text-zinc-500/80 focus:border-[var(--composer-focus-border)] focus:bg-[var(--composer-focus-bg)] focus:outline-none transition-colors"
    />
  );
}

/** Individual prompt composer card with hidden-by-default "Peek at last year" toggle */
function YearbookPromptCard({
  prompt,
  activeYear,
  value,
  otherYearAnswers,
  savedHint,
  showChapterBadge = false,
  onChange,
  onBlur,
  onFocus,
  onOpenCompare,
}: {
  prompt: YearbookPrompt;
  activeYear: number;
  value: string;
  otherYearAnswers: { year: number; text: string }[];
  savedHint: boolean;
  showChapterBadge?: boolean;
  onChange: (next: string) => void;
  onBlur: () => void;
  onFocus?: () => void;
  onOpenCompare?: () => void;
}) {
  const [peekOpen, setPeekOpen] = useState(false);
  const chapter = YEARBOOK_CHAPTER_MAP.get(prompt.chapterId);

  // Reset peek state whenever switching active years so last year stays hidden until tapped
  useEffect(() => {
    setPeekOpen(false);
  }, [activeYear]);

  const previousLabel =
    otherYearAnswers.length === 1
      ? `Peek at ${otherYearAnswers[0].year}`
      : `Peek at ${otherYearAnswers.length} other years`;

  return (
    <article className="mirror-card rounded-3xl p-4 sm:p-5 space-y-3">
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {showChapterBadge && chapter ? (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                TONE_ACCENT[chapter.tone].pill
              }`}
            >
              {prompt.quickLabel || chapter.title}
            </span>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2 ml-auto">
            {savedHint && (
              <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300/85">
                <Check className="h-3 w-3" />
                Saved
              </span>
            )}
            {otherYearAnswers.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  sfx.tick(520);
                  setPeekOpen((v) => !v);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.06] px-2.5 py-1 text-[11px] text-zinc-300 hover:text-zinc-100 transition-colors cursor-pointer"
              >
                {peekOpen ? (
                  <EyeOff className="h-3 w-3 opacity-80" />
                ) : (
                  <Eye className="h-3 w-3 opacity-80" />
                )}
                <span>{peekOpen ? "Hide past" : previousLabel}</span>
              </button>
            )}
          </div>
        </div>

        <h3 className="text-[15px] sm:text-base font-medium text-zinc-100 leading-snug">
          {prompt.question}
        </h3>
        {prompt.hint && (
          <p className="text-xs text-zinc-500 leading-relaxed">{prompt.hint}</p>
        )}
      </div>

      {/* Hidden-by-default past year answer peek so last year doesn't bias your first thought */}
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
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-amber-200/80">
                      In {prev.year}, you wrote
                    </span>
                    {onOpenCompare && (
                      <button
                        type="button"
                        onClick={onOpenCompare}
                        className="text-[11px] text-zinc-400 hover:text-zinc-100 transition-colors cursor-pointer"
                      >
                        Compare all
                      </button>
                    )}
                  </div>
                  <p className="text-xs sm:text-[13px] text-zinc-300 leading-relaxed whitespace-pre-wrap">
                    {prev.text}
                  </p>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AutoGrowTextarea
        value={value}
        onChange={onChange}
        onBlur={onBlur}
        onFocus={onFocus}
        ariaLabel={prompt.question}
        placeholder="Write as little or as much as feels honest..."
      />
    </article>
  );
}

export function YearbookView() {
  const currentCalendarYear = useMemo(() => new Date().getFullYear(), []);
  const [store, setStore] = useState<YearbookStore>({ version: 1, entries: {} });
  const [activeYear, setActiveYear] = useState<number>(currentCalendarYear);
  const [pace, setPace] = useState<YearbookPace>("chapters");
  const [openChapterId, setOpenChapterId] = useState<YearbookChapterId | null>(null);
  const [showDeeperMap, setShowDeeperMap] = useState<Record<string, boolean>>({});
  const [coverEditing, setCoverEditing] = useState(false);
  const [addYearOpen, setAddYearOpen] = useState(false);
  const [storyOpen, setStoryOpen] = useState(false);
  const [whispersOpen, setWhispersOpen] = useState(false);
  const [notes, setNotes] = useState<YearNotesDataset>(EMPTY_NOTES);
  const [lastFocusedPromptId, setLastFocusedPromptId] = useState<string | null>(null);
  const [savedPromptId, setSavedPromptId] = useState<string | null>(null);
  const [compareFilter, setCompareFilter] = useState<"answered" | "all">("answered");
  const [compareChapter, setCompareChapter] = useState<YearbookChapterId | "all">("all");

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedBadgeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingEntryRef = useRef<YearbookEntry | null>(null);

  // Hydrate yearbook from localStorage + local SQLite (when running locally) + cloud sync events
  useEffect(() => {
    setStore(loadYearbookStore());
    void hydrateYearbookFromServer().then((merged) => {
      setStore(merged);
    });

    const onCloudSynced = () => {
      setStore(loadYearbookStore());
    };
    window.addEventListener(CLOUD_SYNCED_EVENT, onCloudSynced);
    return () => {
      window.removeEventListener(CLOUD_SYNCED_EVENT, onCloudSynced);
    };
  }, []);

  // Load Memory Whispers dataset lazily (wins, feeling words, patterns, epiphanies, circle)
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

  const flushPendingSave = useCallback(() => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (pendingEntryRef.current) {
      const toSave = pendingEntryRef.current;
      pendingEntryRef.current = null;
      void persistYearbookEntry(toSave);
    }
  }, []);

  const schedulePersist = useCallback((nextEntry: YearbookEntry, badgePromptId?: string) => {
    pendingEntryRef.current = nextEntry;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      if (pendingEntryRef.current) {
        const toSave = pendingEntryRef.current;
        pendingEntryRef.current = null;
        void persistYearbookEntry(toSave);
      }
      if (badgePromptId) {
        setSavedPromptId(badgePromptId);
        if (savedBadgeTimerRef.current) clearTimeout(savedBadgeTimerRef.current);
        savedBadgeTimerRef.current = setTimeout(() => setSavedPromptId(null), 1600);
      }
    }, 420);
  }, []);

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
      schedulePersist(nextEntry, promptId);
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

  const answeredCount = useMemo(() => countAnsweredPrompts(activeEntry), [activeEntry]);
  const coverFilled = useMemo(() => hasCoverContent(activeEntry.cover), [activeEntry.cover]);
  const storySlides = useMemo(() => buildYearbookStorySlides(activeEntry), [activeEntry]);

  const activeChapter = useMemo(
    () => (openChapterId ? YEARBOOK_CHAPTER_MAP.get(openChapterId) ?? null : null),
    [openChapterId]
  );

  const activeChapterIndex = useMemo(
    () =>
      openChapterId
        ? YEARBOOK_CHAPTERS.findIndex((c) => c.id === openChapterId)
        : -1,
    [openChapterId]
  );

  const activeWhispers = useMemo(() => {
    if (pace === "quick") {
      const winItems = buildMemoryWhispers("wins", activeYear, notes).slice(0, 3);
      const feelItems = buildMemoryWhispers("feelings", activeYear, notes).slice(0, 4);
      return [...winItems, ...feelItems];
    }
    if (!activeChapter) return [];
    return buildMemoryWhispers(activeChapter.whisperSource, activeYear, notes);
  }, [pace, activeChapter, activeYear, notes]);

  const handleInsertWhisper = useCallback(
    (item: WhisperItem, targetPrompts: YearbookPrompt[]) => {
      sfx.tick(540);
      const targetId =
        (lastFocusedPromptId &&
          targetPrompts.some((p) => p.id === lastFocusedPromptId) &&
          lastFocusedPromptId) ||
        targetPrompts.find((p) => !activeEntry.answers[p.id]?.text?.trim())?.id ||
        targetPrompts[0]?.id;

      if (!targetId) return;
      const existing = activeEntry.answers[targetId]?.text || "";
      const next = existing.trim()
        ? `${existing.trimEnd()}\n- ${item.insertText}`
        : item.insertText;
      updateAnswer(targetId, next);
      showCalmToast({
        message: "Added to your reflection",
        tone: "sage",
        durationMs: 1800,
      });
    },
    [lastFocusedPromptId, activeEntry.answers, updateAnswer]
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

  const handleSelectYear = useCallback(
    (year: number) => {
      flushPendingSave();
      sfx.tick(500);
      setActiveYear(year);
      setWhispersOpen(false);
      setAddYearOpen(false);
    },
    [flushPendingSave]
  );

  const handleOpenChapter = useCallback(
    (id: YearbookChapterId) => {
      flushPendingSave();
      sfx.tick(520);
      setOpenChapterId(id);
      setWhispersOpen(false);
      setLastFocusedPromptId(null);
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    },
    [flushPendingSave]
  );

  const addableYears = useMemo(() => {
    const candidates: number[] = [];
    for (let y = currentCalendarYear + 1; y >= currentCalendarYear - 5; y--) {
      if (!availableYears.includes(y)) candidates.push(y);
    }
    return candidates;
  }, [currentCalendarYear, availableYears]);

  // Prompts list for "Across Years" 5-year diary view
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

  return (
    <div className="max-w-4xl mx-auto space-y-5 sm:space-y-7 pb-6">
      {/* ==================== HEADER & ACTIONS ==================== */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3.5">
        <div className="space-y-1 min-w-0">
          <div className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.16em] text-zinc-500">
            <BookOpen className="h-3.5 w-3.5 text-amber-200/80" />
            <span>Annual Keepsake</span>
          </div>
          <h1 className="font-serif-soft text-3xl sm:text-4xl text-zinc-50 leading-tight">
            Yearbook
          </h1>
          <p className="text-sm text-zinc-400 leading-relaxed max-w-lg">
            A calm place to notice who you were each year, saved privately and synced across devices.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              sfx.tick(540);
              setStoryOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>Read {activeYear} Story</span>
          </button>

          <button
            type="button"
            onClick={handleExportMarkdown}
            title={`Export ${activeYear} Yearbook as Markdown`}
            aria-label={`Export ${activeYear} Yearbook`}
            className="inline-flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full border border-[var(--border-strong)] bg-white/[0.03] hover:bg-white/[0.08] text-zinc-300 hover:text-zinc-100 transition-colors cursor-pointer"
          >
            <Download className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* ==================== YEAR SWITCHER + PACE BAR ==================== */}
      <section className="space-y-3">
        {/* Row 1: Scrollable Year Shelf */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {availableYears.map((y) => {
            const count = countAnsweredPrompts(store.entries[String(y)]);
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
                {count > 0 && (
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-300/85" aria-hidden />
                )}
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

        {/* Row 2: Calm Pace Segmented Control */}
        <div
          role="tablist"
          aria-label="Yearbook view"
          className="grid grid-cols-3 sm:inline-flex items-center rounded-2xl sm:rounded-full border border-[var(--border-subtle)] bg-white/[0.02] p-1 gap-1"
        >
          {(
            [
              { id: "quick", label: "Quick (8)" },
              { id: "chapters", label: "Chapters" },
              { id: "compare", label: "Across Years" },
            ] as { id: YearbookPace; label: string }[]
          ).map((item) => {
            const active = pace === item.id;
            return (
              <button
                key={item.id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => {
                  flushPendingSave();
                  sfx.tick(520);
                  setPace(item.id);
                  if (item.id !== "chapters") setOpenChapterId(null);
                }}
                className={`rounded-xl sm:rounded-full px-2 sm:px-4 py-2 sm:py-1.5 text-[12px] sm:text-[13px] whitespace-nowrap text-center transition-colors cursor-pointer ${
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
      </section>

      {/* ==================== TACTILE YEAR COVER CARD (hidden when deep inside a chapter or comparing) ==================== */}
      {pace !== "compare" && !openChapterId && (
        <section className="mirror-card rounded-3xl p-4 sm:p-6 space-y-3.5">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="font-serif-soft text-2xl sm:text-3xl text-zinc-50 tabular-nums leading-none">
                  {activeYear}
                </span>
                {activeEntry.cover.themeWord.trim() && (
                  <span className="inline-flex items-center rounded-full border border-amber-300/25 bg-amber-400/10 px-3 py-0.5 text-xs font-medium text-amber-200">
                    {activeEntry.cover.themeWord.trim()}
                  </span>
                )}
                {answeredCount > 0 && (
                  <span className="text-xs text-zinc-500">
                    {answeredCount} {answeredCount === 1 ? "note" : "notes"} written
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  sfx.tick(520);
                  setCoverEditing((v) => !v);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.03] hover:bg-white/[0.08] px-3 py-1.5 text-xs text-zinc-300 hover:text-zinc-100 transition-colors shrink-0 cursor-pointer"
              >
                <Pencil className="h-3 w-3" />
                <span>{coverEditing ? "Done" : coverFilled ? "Edit cover" : "Add cover"}</span>
              </button>
            </div>

            <p className="text-sm sm:text-[15px] text-zinc-300 leading-relaxed">
              {activeEntry.cover.oneLineTitle.trim() ||
                (coverFilled
                  ? activeEntry.cover.favoriteMemory.trim()
                  : `Give ${activeYear} a word, a title, or one thing you are carrying forward whenever you feel like it.`)}
            </p>
          </div>

          {/* Quiet Cover Summary Chips when collapsed */}
          {!coverEditing &&
            (activeEntry.cover.leavingBehind.trim() ||
              activeEntry.cover.carryingForward.trim() ||
              activeEntry.cover.favorites.bookOrRead.trim() ||
              activeEntry.cover.favorites.songOrAlbum.trim()) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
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

          {/* Expandable Tactile Cover Editor */}
          <AnimatePresence initial={false}>
            {coverEditing && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.22, ease: EASE_PEACE }}
                className="overflow-hidden"
              >
                <div className="space-y-3.5 pt-3 border-t border-[var(--border-subtle)]">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="space-y-1.5 block">
                      <span className="text-xs text-zinc-400">One word or theme for {activeYear}</span>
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
                      <span className="text-xs text-zinc-400">If {activeYear} were a chapter title</span>
                      <input
                        type="text"
                        value={activeEntry.cover.oneLineTitle}
                        onChange={(e) =>
                          updateCoverField((c) => ({ ...c, oneLineTitle: e.target.value }))
                        }
                        onBlur={flushPendingSave}
                        placeholder="e.g. The year I stopped rushing"
                        className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-3.5 py-2.5 text-base sm:text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[var(--composer-focus-border)] focus:outline-none"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="space-y-1.5 block">
                      <span className="text-xs text-zinc-400">One thing you are leaving behind</span>
                      <input
                        type="text"
                        value={activeEntry.cover.leavingBehind}
                        onChange={(e) =>
                          updateCoverField((c) => ({ ...c, leavingBehind: e.target.value }))
                        }
                        onBlur={flushPendingSave}
                        placeholder="e.g. Apologizing for needing rest"
                        className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-3.5 py-2.5 text-base sm:text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[var(--composer-focus-border)] focus:outline-none"
                      />
                    </label>
                    <label className="space-y-1.5 block">
                      <span className="text-xs text-zinc-400">One thing you are carrying forward</span>
                      <input
                        type="text"
                        value={activeEntry.cover.carryingForward}
                        onChange={(e) =>
                          updateCoverField((c) => ({ ...c, carryingForward: e.target.value }))
                        }
                        onBlur={flushPendingSave}
                        placeholder="e.g. Slow mornings and direct asks"
                        className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-3.5 py-2.5 text-base sm:text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[var(--composer-focus-border)] focus:outline-none"
                      />
                    </label>
                  </div>

                  <label className="space-y-1.5 block">
                    <span className="text-xs text-zinc-400">A favorite memory from {activeYear}</span>
                    <input
                      type="text"
                      value={activeEntry.cover.favoriteMemory}
                      onChange={(e) =>
                        updateCoverField((c) => ({ ...c, favoriteMemory: e.target.value }))
                      }
                      onBlur={flushPendingSave}
                      placeholder="A moment you never want to forget..."
                      className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-3.5 py-2.5 text-base sm:text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[var(--composer-focus-border)] focus:outline-none"
                    />
                  </label>

                  {/* Culture & Small Anchors (from Survival Kit Q2) */}
                  <div className="pt-1 space-y-2">
                    <p className="text-[11px] uppercase tracking-[0.14em] text-zinc-500">
                      Culture & small anchors of {activeYear}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        value={activeEntry.cover.favorites.bookOrRead}
                        onChange={(e) =>
                          updateCoverField((c) => ({
                            ...c,
                            favorites: { ...c.favorites, bookOrRead: e.target.value },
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
                            favorites: { ...c.favorites, songOrAlbum: e.target.value },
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
                            favorites: { ...c.favorites, showOrFilm: e.target.value },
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
                            favorites: { ...c.favorites, smallJoy: e.target.value },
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
        </section>
      )}

      {/* ==================== MODE 1: QUICK CHAPTER (8 SIGNATURE PROMPTS) ==================== */}
      {pace === "quick" && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
            <p className="text-xs sm:text-sm text-zinc-400">
              Eight signature prompts for a quiet 10-minute sit-down. Answer whichever ones pull at you.
            </p>
            {activeWhispers.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  sfx.tick(500);
                  setWhispersOpen((v) => !v);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.06] px-3 py-1.5 text-xs text-zinc-300 transition-colors cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-200/80" />
                <span>From your {activeYear} notes ({activeWhispers.length})</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${
                    whispersOpen ? "rotate-180" : ""
                  }`}
                />
              </button>
            )}
          </div>

          <AnimatePresence initial={false}>
            {whispersOpen && activeWhispers.length > 0 && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2, ease: EASE_PEACE }}
                className="overflow-hidden"
              >
                <div className="rounded-3xl border border-[var(--border-subtle)] bg-white/[0.02] p-4 space-y-2.5">
                  <p className="text-xs text-zinc-400">
                    Tap any memory to gently add it to your active prompt:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {activeWhispers.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() =>
                          handleInsertWhisper(item, QUICK_YEARBOOK_PROMPTS)
                        }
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

          <div className="space-y-4">
            {QUICK_YEARBOOK_PROMPTS.map((prompt) => (
              <YearbookPromptCard
                key={`${activeYear}-${prompt.id}`}
                prompt={prompt}
                activeYear={activeYear}
                value={activeEntry.answers[prompt.id]?.text || ""}
                otherYearAnswers={getOtherYearAnswers(prompt.id)}
                savedHint={savedPromptId === prompt.id}
                showChapterBadge
                onChange={(text) => updateAnswer(prompt.id, text)}
                onBlur={flushPendingSave}
                onFocus={() => setLastFocusedPromptId(prompt.id)}
                onOpenCompare={() => {
                  setCompareChapter(prompt.chapterId);
                  setCompareFilter("all");
                  setPace("compare");
                }}
              />
            ))}
          </div>
        </section>
      )}

      {/* ==================== MODE 2A: CHAPTER GRID (10 CHAPTERS) ==================== */}
      {pace === "chapters" && !activeChapter && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <h2 className="text-xs uppercase tracking-[0.16em] text-zinc-500">
              10 Chapters
            </h2>
            <span className="text-xs text-zinc-500">Go in any order</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {YEARBOOK_CHAPTERS.map((chapter) => {
              const Icon = CHAPTER_ICONS[chapter.id];
              const tone = TONE_ACCENT[chapter.tone];
              const filledInChapter = chapter.prompts.filter(
                (p) => (activeEntry.answers[p.id]?.text?.trim().length || 0) > 0
              ).length;
              const prevYearsCount = chapter.prompts.some(
                (p) => getOtherYearAnswers(p.id).length > 0
              );

              return (
                <button
                  key={chapter.id}
                  type="button"
                  onClick={() => handleOpenChapter(chapter.id)}
                  className="group mirror-card rounded-3xl p-4 sm:p-5 text-left hover:border-[var(--border-strong)] transition-all flex items-start justify-between gap-3 cursor-pointer"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-white/[0.03] mt-0.5">
                      <Icon className={`h-4.5 w-4.5 ${tone.icon}`} />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="font-serif-soft text-lg sm:text-[1.15rem] text-zinc-100 group-hover:text-zinc-50 leading-snug">
                        {chapter.title}
                      </div>
                      <p className="text-xs text-zinc-400 leading-relaxed">
                        {chapter.subtitle}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-zinc-500">
                        {filledInChapter > 0 ? (
                          <span className="inline-flex items-center gap-1.5 text-emerald-300/90">
                            <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
                            {filledInChapter}{" "}
                            {filledInChapter === 1 ? "reflection" : "reflections"}
                          </span>
                        ) : (
                          <span>3 core prompts</span>
                        )}
                        {prevYearsCount && (
                          <span className="text-amber-200/75">· Past year saved</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <ArrowRight className="h-4 w-4 text-zinc-500 group-hover:text-zinc-200 group-hover:translate-x-0.5 transition-all shrink-0 mt-1" />
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* ==================== MODE 2B: FOCUSED CHAPTER STUDIO ==================== */}
      {pace === "chapters" && activeChapter && (() => {
        const Icon = CHAPTER_ICONS[activeChapter.id];
        const tone = TONE_ACCENT[activeChapter.tone];
        const corePrompts = activeChapter.prompts.filter((p) => p.core);
        const deeperPrompts = activeChapter.prompts.filter((p) => !p.core);
        const showDeeper = Boolean(showDeeperMap[activeChapter.id]);
        const visiblePrompts = showDeeper ? activeChapter.prompts : corePrompts;
        const prevChapter =
          activeChapterIndex > 0 ? YEARBOOK_CHAPTERS[activeChapterIndex - 1] : null;
        const nextChapter =
          activeChapterIndex >= 0 && activeChapterIndex < YEARBOOK_CHAPTERS.length - 1
            ? YEARBOOK_CHAPTERS[activeChapterIndex + 1]
            : null;

        return (
          <section className="space-y-4">
            {/* Mobile-Friendly Top Navigation Strip */}
            <div className="flex items-center justify-between gap-2 pb-1 border-b border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => {
                  flushPendingSave();
                  sfx.tick(490);
                  setOpenChapterId(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.07] px-3 py-1.5 text-xs text-zinc-200 transition-colors cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>All chapters</span>
              </button>

              <span className="text-xs text-zinc-500 tabular-nums">
                {activeChapterIndex + 1} of {YEARBOOK_CHAPTERS.length} · {activeYear}
              </span>
            </div>

            {/* Chapter Hero + Collapsible Memory Whispers */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-white/[0.03]">
                  <Icon className={`h-5 w-5 ${tone.icon}`} />
                </div>
                <div>
                  <h2 className="font-serif-soft text-2xl sm:text-3xl text-zinc-50 leading-tight">
                    {activeChapter.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-zinc-400">
                    {activeChapter.subtitle}
                  </p>
                </div>
              </div>

              {activeWhispers.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    sfx.tick(500);
                    setWhispersOpen((v) => !v);
                  }}
                  className="self-start sm:self-auto inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.06] px-3 py-1.5 text-xs text-zinc-300 transition-colors cursor-pointer"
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

            {/* Memory Whispers Drawer */}
            <AnimatePresence initial={false}>
              {whispersOpen && activeWhispers.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.2, ease: EASE_PEACE }}
                  className="overflow-hidden"
                >
                  <div className="rounded-3xl border border-[var(--border-subtle)] bg-white/[0.02] p-4 space-y-2.5">
                    <p className="text-xs text-zinc-400">
                      Notes from your {activeYear} space (tap any to bring into your reflection):
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {activeWhispers.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleInsertWhisper(item, visiblePrompts)}
                          className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.03] hover:bg-white/[0.08] px-3 py-2 text-left text-xs text-zinc-200 transition-colors cursor-pointer max-w-full"
                        >
                          <span className="block line-clamp-2">{item.label}</span>
                          {item.detail && (
                            <span className="block text-[10px] text-zinc-500 mt-0.5 line-clamp-1">
                              {item.detail}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Core + Optional Deeper Prompts */}
            <div className="space-y-4">
              {visiblePrompts.map((prompt) => (
                <YearbookPromptCard
                  key={`${activeYear}-${prompt.id}`}
                  prompt={prompt}
                  activeYear={activeYear}
                  value={activeEntry.answers[prompt.id]?.text || ""}
                  otherYearAnswers={getOtherYearAnswers(prompt.id)}
                  savedHint={savedPromptId === prompt.id}
                  onChange={(text) => updateAnswer(prompt.id, text)}
                  onBlur={flushPendingSave}
                  onFocus={() => setLastFocusedPromptId(prompt.id)}
                  onOpenCompare={() => {
                    setCompareChapter(prompt.chapterId);
                    setCompareFilter("all");
                    setOpenChapterId(null);
                    setPace("compare");
                  }}
                />
              ))}
            </div>

            {deeperPrompts.length > 0 && (
              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={() => {
                    sfx.tick(500);
                    setShowDeeperMap((prev) => ({
                      ...prev,
                      [activeChapter.id]: !prev[activeChapter.id],
                    }));
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.06] px-4 py-2 text-xs text-zinc-300 hover:text-zinc-100 transition-colors cursor-pointer"
                >
                  <Layers className="h-3.5 w-3.5 opacity-80" />
                  <span>
                    {showDeeper
                      ? "Hide deeper prompts"
                      : `Go deeper (+${deeperPrompts.length} optional ${
                          deeperPrompts.length === 1 ? "prompt" : "prompts"
                        })`}
                  </span>
                </button>
              </div>
            )}

            {/* Quiet Chapter-to-Chapter Footer */}
            <div className="flex items-center justify-between gap-3 pt-4 border-t border-[var(--border-subtle)]">
              {prevChapter ? (
                <button
                  type="button"
                  onClick={() => handleOpenChapter(prevChapter.id)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.07] px-3.5 py-2 text-xs sm:text-sm text-zinc-300 hover:text-zinc-100 transition-colors cursor-pointer min-w-0"
                >
                  <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{prevChapter.title}</span>
                </button>
              ) : (
                <span />
              )}

              {nextChapter ? (
                <button
                  type="button"
                  onClick={() => handleOpenChapter(nextChapter.id)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer min-w-0"
                >
                  <span className="truncate">{nextChapter.title}</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    flushPendingSave();
                    sfx.chime();
                    setOpenChapterId(null);
                    setStoryOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Read {activeYear} Story</span>
                </button>
              )}
            </div>
          </section>
        );
      })()}

      {/* ==================== MODE 3: ACROSS YEARS (5-YEAR DIARY LENS) ==================== */}
      {pace === "compare" && (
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
                As you answer prompts across {currentCalendarYear - 1}, {currentCalendarYear}, and future years, every year stacks here so you can watch how you evolve.
              </p>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => {
                    sfx.tick(520);
                    setPace("quick");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer"
                >
                  <span>Start Quick (8)</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3.5">
              {compareRows.map(({ prompt, byYear }) => {
                const chapter = YEARBOOK_CHAPTER_MAP.get(prompt.chapterId);
                const hasActiveYear = byYear.some((x) => x.year === activeYear);

                return (
                  <article
                    key={prompt.id}
                    className="mirror-card rounded-3xl p-4 sm:p-5 space-y-3"
                  >
                    <div className="space-y-1">
                      {chapter && (
                        <span className="text-[11px] uppercase tracking-[0.14em] text-zinc-500">
                          {chapter.title}
                        </span>
                      )}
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
                        onClick={() => {
                          sfx.tick(520);
                          setPace("chapters");
                          setOpenChapterId(prompt.chapterId);
                          if (!prompt.core) {
                            setShowDeeperMap((prev) => ({
                              ...prev,
                              [prompt.chapterId]: true,
                            }));
                          }
                        }}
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
