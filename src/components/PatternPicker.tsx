"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Feather, Plus, Search, X } from "lucide-react";
import { SoftSpotEmblem } from "@/components/SoftSpotEmblems";
import { TRANSITION_BACKDROP, TRANSITION_MODAL } from "@/lib/motion";
import { sfx } from "@/lib/sfx";
import { isWebMode, webAddSoftSpot } from "@/lib/webStore";
import type { SoftSpotRecord } from "@/types/mirror";

interface PatternPickerProps {
  patterns: SoftSpotRecord[];
  selectedIds: string[];
  onChangeSelected: (nextIds: string[]) => void;
  onPatternCreated: (nextPatterns: SoftSpotRecord[], createdId: string) => void;
}

const STAGE_LABEL: Record<string, { label: string; dot: string }> = {
  tender: { label: "Active", dot: "bg-rose-400/80" },
  noticing: { label: "Noticing", dot: "bg-amber-400/85" },
  softening: { label: "Steadier", dot: "bg-emerald-400/85" },
};

/**
 * Calm, scalable pattern selector for Daily Pulse Step 5.
 * Keeps Step 5 uncluttered on quiet days (1 compact row instead of a tall wall of triggers),
 * scales smoothly from 0 to 50+ patterns via live search, and supports inline quick-create.
 */
export function PatternPicker({
  patterns,
  selectedIds,
  onChangeSelected,
  onPatternCreated,
}: PatternPickerProps) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    const focusTimer = setTimeout(() => {
      if (patterns.length >= 4 || patterns.length === 0) {
        searchInputRef.current?.focus();
      }
    }, 60);
    return () => {
      window.removeEventListener("keydown", onKey);
      clearTimeout(focusTimer);
    };
  }, [open, patterns.length]);

  const selectedPatterns = useMemo(
    () => patterns.filter((p) => selectedIds.includes(p.id)),
    [patterns, selectedIds]
  );

  const filteredPatterns = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? patterns.filter(
          (p) =>
            p.title.toLowerCase().includes(q) ||
            (p.gentleAnchor && p.gentleAnchor.toLowerCase().includes(q))
        )
      : patterns;

    // Sort gently: Active first, then Noticing, then Steadier
    const rank: Record<string, number> = { tender: 0, noticing: 1, softening: 2 };
    return [...list].sort((a, b) => (rank[a.stage] ?? 1) - (rank[b.stage] ?? 1));
  }, [patterns, query]);

  const exactMatchExists = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return patterns.some((p) => p.title.trim().toLowerCase() === q);
  }, [patterns, query]);

  const toggleSelect = (id: string) => {
    sfx.tick(520);
    if (selectedIds.includes(id)) {
      onChangeSelected(selectedIds.filter((item) => item !== id));
    } else {
      onChangeSelected([...selectedIds, id]);
    }
  };

  const handleQuickCreate = async () => {
    const cleaned = query.trim();
    if (!cleaned || creating) return;
    setCreating(true);
    try {
      if (isWebMode()) {
        const { softSpot, softSpots } = webAddSoftSpot({
          title: cleaned,
          emblem: "pebble",
          stage: "tender",
        });
        onPatternCreated(softSpots, softSpot.id);
        setQuery("");
        sfx.chime();
        return;
      }

      const res = await fetch("/api/soft-spots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: cleaned,
          emblem: "pebble",
          stage: "tender",
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const createdId = data.softSpot?.id;
        if (createdId && Array.isArray(data.softSpots)) {
          onPatternCreated(data.softSpots, createdId);
          setQuery("");
          sfx.chime();
        }
      }
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-2.5 pt-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-zinc-500">Did any pattern come up today?</span>
        {selectedPatterns.length > 0 && (
          <span className="text-[11px] text-amber-300/90">
            {selectedPatterns.length} tagged
          </span>
        )}
      </div>

      {/* Compact, Uncluttered Trigger Row (Shows ONLY chosen patterns + calm + button) */}
      <div className="flex flex-wrap items-center gap-2">
        {selectedPatterns.map((spot) => (
          <span
            key={spot.id}
            className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-500/14 pl-2.5 pr-2 py-1.5 text-xs text-amber-100 max-w-full"
          >
            <SoftSpotEmblem id={spot.emblem} className="h-4 w-4 shrink-0" />
            <span className="truncate max-w-[260px] sm:max-w-[340px]">{spot.title}</span>
            <button
              type="button"
              onClick={() => toggleSelect(spot.id)}
              aria-label={`Remove ${spot.title}`}
              className="rounded-full p-0.5 text-amber-200/80 hover:text-amber-50 hover:bg-white/[0.1] transition cursor-pointer shrink-0"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}

        <button
          type="button"
          onClick={() => {
            setOpen(true);
            sfx.tick(520);
          }}
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.06] hover:border-[var(--border-strong)] px-3.5 py-1.5 text-xs text-zinc-300 hover:text-zinc-100 transition cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5 text-zinc-400" />
          {selectedPatterns.length > 0
            ? "Add another"
            : patterns.length > 0
              ? `Choose from ${patterns.length} ${patterns.length === 1 ? "pattern" : "patterns"}`
              : "Note a pattern"}
        </button>
      </div>

      {/* Portaled Searchable Pattern Picker Modal */}
      {mounted &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={TRANSITION_BACKDROP}
                onClick={() => setOpen(false)}
                className="fixed inset-0 z-[95] flex items-end sm:items-start justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-6 overflow-y-auto overscroll-contain"
              >
                <motion.div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Choose patterns from today"
                  initial={{ opacity: 0, y: 18, scale: 0.99 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 14, scale: 0.99 }}
                  transition={TRANSITION_MODAL}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-lg sm:my-auto max-h-[88dvh] sm:max-h-[calc(100dvh-3rem)] overflow-y-auto overscroll-contain rounded-t-3xl sm:rounded-3xl border-t sm:border border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-6 shadow-2xl space-y-4"
                >
                  <div className="mx-auto h-1 w-10 rounded-full bg-white/[0.16] sm:hidden" aria-hidden />
                  {/* Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-0.5">
                      <h2 className="font-serif-soft text-lg text-zinc-50">
                        Patterns from today
                      </h2>
                      <p className="text-xs text-zinc-400">
                        Select any that showed up, or add a new one on the spot.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      aria-label="Close pattern picker"
                      className="rounded-full p-2 text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer shrink-0"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Search / Quick-Create Input */}
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && query.trim() && !exactMatchExists) {
                          e.preventDefault();
                          void handleQuickCreate();
                        }
                      }}
                      placeholder={
                        patterns.length > 0
                          ? "Search your patterns, or type a new one..."
                          : "Name a pattern you noticed today..."
                      }
                      maxLength={180}
                      className="mirror-input w-full rounded-2xl pl-10 pr-9 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
                    />
                    {query && (
                      <button
                        type="button"
                        onClick={() => setQuery("")}
                        aria-label="Clear search"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-zinc-500 hover:text-zinc-200 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Instant Inline Create Action when typing a new pattern */}
                  {query.trim().length > 0 && !exactMatchExists && (
                    <button
                      type="button"
                      disabled={creating}
                      onClick={() => void handleQuickCreate()}
                      className="w-full flex items-center justify-between gap-3 rounded-2xl border border-emerald-400/35 bg-emerald-500/12 hover:bg-emerald-500/18 px-3.5 py-2.5 text-left text-xs text-emerald-100 transition cursor-pointer disabled:opacity-50"
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <Plus className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
                        <span className="truncate">
                          Add &ldquo;{query.trim()}&rdquo; &amp; tag for today
                        </span>
                      </span>
                      <span className="text-[11px] text-emerald-300 shrink-0">
                        {creating ? "Saving..." : "Enter"}
                      </span>
                    </button>
                  )}

                  {/* Scrollable Pattern List */}
                  <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
                    {filteredPatterns.length > 0 ? (
                      filteredPatterns.map((spot) => {
                        const selected = selectedIds.includes(spot.id);
                        const stage = STAGE_LABEL[spot.stage] ?? STAGE_LABEL.tender;
                        return (
                          <button
                            key={spot.id}
                            type="button"
                            onClick={() => toggleSelect(spot.id)}
                            className={`w-full flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition cursor-pointer ${
                              selected
                                ? "border-amber-400/45 bg-amber-500/14 text-zinc-50"
                                : "border-transparent bg-white/[0.02] hover:bg-white/[0.05] text-zinc-300 hover:text-zinc-100"
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <SoftSpotEmblem
                                id={spot.emblem}
                                className="h-6 w-6 shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="text-sm leading-snug">{spot.title}</div>
                                <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 mt-0.5">
                                  <span
                                    className={`h-1.5 w-1.5 rounded-full ${stage.dot}`}
                                  />
                                  <span>{stage.label}</span>
                                </div>
                              </div>
                            </div>

                            <span
                              className={`flex h-5 w-5 items-center justify-center rounded-full border shrink-0 transition ${
                                selected
                                  ? "border-amber-300 bg-amber-300 text-zinc-950"
                                  : "border-[var(--border-strong)] bg-transparent"
                              }`}
                            >
                              {selected && <Check className="h-3 w-3 stroke-[2.5]" />}
                            </span>
                          </button>
                        );
                      })
                    ) : (
                      <div className="py-8 text-center space-y-2">
                        <Feather className="h-5 w-5 text-zinc-500 mx-auto" />
                        <p className="text-xs text-zinc-400">
                          {patterns.length === 0
                            ? "You haven't saved any patterns yet - type one above to note it."
                            : "No saved patterns match that search - press Enter to add it."}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Modal Footer */}
                  <div className="flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3.5">
                    <Link
                      href="/patterns"
                      onClick={() => setOpen(false)}
                      className="text-xs text-zinc-400 hover:text-zinc-100 transition"
                    >
                      Manage patterns
                    </Link>

                    <div className="flex items-center gap-2">
                      {selectedIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            onChangeSelected([]);
                            sfx.tick(420);
                          }}
                          className="rounded-full px-3 py-1.5 text-xs text-zinc-400 hover:text-zinc-200 transition cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          sfx.tick(560);
                        }}
                        className="rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-1.5 text-xs font-medium transition cursor-pointer"
                      >
                        Done{selectedIds.length > 0 ? ` (${selectedIds.length})` : ""}
                      </button>
                    </div>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
