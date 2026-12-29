"use client";

import React, { useDeferredValue, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Check,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { getLocalDateKey } from "@/lib/dateUtils";
import { sfx } from "@/lib/sfx";
import {
  computeAvailableTurns,
  EPIPHANY_THEMES,
  getThemeMeta,
  STARTER_LIBRARY_IDS,
  TIMELESS_EPIPHANIES,
  type EpiphanyActivityCounts,
  type EpiphanyLibraryState,
  type LibraryEpiphany,
} from "@/modules/epiphanies/library";
import type { EpiphanyThemeId } from "@/types/mirror";

export function TimelessLibraryPanel({
  libraryState,
  activityCounts,
  savedLibraryIds,
  onTurnPage,
  onToggleBrowseAll,
  onSaveToMine,
}: {
  libraryState: EpiphanyLibraryState;
  activityCounts: EpiphanyActivityCounts;
  savedLibraryIds: Set<string>;
  onTurnPage: (libraryId: string, usedDailyTurn: boolean, todayKey: string) => Promise<void>;
  onToggleBrowseAll: (browseAll: boolean) => Promise<void>;
  onSaveToMine: (item: LibraryEpiphany, personalNote: string) => Promise<void>;
}) {
  const [themeFilter, setThemeFilter] = useState<"all" | EpiphanyThemeId>("all");
  const [search, setSearch] = useState("");
  const [justTurnedId, setJustTurnedId] = useState<string | null>(null);
  const [savingNoteForId, setSavingNoteForId] = useState<string | null>(null);
  const [personalNote, setPersonalNote] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const todayKey = getLocalDateKey();
  const unlockedSet = useMemo(
    () => new Set([...STARTER_LIBRARY_IDS, ...libraryState.unlockedIds]),
    [libraryState.unlockedIds]
  );

  const turnInfo = useMemo(
    () => computeAvailableTurns(libraryState, activityCounts, todayKey),
    [libraryState, activityCounts, todayKey]
  );

  const isCardOpen = (id: string) => libraryState.browseAll || unlockedSet.has(id);

  const deferredSearch = useDeferredValue(search);

  const { openItems, nextUnturnedItem, unturnedCount } = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    const openList: LibraryEpiphany[] = [];
    const unturnedList: LibraryEpiphany[] = [];

    for (const item of TIMELESS_EPIPHANIES) {
      if (themeFilter !== "all" && item.theme !== themeFilter) continue;
      const open = libraryState.browseAll || unlockedSet.has(item.id);
      if (open) {
        if (
          !q ||
          item.insight.toLowerCase().includes(q) ||
          item.author.toLowerCase().includes(q) ||
          item.whyItLands.toLowerCase().includes(q) ||
          item.era.toLowerCase().includes(q)
        ) {
          openList.push(item);
        }
      } else {
        unturnedList.push(item);
      }
    }

    return {
      openItems: openList,
      nextUnturnedItem: unturnedList[0] ?? null,
      unturnedCount: unturnedList.length,
    };
  }, [themeFilter, deferredSearch, libraryState.browseAll, unlockedSet]);

  const handleTurnSpecific = async (item: LibraryEpiphany) => {
    if (turnInfo.availableTurns <= 0 || busyId) return;
    setBusyId(item.id);
    try {
      await onTurnPage(item.id, turnInfo.dailyTurnReady, todayKey);
      setJustTurnedId(item.id);
      sfx.chime();
    } finally {
      setBusyId(null);
    }
  };

  const handleTurnNextAvailable = async () => {
    if (turnInfo.availableTurns <= 0 || busyId) return;
    const pool = TIMELESS_EPIPHANIES.filter((item) => {
      if (unlockedSet.has(item.id)) return false;
      if (themeFilter !== "all") {
        return item.theme === themeFilter;
      }
      return true;
    });
    const fallbackPool = TIMELESS_EPIPHANIES.filter((i) => !unlockedSet.has(i.id));
    const target = pool[0] ?? fallbackPool[0];
    if (!target) return;
    await handleTurnSpecific(target);
  };

  const justTurnedItem = justTurnedId
    ? TIMELESS_EPIPHANIES.find((i) => i.id === justTurnedId) ?? null
    : null;

  const confirmSave = async (item: LibraryEpiphany) => {
    setBusyId(item.id);
    try {
      await onSaveToMine(item, personalNote.trim());
      setSavingNoteForId(null);
      setPersonalNote("");
      sfx.chime();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Quiet Library Strip (no progress bar or unlock meter) */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-3xl border border-[var(--border-subtle)] bg-white/[0.02] px-5 py-4">
        <div className="space-y-0.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300">
            <BookOpen className="h-3.5 w-3.5" />
            Timeless Library
          </div>
          <p className="text-xs text-zinc-400 leading-relaxed">
            {libraryState.browseAll
              ? "Browsing the full shelf at your own pace."
              : "A quiet shelf of reflections that opens one page at a time."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {!libraryState.browseAll && turnInfo.availableTurns > 0 && (
            <button
              type="button"
              onClick={handleTurnNextAvailable}
              disabled={Boolean(busyId)}
              className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-1.5 text-xs font-medium transition cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Turn today&apos;s page
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              sfx.tick(libraryState.browseAll ? 460 : 580);
              void onToggleBrowseAll(!libraryState.browseAll);
            }}
            className="text-xs text-zinc-400 hover:text-zinc-100 underline decoration-dotted underline-offset-4 transition cursor-pointer py-1"
            title="Switch between one page at a time and browsing all reflections freely"
          >
            {libraryState.browseAll ? "One page at a time" : "Show all"}
          </button>
        </div>
      </section>

      {/* Spotlight Reveal Card when user just turned an Unturned Page */}
      <AnimatePresence>
        {justTurnedItem && (
          <motion.section
            key={justTurnedItem.id}
            initial={{ opacity: 0, y: 10, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.44, ease: [0.16, 1, 0.3, 1] }}
            className="rounded-3xl border border-emerald-400/30 bg-emerald-500/[0.07] p-6 space-y-3"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300">
                <Sparkles className="h-3.5 w-3.5" /> Page turned ·{" "}
                {getThemeMeta(justTurnedItem.theme).label}
              </span>
              <button
                type="button"
                onClick={() => setJustTurnedId(null)}
                aria-label="Dismiss spotlight"
                className="rounded-full p-1 text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <blockquote className="font-serif-soft text-xl sm:text-2xl text-zinc-50 leading-snug">
              &ldquo;{justTurnedItem.insight}&rdquo;
            </blockquote>
            <div className="text-xs text-zinc-300">
              {justTurnedItem.author}{" "}
              <span className="text-zinc-500">· {justTurnedItem.era}</span>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed border-l-2 border-emerald-400/40 pl-3">
              {justTurnedItem.whyItLands}
            </p>
            <div className="pt-1">
              {savedLibraryIds.has(justTurnedItem.id) ? (
                <span className="inline-flex items-center gap-1.5 text-xs text-emerald-300 font-medium">
                  <Check className="h-3.5 w-3.5" /> Saved in My Epiphanies
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => void confirmSave(justTurnedItem)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-1.5 text-xs font-medium transition cursor-pointer"
                >
                  <Bookmark className="h-3.5 w-3.5" /> Save to My Epiphanies
                </button>
              )}
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Filter Pills + Quiet Search */}
      <div className="space-y-3">
        <div className="relative max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search insights, authors, or eras..."
            className="mirror-input w-full rounded-full pl-9 pr-4 py-2 text-xs text-zinc-100 placeholder:text-zinc-500"
          />
        </div>

        <div className="flex flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap gap-1.5 pb-0.5 sm:pb-0">
          {[
            { id: "all" as const, label: "All" },
            ...EPIPHANY_THEMES.map((t) => ({ id: t.id, label: t.shortLabel })),
          ].map((pill) => {
            const active = themeFilter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => {
                  sfx.tick(520);
                  setThemeFilter(pill.id);
                }}
                className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-xs border transition cursor-pointer ${
                  active
                    ? "border-zinc-200/40 bg-zinc-100 text-zinc-950 font-medium"
                    : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-100 hover:border-[var(--border-strong)]"
                }`}
              >
                {pill.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Literary Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {!libraryState.browseAll && !deferredSearch.trim() && nextUnturnedItem && (
          <div className="rounded-3xl border border-dashed border-[var(--border-strong)]/70 bg-white/[0.015] p-5 flex flex-col justify-between gap-4 min-h-[176px]">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm text-zinc-200 font-serif-soft">
                <BookOpen className="h-4 w-4 text-emerald-300/80" />
                <span>Next unturned page</span>
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">
                {turnInfo.availableTurns > 0
                  ? `${unturnedCount} quiet ${unturnedCount === 1 ? "page waits" : "pages wait"} ahead. Turn one whenever you'd like.`
                  : "Another page opens tomorrow - or tap Show all above anytime to browse freely."}
              </p>
            </div>
            <div className="flex items-center justify-between gap-3">
              {turnInfo.availableTurns > 0 ? (
                <button
                  type="button"
                  disabled={Boolean(busyId)}
                  onClick={() => void handleTurnSpecific(nextUnturnedItem)}
                  className="inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-3.5 py-1.5 text-xs font-medium transition cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Turn page
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    sfx.tick(520);
                    void onToggleBrowseAll(true);
                  }}
                  className="shrink-0 whitespace-nowrap text-xs text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
                >
                  Browse all freely →
                </button>
              )}
              <span className="text-[11px] text-zinc-500 truncate min-w-0">
                {nextUnturnedItem.era}
              </span>
            </div>
          </div>
        )}

        {openItems.map((item) => {
          const themeMeta = getThemeMeta(item.theme);
          const saved = savedLibraryIds.has(item.id);
          const addingNote = savingNoteForId === item.id;

          return (
            <div
              key={item.id}
              className="cv-auto mirror-card rounded-3xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${themeMeta.toneClass}`}
                  >
                    {themeMeta.shortLabel}
                  </span>
                  <span className="text-[11px] text-zinc-500">{item.era}</span>
                </div>

                <blockquote className="font-serif-soft text-lg text-zinc-50 leading-snug">
                  &ldquo;{item.insight}&rdquo;
                </blockquote>

                <div className="text-xs text-zinc-300 font-medium">- {item.author}</div>

                <p className="text-xs text-zinc-400 leading-relaxed border-l border-[var(--border-strong)] pl-3">
                  {item.whyItLands}
                </p>
              </div>

              <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2.5">
                {saved ? (
                  <div className="inline-flex items-center gap-1.5 text-xs text-emerald-300 font-medium">
                    <BookmarkCheck className="h-3.5 w-3.5" /> Saved in My Epiphanies
                  </div>
                ) : addingNote ? (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={personalNote}
                      onChange={(e) => setPersonalNote(e.target.value)}
                      placeholder="Optional note on why this speaks to you..."
                      className="mirror-input w-full rounded-xl px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => void confirmSave(item)}
                        className="rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-3.5 py-1 text-xs font-medium transition cursor-pointer"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSavingNoteForId(null);
                          setPersonalNote("");
                        }}
                        className="text-xs text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void confirmSave(item)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.03] hover:bg-white/[0.08] px-3.5 py-1.5 text-xs text-zinc-200 transition cursor-pointer"
                    >
                      <Bookmark className="h-3.5 w-3.5" /> Save to mine
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        sfx.tick(520);
                        setSavingNoteForId(item.id);
                        setPersonalNote("");
                      }}
                      className="text-xs text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
                    >
                      Save with note
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {openItems.length === 0 && (Boolean(deferredSearch.trim()) || !nextUnturnedItem) && (
        <div className="mirror-card rounded-3xl p-8 text-center text-xs text-zinc-500">
          No matching epiphanies in this filter. Try clearing your search or switching themes.
        </div>
      )}
    </div>
  );
}
