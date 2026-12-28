"use client";

import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { EASE_PEACE, SPRING_PILL, TRANSITION_PAGE, TRANSITION_TAB } from "@/lib/motion";
import {
  ArrowUpDown,
  ArrowUpRight,
  BookMarked,
  Calendar,
  Check,
  ChevronDown,
  Compass,
  Layers,
  Search,
  Sparkles,
  Waves,
  X,
} from "lucide-react";
import { PatternStatusGlyph } from "@/components/PatternStatusGlyph";
import { DimensionIcon, FrameworkIcon } from "@/components/SemanticIcons";
import { sfx } from "@/lib/sfx";
import { CLOUD_SYNCED_EVENT } from "@/lib/syncEvents";
import { showCalmToast } from "@/lib/toastStore";
import {
  DIMENSION_TOOLTIPS,
  FRAMEWORK_DEFS,
  LENS_CATEGORIES,
} from "@/modules/assessment/frameworks";
import { ASSESSMENT_DIMENSIONS } from "@/modules/assessment/questions";
import {
  APPENDIX_CONCEPTS,
  CONCEPT_GROUPS,
  LANGUAGE_SIGNAL_GLOSSARY,
  type ConceptGroup,
} from "@/modules/appendix/appendixData";
import {
  describeReviewFreshness,
  loadAppendixReviews,
  offsetDaysToLocalIso,
  saveAppendixReviews,
  toLocalDateInput,
} from "@/modules/appendix/reviewStorage";

type AppendixTab = "concepts" | "lenses" | "dimensions" | "signals";
type FreshnessFilter = "all" | "needs_review" | "fresh";
type ReviewSortMode = "default" | "stale_first" | "fresh_first";

const TABS: {
  id: AppendixTab;
  label: string;
  count?: number;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "concepts", label: "Concepts", count: APPENDIX_CONCEPTS.length, icon: Sparkles },
  { id: "lenses", label: "14 Lenses", icon: Compass },
  { id: "dimensions", label: "6 Skills", icon: Layers },
  { id: "signals", label: "App Signals", icon: Waves },
];

const SORT_LABELS: Record<ReviewSortMode, string> = {
  default: "Default order",
  stale_first: "Stalest first",
  fresh_first: "Freshest first",
};

function compareByReviewFreshness(
  isoA: string | undefined,
  isoB: string | undefined,
  mode: ReviewSortMode
): number {
  if (mode === "default") return 0;
  const tsA = isoA ? Date.parse(isoA) : NaN;
  const tsB = isoB ? Date.parse(isoB) : NaN;
  const hasA = Number.isFinite(tsA);
  const hasB = Number.isFinite(tsB);

  if (mode === "stale_first") {
    // Unread first, then oldest reviewed first, then freshest
    if (!hasA && !hasB) return 0;
    if (!hasA) return -1;
    if (!hasB) return 1;
    return tsA - tsB;
  }

  // fresh_first: freshest reviewed first, then oldest, then unread last
  if (!hasA && !hasB) return 0;
  if (!hasA) return 1;
  if (!hasB) return -1;
  return tsB - tsA;
}

function AppendixReviewBar({
  itemKey,
  itemLabel,
  reviewedIso,
  isPickerOpen,
  onTogglePicker,
  onSetReviewDate,
}: {
  itemKey: string;
  itemLabel: string;
  reviewedIso?: string;
  isPickerOpen: boolean;
  onTogglePicker: (key: string) => void;
  onSetReviewDate: (key: string, iso: string | null, label: string) => void;
}) {
  const info = describeReviewFreshness(reviewedIso);
  const dotClass =
    info.tone === "fresh"
      ? info.filledDots === 5
        ? "bg-emerald-300"
        : "bg-emerald-300/80"
      : info.tone === "warm"
        ? "bg-emerald-300/55"
        : "bg-amber-300/70";

  const todayVal = toLocalDateInput(new Date().toISOString());
  const currentVal = toLocalDateInput(reviewedIso);
  const reviewedToday = info.daysAgo === 0;

  return (
    <div className="pt-2.5 mt-1 border-t border-[var(--border-subtle)]/75 space-y-2">
      <div className="flex items-center justify-between gap-2">
        {/* 5-dot freshness meter + short label (clicking opens date tray) */}
        <button
          type="button"
          onClick={() => onTogglePicker(itemKey)}
          title={info.tooltip}
          aria-label={info.tooltip}
          className="inline-flex items-center gap-1.5 text-left group/meter cursor-pointer focus:outline-none"
        >
          <span
            className={`inline-flex items-center gap-1 rounded-full px-1 py-0.5 ${
              info.filledDots === 5 ? "bg-emerald-500/[0.08]" : ""
            }`}
          >
            {[0, 1, 2, 3, 4].map((idx) => {
              const filled = idx < info.filledDots;
              return (
                <span
                  key={idx}
                  className={`h-[5.5px] w-[5.5px] rounded-full transition-colors duration-300 ${
                    filled ? dotClass : "bg-[var(--border-strong)] opacity-40"
                  }`}
                />
              );
            })}
          </span>
          <span
            className={`text-[11px] transition-colors ${
              info.tone === "stale"
                ? "text-amber-200/85 group-hover/meter:text-amber-100"
                : info.tone === "unread"
                  ? "text-zinc-500 group-hover/meter:text-zinc-300"
                  : "text-zinc-400 group-hover/meter:text-zinc-200"
            }`}
          >
            {info.shortLabel}
          </span>
        </button>

        {/* Compact 1-tap Reviewed button + calendar date picker toggle */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() =>
              onSetReviewDate(itemKey, new Date().toISOString(), itemLabel)
            }
            title={
              reviewedToday
                ? `Reviewed ${itemLabel} today`
                : `Mark "${itemLabel}" as reviewed today`
            }
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] transition-colors cursor-pointer ${
              reviewedToday
                ? "border-emerald-400/35 bg-emerald-500/14 text-emerald-200"
                : "border-[var(--border-subtle)] bg-white/[0.02] hover:border-emerald-400/30 hover:bg-emerald-500/10 text-zinc-400 hover:text-emerald-200"
            }`}
          >
            <Check className="h-3 w-3" />
            <span>{reviewedToday ? "Fresh" : "Reviewed"}</span>
          </button>

          <button
            type="button"
            onClick={() => onTogglePicker(itemKey)}
            aria-expanded={isPickerOpen}
            aria-label={`Set review date for ${itemLabel}`}
            title="Set last reviewed date"
            className={`inline-flex h-6 w-6 items-center justify-center rounded-full border transition-colors cursor-pointer ${
              isPickerOpen
                ? "border-emerald-400/40 bg-emerald-500/16 text-emerald-100"
                : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06]"
            }`}
          >
            <Calendar className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Compact inline date tray */}
      <AnimatePresence initial={false}>
        {isPickerOpen && (
          <motion.div
            key={`review-picker-${itemKey}`}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: EASE_PEACE }}
            className="overflow-hidden"
          >
            <div className="rounded-xl border border-[var(--border-subtle)] bg-white/[0.025] p-2.5 space-y-2">
              <div className="flex flex-wrap items-center gap-1">
                {[
                  { label: "Today", days: 0 },
                  { label: "Yesterday", days: 1 },
                  { label: "1w ago", days: 7 },
                  { label: "1m ago", days: 30 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      onSetReviewDate(
                        itemKey,
                        offsetDaysToLocalIso(preset.days),
                        itemLabel
                      )
                    }
                    className="rounded-full border border-[var(--border-subtle)] bg-white/[0.03] hover:border-emerald-400/35 hover:bg-emerald-500/12 px-2 py-0.5 text-[10.5px] text-zinc-200 hover:text-emerald-100 transition cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border-subtle)]/70">
                <label className="inline-flex items-center gap-1.5 text-[10.5px] text-zinc-400">
                  <span>Date</span>
                  <input
                    type="date"
                    max={todayVal}
                    value={currentVal}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (!val) return;
                      const iso = new Date(`${val}T12:00:00`).toISOString();
                      onSetReviewDate(itemKey, iso, itemLabel);
                    }}
                    className="rounded-lg border border-[var(--border-subtle)] bg-white/[0.04] px-2 py-0.5 text-[11px] text-zinc-100 focus:border-[var(--border-strong)] focus:outline-none"
                  />
                </label>

                <div className="flex items-center gap-2 ml-auto">
                  {reviewedIso && (
                    <button
                      type="button"
                      onClick={() => onSetReviewDate(itemKey, null, itemLabel)}
                      className="text-[10.5px] text-zinc-500 hover:text-rose-300 transition cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onTogglePicker(itemKey)}
                    className="text-[10.5px] text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function AppendixView() {
  const [tab, setTab] = useState<AppendixTab>("concepts");
  const [conceptGroup, setConceptGroup] = useState<ConceptGroup | "all">("all");
  const [freshnessFilter, setFreshnessFilter] = useState<FreshnessFilter>("all");
  const [sortMode, setSortMode] = useState<ReviewSortMode>("default");
  const [query, setQuery] = useState("");

  const [mounted, setMounted] = useState(false);
  const [reviewedAt, setReviewedAt] = useState<Record<string, string>>({});
  const [openPickerKey, setOpenPickerKey] = useState<string | null>(null);
  const [expandedMobileKey, setExpandedMobileKey] = useState<string | null>(null);
  const skipNextSyncRef = useRef(false);

  const hydrateReviews = useCallback((isSyncReload = false) => {
    if (isSyncReload) skipNextSyncRef.current = true;
    const saved = loadAppendixReviews();
    setReviewedAt(saved.reviewedAt);
  }, []);

  useEffect(() => {
    hydrateReviews(false);
    setMounted(true);

    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const initial = sp.get("q");
    if (initial) setQuery(initial);

    const onQuery = (ev: Event) => {
      const detail = (ev as CustomEvent<{ q?: string }>).detail;
      if (detail?.q) setQuery(detail.q);
    };
    const onSynced = () => hydrateReviews(true);
    window.addEventListener("lovemyself:appendix-query", onQuery);
    window.addEventListener(CLOUD_SYNCED_EVENT, onSynced);
    return () => {
      window.removeEventListener("lovemyself:appendix-query", onQuery);
      window.removeEventListener(CLOUD_SYNCED_EVENT, onSynced);
    };
  }, [hydrateReviews]);

  useEffect(() => {
    if (!mounted) return;
    const silentSync = skipNextSyncRef.current;
    skipNextSyncRef.current = false;
    saveAppendixReviews({ reviewedAt }, { silentSync });
  }, [mounted, reviewedAt]);

  const handleTogglePicker = useCallback((key: string) => {
    sfx.tick(500);
    setOpenPickerKey((curr) => (curr === key ? null : key));
  }, []);

  const handleSetReviewDate = useCallback(
    (key: string, iso: string | null, label: string) => {
      setReviewedAt((prev) => {
        const next = { ...prev };
        if (!iso) delete next[key];
        else next[key] = iso;
        return next;
      });
      setOpenPickerKey(null);
      if (iso) {
        sfx.chime();
        showCalmToast({
          message: `Marked "${label}" reviewed`,
          tone: "sage",
        });
      } else {
        sfx.tick(450);
        showCalmToast({
          message: `Cleared review date for "${label}"`,
          tone: "calm",
        });
      }
    },
    []
  );

  const cycleSortMode = () => {
    setSortMode((curr) =>
      curr === "default"
        ? "stale_first"
        : curr === "stale_first"
          ? "fresh_first"
          : "default"
    );
    sfx.tick(520);
  };

  const deferredQuery = useDeferredValue(query);
  const q = deferredQuery.trim().toLowerCase();

  const passesFreshnessFilter = useCallback(
    (itemKey: string): boolean => {
      if (freshnessFilter === "all") return true;
      const info = describeReviewFreshness(reviewedAt[itemKey]);
      if (freshnessFilter === "needs_review") return info.needsReview;
      return !info.needsReview;
    },
    [freshnessFilter, reviewedAt]
  );

  const matchedConcepts = useMemo(() => {
    const filtered = APPENDIX_CONCEPTS.filter((c) => {
      const key = `concept:${c.id}`;
      if (!q && conceptGroup !== "all" && c.group !== conceptGroup) return false;
      if (!q && !passesFreshnessFilter(key)) return false;
      if (!q) return true;
      return (
        c.term.toLowerCase().includes(q) ||
        c.summary.toLowerCase().includes(q) ||
        c.cue.toLowerCase().includes(q)
      );
    });
    if (sortMode === "default") return filtered;
    return [...filtered].sort((a, b) =>
      compareByReviewFreshness(
        reviewedAt[`concept:${a.id}`],
        reviewedAt[`concept:${b.id}`],
        sortMode
      )
    );
  }, [q, conceptGroup, passesFreshnessFilter, sortMode, reviewedAt]);

  const matchedLenses = useMemo(() => {
    const filtered = FRAMEWORK_DEFS.filter((f) => {
      const key = `lens:${f.id}`;
      if (!q && !passesFreshnessFilter(key)) return false;
      if (!q) return true;
      return (
        f.plainTitle.toLowerCase().includes(q) ||
        f.name.toLowerCase().includes(q) ||
        f.shortTag.toLowerCase().includes(q) ||
        f.tooltip.toLowerCase().includes(q)
      );
    });
    if (sortMode === "default") return filtered;
    return [...filtered].sort((a, b) =>
      compareByReviewFreshness(
        reviewedAt[`lens:${a.id}`],
        reviewedAt[`lens:${b.id}`],
        sortMode
      )
    );
  }, [q, passesFreshnessFilter, sortMode, reviewedAt]);

  const matchedDimensions = useMemo(() => {
    const filtered = ASSESSMENT_DIMENSIONS.filter((d) => {
      const key = `dim:${d.id}`;
      if (!q && !passesFreshnessFilter(key)) return false;
      if (!q) return true;
      return (
        d.label.toLowerCase().includes(q) ||
        d.shortLabel.toLowerCase().includes(q) ||
        DIMENSION_TOOLTIPS[d.id].toLowerCase().includes(q)
      );
    });
    if (sortMode === "default") return filtered;
    return [...filtered].sort((a, b) =>
      compareByReviewFreshness(
        reviewedAt[`dim:${a.id}`],
        reviewedAt[`dim:${b.id}`],
        sortMode
      )
    );
  }, [q, passesFreshnessFilter, sortMode, reviewedAt]);

  const matchedSignals = useMemo(() => {
    if (!q) return LANGUAGE_SIGNAL_GLOSSARY;
    return LANGUAGE_SIGNAL_GLOSSARY.filter(
      (s) =>
        s.label.toLowerCase().includes(q) || s.summary.toLowerCase().includes(q)
    );
  }, [q]);

  const totalSearchHits =
    matchedConcepts.length +
    matchedLenses.length +
    matchedDimensions.length +
    matchedSignals.length;

  const reviewedCountSummary = useMemo(() => {
    const keys = [
      ...APPENDIX_CONCEPTS.map((c) => `concept:${c.id}`),
      ...FRAMEWORK_DEFS.map((f) => `lens:${f.id}`),
      ...ASSESSMENT_DIMENSIONS.map((d) => `dim:${d.id}`),
    ];
    let fresh = 0;
    for (const k of keys) {
      if (reviewedAt[k] && !describeReviewFreshness(reviewedAt[k]).needsReview) {
        fresh++;
      }
    }
    return { fresh, total: keys.length };
  }, [reviewedAt]);

  const supportsReviewControls = tab !== "signals";

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={TRANSITION_PAGE}
      className="max-w-5xl mx-auto space-y-5 sm:space-y-8 pb-8"
    >
      {/* Quiet Header + Compact Search */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5 sm:gap-4 pb-3 sm:pb-6 border-b border-[var(--border-subtle)]">
        <div className="flex items-start gap-3.5">
          <div className="hidden sm:flex h-11 w-11 items-center justify-center rounded-2xl bg-white/[0.05] border border-[var(--border-subtle)] text-zinc-300 shrink-0">
            <BookMarked className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-baseline gap-2.5">
              <h1 className="hidden sm:block font-serif-soft text-3xl text-zinc-50 leading-tight">
                Appendix
              </h1>
              {reviewedCountSummary.fresh > 0 && (
                <span className="text-[11px] text-emerald-300/80">
                  {reviewedCountSummary.fresh} of {reviewedCountSummary.total} fresh
                </span>
              )}
            </div>
            <p className="hidden sm:block text-xs sm:text-sm text-zinc-400">
              A quiet pocket glossary of concepts, lenses, and visual cues used across the app.
            </p>
          </div>
        </div>

        <div className="relative w-full sm:w-64 shrink-0">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter terms or lenses..."
            className="mirror-input w-full rounded-full pl-9 pr-8 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear filter"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-zinc-500 hover:text-zinc-200 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </header>

      {/* Unified Search Results View when filtering */}
      {q ? (
        <section className="space-y-6">
          <div className="text-xs text-zinc-500">
            {totalSearchHits} {totalSearchHits === 1 ? "entry" : "entries"} matching &ldquo;{query.trim()}&rdquo;
          </div>

          {totalSearchHits === 0 ? (
            <div className="mirror-card rounded-3xl p-8 text-center text-xs text-zinc-400">
              Nothing matched that word - try &ldquo;vulnerability&rdquo;, &ldquo;support group&rdquo;, &ldquo;boundaries&rdquo;, or &ldquo;flooding&rdquo;.
            </div>
          ) : (
            <div className="space-y-6">
              {matchedConcepts.length > 0 && (
                <div className="space-y-2.5">
                  <div className="text-[11px] uppercase tracking-[0.12em] text-zinc-500">
                    Concepts ({matchedConcepts.length})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {matchedConcepts.map((c) => {
                      const g = CONCEPT_GROUPS.find((x) => x.id === c.group);
                      const key = `concept:${c.id}`;
                      return (
                        <div key={c.id} className="mirror-card rounded-2xl p-4 space-y-2 flex flex-col justify-between">
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-serif-soft text-base text-zinc-100">
                                {c.term}
                              </span>
                              {g && (
                                <span className="inline-flex items-center gap-1.5 text-[10px] text-zinc-500">
                                  <span className={`h-1.5 w-1.5 rounded-full ${g.dot}`} />
                                  {g.label.split(" ")[0]}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-zinc-300 leading-relaxed">{c.summary}</p>
                            <p className="text-[11px] text-zinc-500">{c.cue}</p>
                          </div>
                          <AppendixReviewBar
                            itemKey={key}
                            itemLabel={c.term}
                            reviewedIso={reviewedAt[key]}
                            isPickerOpen={openPickerKey === key}
                            onTogglePicker={handleTogglePicker}
                            onSetReviewDate={handleSetReviewDate}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {matchedLenses.length > 0 && (
                <div className="space-y-2.5">
                  <div className="text-[11px] uppercase tracking-[0.12em] text-zinc-500">
                    Lenses ({matchedLenses.length})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {matchedLenses.map((fw) => {
                      const key = `lens:${fw.id}`;
                      return (
                        <div
                          key={fw.id}
                          className="mirror-card rounded-2xl p-4 hover:border-[var(--border-strong)] transition flex flex-col justify-between gap-2"
                        >
                          <Link
                            href={`/lenses/${fw.id}`}
                            onClick={() => sfx.tick(540)}
                            className="group space-y-2 block"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/[0.05] text-zinc-200 shrink-0">
                                  <FrameworkIcon id={fw.id} className="h-4 w-4" />
                                </span>
                                <div className="min-w-0">
                                  <div className="font-serif-soft text-sm text-zinc-100 group-hover:text-zinc-50 truncate">
                                    {fw.plainTitle}
                                  </div>
                                  <div className="text-[10px] text-zinc-500">{fw.shortTag}</div>
                                </div>
                              </div>
                              <ArrowUpRight className="h-3.5 w-3.5 text-zinc-500 group-hover:text-zinc-200 shrink-0" />
                            </div>
                            <p className="text-xs text-zinc-400 leading-relaxed line-clamp-2">
                              {fw.tooltip}
                            </p>
                          </Link>
                          <AppendixReviewBar
                            itemKey={key}
                            itemLabel={fw.plainTitle}
                            reviewedIso={reviewedAt[key]}
                            isPickerOpen={openPickerKey === key}
                            onTogglePicker={handleTogglePicker}
                            onSetReviewDate={handleSetReviewDate}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {matchedDimensions.length > 0 && (
                <div className="space-y-2.5">
                  <div className="text-[11px] uppercase tracking-[0.12em] text-zinc-500">
                    Core Skills ({matchedDimensions.length})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {matchedDimensions.map((d) => {
                      const key = `dim:${d.id}`;
                      return (
                        <div key={d.id} className="mirror-card rounded-2xl p-4 flex flex-col justify-between gap-2">
                          <div className="flex items-start gap-3">
                            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.05] text-zinc-200 shrink-0">
                              <DimensionIcon dimension={d.id} className="h-4.5 w-4.5" />
                            </span>
                            <div className="space-y-1 min-w-0">
                              <div className="font-serif-soft text-base text-zinc-100">{d.shortLabel}</div>
                              <p className="text-xs text-zinc-400 leading-relaxed">
                                {DIMENSION_TOOLTIPS[d.id]}
                              </p>
                            </div>
                          </div>
                          <AppendixReviewBar
                            itemKey={key}
                            itemLabel={d.shortLabel}
                            reviewedIso={reviewedAt[key]}
                            isPickerOpen={openPickerKey === key}
                            onTogglePicker={handleTogglePicker}
                            onSetReviewDate={handleSetReviewDate}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {matchedSignals.length > 0 && (
                <div className="space-y-2.5">
                  <div className="text-[11px] uppercase tracking-[0.12em] text-zinc-500">
                    Language Signals ({matchedSignals.length})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {matchedSignals.map((sig) => (
                      <div key={sig.label} className="mirror-card rounded-2xl p-4 space-y-1.5">
                        <div className="flex items-center gap-2">
                          <span className={`h-2 w-2 rounded-full ${sig.bar}`} />
                          <span className="text-sm font-medium text-zinc-100">{sig.label}</span>
                        </div>
                        <p className="text-xs text-zinc-400 leading-relaxed">{sig.summary}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      ) : (
        <>
          {/* Calm 4-Tab Pill Switcher + Compact Freshness Filter & Sort */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-3">
            <div className="flex flex-nowrap overflow-x-auto no-scrollbar items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] p-1 text-xs max-w-full sm:w-fit">
              {TABS.map((t) => {
                const Icon = t.icon;
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setTab(t.id);
                      setOpenPickerKey(null);
                      sfx.tick(520);
                    }}
                    className={`relative shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 rounded-full px-3 sm:px-4 py-1.5 font-medium transition-colors cursor-pointer ${
                      active ? "text-zinc-950" : "text-zinc-400 hover:text-zinc-100"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="appendix-tab"
                        transition={SPRING_PILL}
                        className="absolute inset-0 rounded-full bg-zinc-100"
                      />
                    )}
                    <Icon className="relative z-10 h-3.5 w-3.5" />
                    <span className="relative z-10">{t.label}</span>
                  </button>
                );
              })}
            </div>

            {supportsReviewControls && (
              <div className="flex flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap items-center gap-2 text-xs pb-0.5 sm:pb-0">
                {/* Compact Freshness Filter */}
                <div className="inline-flex shrink-0 items-center rounded-full border border-[var(--border-subtle)] bg-white/[0.02] p-0.5">
                  {(
                    [
                      { id: "all", label: "All" },
                      { id: "needs_review", label: "Needs review" },
                      { id: "fresh", label: "Fresh" },
                    ] as const
                  ).map((opt) => {
                    const active = freshnessFilter === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setFreshnessFilter(opt.id);
                          sfx.tick(500);
                        }}
                        className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
                          active
                            ? "bg-white/[0.11] text-zinc-100 font-medium"
                            : "text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                {/* Compact Sort Cycle Pill */}
                <button
                  type="button"
                  onClick={cycleSortMode}
                  title="Cycle review freshness sort order"
                  className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] transition-colors cursor-pointer ${
                    sortMode !== "default"
                      ? "border-emerald-400/35 bg-emerald-500/12 text-emerald-200 font-medium"
                      : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05]"
                  }`}
                >
                  <ArrowUpDown className="h-3 w-3" />
                  <span>{SORT_LABELS[sortMode]}</span>
                </button>
              </div>
            )}
          </div>

          <AnimatePresence mode="wait">
            {/* TAB 1: CONCEPTS */}
            {tab === "concepts" && (
              <motion.section
                key="appendix-concepts"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={TRANSITION_TAB}
                className="space-y-4 sm:space-y-5"
              >
                <div className="flex flex-nowrap overflow-x-auto no-scrollbar -mx-1 px-1 pb-0.5 sm:mx-0 sm:px-0 sm:pb-0 sm:flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setConceptGroup("all");
                      sfx.tick(490);
                    }}
                    className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs transition cursor-pointer ${
                      conceptGroup === "all"
                        ? "bg-white/[0.1] text-zinc-100 font-medium"
                        : "border border-[var(--border-subtle)] text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    All ({APPENDIX_CONCEPTS.length})
                  </button>
                  {CONCEPT_GROUPS.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => {
                        setConceptGroup(g.id);
                        sfx.tick(520);
                      }}
                      className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs transition cursor-pointer ${
                        conceptGroup === g.id
                          ? "bg-white/[0.1] text-zinc-100 font-medium"
                          : "border border-[var(--border-subtle)] text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${g.dot}`} />
                      {g.label}
                    </button>
                  ))}
                </div>

                {matchedConcepts.length === 0 ? (
                  <div className="mirror-card rounded-3xl p-8 text-center space-y-2">
                    <p className="text-sm text-zinc-300">
                      {freshnessFilter === "fresh"
                        ? "No concepts marked fresh in this group yet."
                        : "Everything in this group is freshly reviewed."}
                    </p>
                    <button
                      type="button"
                      onClick={() => setFreshnessFilter("all")}
                      className="text-xs text-emerald-300 hover:text-emerald-200 transition cursor-pointer"
                    >
                      Show all concepts
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Mobile Compact Accordion List (< sm) */}
                    <div className="sm:hidden mirror-card rounded-2xl divide-y divide-[var(--border-subtle)] overflow-hidden">
                      {matchedConcepts.map((c) => {
                        const g = CONCEPT_GROUPS.find((x) => x.id === c.group);
                        const key = `concept:${c.id}`;
                        const isOpen = expandedMobileKey === key;
                        const freshness = describeReviewFreshness(reviewedAt[key]);
                        return (
                          <div key={c.id} className="transition-colors">
                            <button
                              type="button"
                              aria-expanded={isOpen}
                              onClick={() => {
                                setExpandedMobileKey((curr) => (curr === key ? null : key));
                                sfx.tick(isOpen ? 460 : 540);
                              }}
                              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer active:bg-white/[0.03]"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                {g && (
                                  <span
                                    className={`h-1.5 w-1.5 rounded-full shrink-0 ${g.dot}`}
                                    aria-hidden
                                  />
                                )}
                                <span className="font-serif-soft text-[15px] text-zinc-100 truncate">
                                  {c.term}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                {reviewedAt[key] && (
                                  <span
                                    title={freshness.shortLabel}
                                    className={`h-1.5 w-1.5 rounded-full ${
                                      freshness.needsReview
                                        ? "bg-amber-400/75"
                                        : "bg-emerald-400/80"
                                    }`}
                                  />
                                )}
                                <ChevronDown
                                  className={`h-4 w-4 text-zinc-500 transition-transform duration-200 ${
                                    isOpen ? "rotate-180 text-zinc-200" : ""
                                  }`}
                                />
                              </div>
                            </button>
                            <AnimatePresence initial={false}>
                              {isOpen && (
                                <motion.div
                                  initial={{ opacity: 0, height: 0 }}
                                  animate={{ opacity: 1, height: "auto" }}
                                  exit={{ opacity: 0, height: 0 }}
                                  transition={{ duration: 0.24, ease: EASE_PEACE }}
                                  className="overflow-hidden"
                                >
                                  <div className="px-4 pb-4 pt-0.5 space-y-2.5">
                                    <p className="text-xs text-zinc-300 leading-relaxed">
                                      {c.summary}
                                    </p>
                                    <p className="text-[11px] text-zinc-500 pt-1.5 border-t border-[var(--border-subtle)]/60">
                                      {c.cue}
                                    </p>
                                    <AppendixReviewBar
                                      itemKey={key}
                                      itemLabel={c.term}
                                      reviewedIso={reviewedAt[key]}
                                      isPickerOpen={openPickerKey === key}
                                      onTogglePicker={handleTogglePicker}
                                      onSetReviewDate={handleSetReviewDate}
                                    />
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        );
                      })}
                    </div>

                    {/* Desktop 2-Column Concept Cards (sm+) */}
                    <div className="hidden sm:grid sm:grid-cols-2 gap-3">
                      {matchedConcepts.map((c) => {
                        const g = CONCEPT_GROUPS.find((x) => x.id === c.group);
                        const key = `concept:${c.id}`;
                        return (
                          <div
                            key={c.id}
                            className="mirror-card rounded-2xl p-5 space-y-2.5 flex flex-col justify-between"
                          >
                            <div className="space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <h2 className="font-serif-soft text-base text-zinc-100">
                                  {c.term}
                                </h2>
                                {g && (
                                  <span
                                    className="inline-flex items-center gap-1.5 text-[10px] text-zinc-500 shrink-0"
                                    title={g.label}
                                  >
                                    <span className={`h-1.5 w-1.5 rounded-full ${g.dot}`} />
                                    {g.label.split(" ")[0]}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-zinc-300 leading-relaxed">
                                {c.summary}
                              </p>
                              <p className="text-[11px] text-zinc-500 pt-1 border-t border-[var(--border-subtle)]/60">
                                {c.cue}
                              </p>
                            </div>

                            <AppendixReviewBar
                              itemKey={key}
                              itemLabel={c.term}
                              reviewedIso={reviewedAt[key]}
                              isPickerOpen={openPickerKey === key}
                              onTogglePicker={handleTogglePicker}
                              onSetReviewDate={handleSetReviewDate}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </motion.section>
            )}

            {/* TAB 2: 14 LENSES */}
            {tab === "lenses" && (
              <motion.section
                key="appendix-lenses"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={TRANSITION_TAB}
                className="space-y-6"
              >
                {matchedLenses.length === 0 ? (
                  <div className="mirror-card rounded-3xl p-8 text-center space-y-2">
                    <p className="text-sm text-zinc-300">
                      {freshnessFilter === "fresh"
                        ? "No lenses marked fresh yet."
                        : "All 14 lenses are freshly reviewed."}
                    </p>
                    <button
                      type="button"
                      onClick={() => setFreshnessFilter("all")}
                      className="text-xs text-emerald-300 hover:text-emerald-200 transition cursor-pointer"
                    >
                      Show all lenses
                    </button>
                  </div>
                ) : sortMode !== "default" ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {matchedLenses.map((fw) => {
                      const key = `lens:${fw.id}`;
                      return (
                        <div
                          key={fw.id}
                          className="mirror-card rounded-2xl p-4 hover:border-[var(--border-strong)] transition flex flex-col justify-between gap-2.5"
                        >
                          <Link
                            href={`/lenses/${fw.id}`}
                            onClick={() => sfx.tick(540)}
                            className="group space-y-2.5 block"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.05] text-zinc-200 shrink-0 group-hover:scale-105 transition-transform">
                                  <FrameworkIcon id={fw.id} className="h-4.5 w-4.5" />
                                </span>
                                <div className="min-w-0">
                                  <div className="font-serif-soft text-sm text-zinc-100 group-hover:text-zinc-50 truncate">
                                    {fw.plainTitle}
                                  </div>
                                  <div className="text-[10px] text-zinc-500 truncate">
                                    {fw.name}
                                  </div>
                                </div>
                              </div>
                              <ArrowUpRight className="h-3.5 w-3.5 text-zinc-500 group-hover:text-zinc-200 shrink-0" />
                            </div>
                            <p className="text-xs text-zinc-400 leading-relaxed">
                              {fw.tooltip}
                            </p>
                          </Link>

                          <AppendixReviewBar
                            itemKey={key}
                            itemLabel={fw.plainTitle}
                            reviewedIso={reviewedAt[key]}
                            isPickerOpen={openPickerKey === key}
                            onTogglePicker={handleTogglePicker}
                            onSetReviewDate={handleSetReviewDate}
                          />
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  LENS_CATEGORIES.map((cat) => {
                    const items = matchedLenses.filter((f) => f.category === cat.id);
                    if (items.length === 0) return null;
                    return (
                      <div key={cat.id} className="space-y-3">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <h2 className="text-xs font-medium uppercase tracking-[0.12em] text-zinc-400">
                            {cat.label}
                          </h2>
                          <span className="text-[11px] text-zinc-500">{cat.hint}</span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                          {items.map((fw) => {
                            const key = `lens:${fw.id}`;
                            return (
                              <div
                                key={fw.id}
                                className="mirror-card rounded-2xl p-4 hover:border-[var(--border-strong)] transition flex flex-col justify-between gap-2.5"
                              >
                                <Link
                                  href={`/lenses/${fw.id}`}
                                  onClick={() => sfx.tick(540)}
                                  className="group space-y-2.5 block"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.05] text-zinc-200 shrink-0 group-hover:scale-105 transition-transform">
                                        <FrameworkIcon id={fw.id} className="h-4.5 w-4.5" />
                                      </span>
                                      <div className="min-w-0">
                                        <div className="font-serif-soft text-sm text-zinc-100 group-hover:text-zinc-50 truncate">
                                          {fw.plainTitle}
                                        </div>
                                        <div className="text-[10px] text-zinc-500 truncate">
                                          {fw.name}
                                        </div>
                                      </div>
                                    </div>
                                    <ArrowUpRight className="h-3.5 w-3.5 text-zinc-500 group-hover:text-zinc-200 shrink-0" />
                                  </div>
                                  <p className="text-xs text-zinc-400 leading-relaxed">
                                    {fw.tooltip}
                                  </p>
                                </Link>

                                <AppendixReviewBar
                                  itemKey={key}
                                  itemLabel={fw.plainTitle}
                                  reviewedIso={reviewedAt[key]}
                                  isPickerOpen={openPickerKey === key}
                                  onTogglePicker={handleTogglePicker}
                                  onSetReviewDate={handleSetReviewDate}
                                />
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })
                )}
              </motion.section>
            )}

            {/* TAB 3: 6 CORE SKILLS */}
            {tab === "dimensions" && (
              <motion.section
                key="appendix-dimensions"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={TRANSITION_TAB}
              >
                {matchedDimensions.length === 0 ? (
                  <div className="mirror-card rounded-3xl p-8 text-center space-y-2">
                    <p className="text-sm text-zinc-300">
                      {freshnessFilter === "fresh"
                        ? "No core skills marked fresh yet."
                        : "All 6 core skills are freshly reviewed."}
                    </p>
                    <button
                      type="button"
                      onClick={() => setFreshnessFilter("all")}
                      className="text-xs text-emerald-300 hover:text-emerald-200 transition cursor-pointer"
                    >
                      Show all skills
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {matchedDimensions.map((dim) => {
                      const key = `dim:${dim.id}`;
                      return (
                        <div
                          key={dim.id}
                          className="mirror-card rounded-2xl p-5 flex flex-col justify-between gap-3"
                        >
                          <div className="flex items-start gap-3.5">
                            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-300 shrink-0">
                              <DimensionIcon dimension={dim.id} className="h-5 w-5" />
                            </span>
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-baseline gap-2">
                                <h2 className="font-serif-soft text-lg text-zinc-100">
                                  {dim.shortLabel}
                                </h2>
                                <span className="text-[11px] text-zinc-500">{dim.label}</span>
                              </div>
                              <p className="text-xs text-zinc-400 leading-relaxed">
                                {DIMENSION_TOOLTIPS[dim.id]}
                              </p>
                            </div>
                          </div>

                          <AppendixReviewBar
                            itemKey={key}
                            itemLabel={dim.shortLabel}
                            reviewedIso={reviewedAt[key]}
                            isPickerOpen={openPickerKey === key}
                            onTogglePicker={handleTogglePicker}
                            onSetReviewDate={handleSetReviewDate}
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </motion.section>
            )}

            {/* TAB 4: APP VISUAL SIGNALS & GLYPHS */}
            {tab === "signals" && (
              <motion.section
                key="appendix-signals"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={TRANSITION_TAB}
                className="space-y-6"
              >
                {/* Looping Status Glyphs Legend */}
                <div className="mirror-card rounded-3xl p-5 sm:p-6 space-y-4">
                  <div>
                    <h2 className="font-serif-soft text-lg text-zinc-100">
                      Motion Glyphs
                    </h2>
                    <p className="text-xs text-zinc-400">
                      Hand-drawn cues used across Patterns, Today&apos;s wave, and Our Loops.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {[
                      {
                        stage: "tender" as const,
                        title: "Active / Heavy",
                        desc: "Tangled wave - catches you off guard or feels intense right now.",
                      },
                      {
                        stage: "noticing" as const,
                        title: "Noticing / Shifting",
                        desc: "Wavy flow - catching it sooner and pausing more often.",
                      },
                      {
                        stage: "softening" as const,
                        title: "Steadier / Calm",
                        desc: "Steady breathing ring - grounded, calm, and settles faster.",
                      },
                    ].map((g) => (
                      <div
                        key={g.stage}
                        className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-4 space-y-2.5"
                      >
                        <div className="flex items-center gap-2.5">
                          <PatternStatusGlyph
                            stage={g.stage}
                            className="h-6 w-6"
                            showTooltip={false}
                          />
                          <span className="text-sm font-medium text-zinc-100">
                            {g.title}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-400 leading-relaxed">
                          {g.desc}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 5 Language Reflection Signals */}
                <div className="mirror-card rounded-3xl p-5 sm:p-6 space-y-4">
                  <div>
                    <h2 className="font-serif-soft text-lg text-zinc-100">
                      Language Signals
                    </h2>
                    <p className="text-xs text-zinc-400">
                      What local reflections listen for in your voice and written notes.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {LANGUAGE_SIGNAL_GLOSSARY.map((sig) => (
                      <div
                        key={sig.label}
                        className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-4 space-y-2"
                      >
                        <div className="flex items-center gap-2">
                          <span className={`h-2 w-2 rounded-full ${sig.bar}`} />
                          <span className="text-xs font-medium text-zinc-100">
                            {sig.label}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-400 leading-relaxed">
                          {sig.summary}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.section>
            )}
          </AnimatePresence>
        </>
      )}
    </motion.div>
  );
}
