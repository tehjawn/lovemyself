"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { SPRING_GENTLE, TRANSITION_PAGE } from "@/lib/motion";
import { Bookmark, ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react";
import { DraftRestoredPill } from "@/components/DraftRestoredPill";
import { UndoToast } from "@/components/UndoToast";
import {
  WIN_STICKERS,
  WinSticker,
  type WinStickerId,
} from "@/components/WinStickers";
import { readDraft, useAutoDraft } from "@/lib/draftStore";
import { handleFormModEnter } from "@/lib/keyboardShortcuts";
import { sfx } from "@/lib/sfx";
import { showCalmToast } from "@/lib/toastStore";
import {
  isWebMode,
  webAddWin,
  webDeleteWin,
  webListWins,
  webTogglePinWin,
} from "@/lib/webStore";
import type { SmallWinRecord } from "@/types/mirror";

const GENTLE_PROMPTS: { text: string; sticker: WinStickerId }[] = [
  { text: "Paused for a breath before replying", sticker: "sprout" },
  { text: "Went for a quiet walk when I felt drained", sticker: "sun" },
  { text: "Said what I actually meant with kindness", sticker: "daisy" },
];

const CARD_TILTS = ["-rotate-[0.6deg]", "rotate-[0.5deg]", "-rotate-[0.35deg]", "rotate-[0.65deg]"];

function getLocalDateKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatWinDate(isoDate: string): string {
  try {
    const [y, m, d] = isoDate.split("-").map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    return dt.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch {
    return isoDate;
  }
}

export function SmallWinsView() {
  const [wins, setWins] = useState<SmallWinRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [sticker, setSticker] = useState<WinStickerId>("daisy");
  const [winDate, setWinDate] = useState(() => getLocalDateKey());
  const [showDetails, setShowDetails] = useState(false);
  const [mobileComposerOpen, setMobileComposerOpen] = useState(false);
  const [filterSticker, setFilterSticker] = useState<WinStickerId | "all">("all");
  const [saving, setSaving] = useState(false);

  const winDraft = useAutoDraft(
    "small_win_composer",
    { title, note, sticker, winDate },
    { isEmpty: (d) => !d.title.trim() && !d.note.trim() }
  );

  useEffect(() => {
    const saved = readDraft<{
      title?: string;
      note?: string;
      sticker?: WinStickerId;
      winDate?: string;
    }>("small_win_composer");
    if (saved?.data && (saved.data.title?.trim() || saved.data.note?.trim())) {
      if (saved.data.title) setTitle(saved.data.title);
      if (saved.data.note) {
        setNote(saved.data.note);
        setShowDetails(true);
      }
      if (saved.data.sticker) setSticker(saved.data.sticker);
      if (saved.data.winDate) setWinDate(saved.data.winDate);
      winDraft.markHydrated(saved.updatedAt);
    } else {
      winDraft.markHydrated(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Soft 5-second Undo state for safe deletion
  const [pendingDelete, setPendingDelete] = useState<{
    win: SmallWinRecord;
    index: number;
  } | null>(null);
  const deleteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingDeleteRef = useRef<{ win: SmallWinRecord; index: number } | null>(null);

  const commitPendingDelete = (item: { win: SmallWinRecord; index: number }) => {
    if (isWebMode()) {
      webDeleteWin(item.win.id);
      return;
    }
    void fetch(`/api/wins/${item.win.id}`, { method: "DELETE" });
  };

  useEffect(() => {
    return () => {
      if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
      if (pendingDeleteRef.current) {
        commitPendingDelete(pendingDeleteRef.current);
      }
    };
  }, []);

  const loadWins = async () => {
    if (isWebMode()) {
      setWins(webListWins());
      setLoading(false);
      return;
    }
    try {
      const res = await fetch("/api/wins", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setWins(data.wins || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWins();
  }, []);

  const handleAdd = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = title.trim();
    if (!cleaned || saving) return;

    const payload = {
      title: cleaned,
      note: note.trim(),
      sticker,
      winDate,
    };

    const idx = WIN_STICKERS.findIndex((s) => s.id === sticker);
    const nextSticker = WIN_STICKERS[(idx + 1) % WIN_STICKERS.length].id;

    if (isWebMode()) {
      const { wins: next } = webAddWin(payload);
      setWins(next);
      sfx.chime();
      showCalmToast({
        message: "Small win saved",
        tone: "sage",
        durationMs: 2600,
      });
      winDraft.clearNow();
      setTitle("");
      setNote("");
      setShowDetails(false);
      setSticker(nextSticker);
      return;
    }

    const snapshot = wins;
    const optimisticWin: SmallWinRecord = {
      id: `temp-win-${Date.now()}`,
      title: payload.title,
      note: payload.note,
      sticker: payload.sticker,
      winDate: payload.winDate,
      pinned: false,
      createdAt: new Date().toISOString(),
    };

    setWins((prev) => [optimisticWin, ...prev]);
    sfx.chime();
    winDraft.clearNow();
    setTitle("");
    setNote("");
    setShowDetails(false);
    setSticker(nextSticker);

    setSaving(true);
    try {
      const res = await fetch("/api/wins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = await res.json();
        setWins(data.wins || []);
        showCalmToast({
          message: "Small win saved",
          tone: "sage",
          durationMs: 2600,
        });
      } else {
        setWins(snapshot);
        showCalmToast({
          message: "Could not save win right now",
          tone: "amber",
          durationMs: 3200,
        });
      }
    } catch {
      setWins(snapshot);
      showCalmToast({
        message: "Could not save win right now",
        tone: "amber",
        durationMs: 3200,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePin = async (id: string) => {
    sfx.tick(620);
    if (isWebMode()) {
      setWins(webTogglePinWin(id));
      return;
    }
    const snapshot = wins;
    setWins((prev) =>
      [...prev]
        .map((w) => (w.id === id ? { ...w, pinned: !w.pinned } : w))
        .sort((a, b) => {
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          return b.winDate.localeCompare(a.winDate) || b.createdAt.localeCompare(a.createdAt);
        })
    );
    try {
      const res = await fetch(`/api/wins/${id}`, { method: "PATCH" });
      if (!res.ok) {
        setWins(snapshot);
      }
    } catch {
      setWins(snapshot);
    }
  };

  const handleDelete = (id: string) => {
    const index = wins.findIndex((w) => w.id === id);
    if (index === -1) return;
    const target = wins[index];

    // Commit any previously queued deletion before starting a new 5s window
    if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
    if (pendingDeleteRef.current) {
      commitPendingDelete(pendingDeleteRef.current);
    }

    sfx.tick(340);
    setWins((prev) => prev.filter((w) => w.id !== id));
    const nextPending = { win: target, index };
    pendingDeleteRef.current = nextPending;
    setPendingDelete(nextPending);

    deleteTimerRef.current = setTimeout(() => {
      if (pendingDeleteRef.current?.win.id === target.id) {
        commitPendingDelete(pendingDeleteRef.current);
        pendingDeleteRef.current = null;
        setPendingDelete(null);
      }
    }, 5000);
  };

  const handleUndoDelete = () => {
    if (!pendingDeleteRef.current) return;
    if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
    const { win, index } = pendingDeleteRef.current;
    pendingDeleteRef.current = null;
    setPendingDelete(null);
    sfx.chime();
    setWins((prev) => {
      if (prev.some((w) => w.id === win.id)) return prev;
      const copy = [...prev];
      copy.splice(Math.min(index, copy.length), 0, win);
      return copy;
    });
  };

  const handleDismissUndo = () => {
    if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
    if (pendingDeleteRef.current) {
      commitPendingDelete(pendingDeleteRef.current);
      pendingDeleteRef.current = null;
    }
    setPendingDelete(null);
  };

  const visibleWins =
    filterSticker === "all" ? wins : wins.filter((w) => w.sticker === filterSticker);

  const usedStickers = Array.from(new Set(wins.map((w) => w.sticker)));

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={TRANSITION_PAGE}
      className="max-w-5xl mx-auto space-y-5 sm:space-y-10"
    >
      {/* 1. Calm Visual Header (compact single row on mobile) */}
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="hidden sm:flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-400/10 border border-[var(--border-subtle)] shrink-0">
            <WinSticker id="daisy" className="h-9 w-9" />
          </div>
          <div className="space-y-0.5 min-w-0">
            <span className="sm:hidden text-xs text-zinc-400">
              {wins.length > 0 ? `${wins.length} wins kept` : "Every quiet step counts"}
            </span>
            <h1 className="hidden sm:block text-3xl text-zinc-50 leading-tight">
              Small Wins
            </h1>
            <p className="hidden sm:block text-sm text-zinc-400">
              Big or tiny - every quiet step counts.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {wins.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setMobileComposerOpen((v) => !v);
                sfx.tick(520);
              }}
              className="sm:hidden inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-3.5 py-2 text-xs font-medium transition cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{mobileComposerOpen ? "Close" : "Keep win"}</span>
            </button>
          )}

          {wins.length > 0 && (
            <div className="hidden sm:inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-1.5 text-xs text-zinc-400">
              <WinSticker id="smiley" className="h-4 w-4" />
              <span>
                {wins.length} {wins.length === 1 ? "win" : "wins"} kept
              </span>
            </div>
          )}
        </div>
      </header>

      {/* 2. Cozy 1-Field Sticker Capture (collapsed behind "+ Keep win" on mobile once wins exist) */}
      <form
        onSubmit={handleAdd}
        onKeyDown={handleFormModEnter}
        className={`${
          wins.length > 0 && !mobileComposerOpen && !title.trim() ? "hidden sm:block" : "block"
        } mirror-card rounded-3xl p-4 sm:p-6 space-y-4 sm:space-y-5`}
      >
        {winDraft.restoredAt && (title.trim() || note.trim()) && (
          <DraftRestoredPill
            restoredAt={winDraft.restoredAt}
            onDiscard={() => {
              setTitle("");
              setNote("");
              setShowDetails(false);
              winDraft.clearNow();
              sfx.tick(440);
            }}
          />
        )}

        {/* Hand-drawn Sticker Picker Row - flex-wrap with breathing padding so scale never clips */}
        <div className="flex flex-wrap items-center gap-2.5 py-1.5 px-1">
          {WIN_STICKERS.map((st) => {
            const active = sticker === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  setSticker(st.id);
                  sfx.tick(540);
                }}
                title={st.label}
                aria-label={`Choose ${st.label} sticker`}
                className={`group relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border transition-all duration-200 cursor-pointer ${
                  active
                    ? `${st.bgClass} border-[var(--border-strong)] scale-105 shadow-sm`
                    : "border-transparent bg-white/[0.02] opacity-70 hover:opacity-100 hover:bg-white/[0.05] hover:scale-105"
                }`}
              >
                <WinSticker
                  id={st.id}
                  className={`h-9 w-9 transition-transform duration-200 ${
                    active ? "scale-105" : "group-hover:rotate-6"
                  }`}
                />
              </button>
            );
          })}
        </div>

        {/* Single Clean Input + Keep Button */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="What went well - big or tiny?"
            maxLength={220}
            className="flex-1 rounded-2xl border border-[var(--border-subtle)] bg-white/[0.025] px-4 py-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[var(--border-strong)] transition"
          />
          <button
            type="submit"
            disabled={!title.trim() || saving}
            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 px-6 py-3 text-xs font-medium hover:bg-white transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Keep win
          </button>
        </div>

        {/* Quiet Optional Note & Date Drawer */}
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              setShowDetails((v) => !v);
              sfx.tick(480);
            }}
            className="inline-flex items-center gap-1 text-[11px] text-zinc-500 hover:text-zinc-300 transition cursor-pointer"
          >
            {showDetails ? (
              <>
                <ChevronUp className="h-3 w-3" /> Hide note &amp; date
              </>
            ) : (
              <>
                <ChevronDown className="h-3 w-3" /> Add a note or date
              </>
            )}
          </button>

          <span className="text-[11px] text-zinc-600">
            {WIN_STICKERS.find((s) => s.id === sticker)?.label} sticker
          </span>
        </div>

        <AnimatePresence>
          {showDetails && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden -mx-1 px-1 pb-1"
            >
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-1">
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Why it mattered (optional)..."
                  maxLength={600}
                  className="sm:col-span-9 rounded-xl border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2 text-xs text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-[var(--border-strong)]"
                />
                <input
                  type="date"
                  value={winDate}
                  onChange={(e) => setWinDate(e.target.value)}
                  className="sm:col-span-3 rounded-xl border border-[var(--border-subtle)] bg-white/[0.02] px-3 py-2 font-mono text-xs text-zinc-300 focus:outline-none focus:border-[var(--border-strong)]"
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </form>

      {/* 3. Subtle Sticker Filter (single scrollable row on mobile) */}
      {wins.length >= 3 && usedStickers.length >= 2 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar sm:flex-wrap py-0.5">
          <button
            type="button"
            onClick={() => {
              setFilterSticker("all");
              sfx.tick(480);
            }}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs transition cursor-pointer ${
              filterSticker === "all"
                ? "bg-zinc-100 text-zinc-950 font-medium"
                : "bg-white/[0.03] text-zinc-500 hover:text-zinc-200"
            }`}
          >
            All ({wins.length})
          </button>
          {usedStickers.map((stId) => {
            const meta = WIN_STICKERS.find((s) => s.id === stId);
            const active = filterSticker === stId;
            return (
              <button
                key={stId}
                type="button"
                onClick={() => {
                  setFilterSticker(stId);
                  sfx.tick(520);
                }}
                className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs transition cursor-pointer ${
                  active
                    ? "bg-white/[0.1] text-zinc-100 border border-[var(--border-strong)]"
                    : "bg-white/[0.02] text-zinc-500 hover:text-zinc-200 border border-transparent"
                }`}
              >
                <WinSticker id={stId} className="h-4 w-4" />
                <span>{meta?.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* 4. Visual-Forward Sticker Scrapbook Grid or Cozy Empty State */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-44 rounded-3xl mirror-shimmer" />
          ))}
        </div>
      ) : visibleWins.length === 0 ? (
        <section className="rounded-3xl border border-dashed border-[var(--border-strong)] py-12 px-6 text-center space-y-6">
          <div className="flex items-center justify-center gap-4">
            {(["daisy", "smiley", "sprout", "sun"] as WinStickerId[]).map((st, idx) => (
              <motion.div
                key={st}
                animate={{ y: [0, idx % 2 === 0 ? -4 : 4, 0] }}
                transition={{
                  duration: 4.2 + idx * 0.4,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
                className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/[0.03] border border-[var(--border-subtle)]"
              >
                <WinSticker id={st} className="h-10 w-10" />
              </motion.div>
            ))}
          </div>

          <div className="space-y-1.5 max-w-md mx-auto">
            <h2 className="font-serif-soft text-xl text-zinc-100">
              A quiet jar for moments you&apos;re proud of
            </h2>
            <p className="text-xs text-zinc-500 leading-relaxed">
              Finished a chore you dreaded, held a gentle boundary, drank water, or tried again - add
              your first one above.
            </p>
          </div>

          {/* 1-tap gentle inspiration chips (fills input, never auto-saves fake data) */}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {GENTLE_PROMPTS.map((item) => (
              <button
                key={item.text}
                type="button"
                onClick={() => {
                  setTitle(item.text);
                  setSticker(item.sticker);
                  sfx.tick(560);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.05] px-3 py-1.5 text-xs text-zinc-400 hover:text-zinc-200 transition cursor-pointer"
              >
                <WinSticker id={item.sticker} className="h-4 w-4" />
                <span>{item.text}</span>
              </button>
            ))}
          </div>
        </section>
      ) : (
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          <AnimatePresence mode="popLayout" initial={false}>
            {visibleWins.map((win, idx) => {
              const stMeta =
                WIN_STICKERS.find((s) => s.id === win.sticker) ?? WIN_STICKERS[0];
              const tilt = CARD_TILTS[idx % CARD_TILTS.length];

              return (
                <motion.article
                  key={win.id}
                  layout
                  initial={{ opacity: 0, scale: 0.94, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.92 }}
                  transition={SPRING_GENTLE}
                  className={`group mirror-card rounded-3xl p-5 flex flex-col justify-between gap-5 transition-transform duration-300 hover:rotate-0 hover:-translate-y-0.5 ${tilt} ${
                    win.pinned ? "ring-1 ring-amber-300/25" : ""
                  }`}
                >
                  <div className="space-y-4">
                    {/* Top Row: Cozy Hand-Drawn Sticker + Quiet Pin/Delete */}
                    <div className="flex items-start justify-between gap-3">
                      <div
                        className={`flex h-14 w-14 items-center justify-center rounded-2xl ${stMeta.bgClass} border border-[var(--border-subtle)]`}
                      >
                        <WinSticker
                          id={win.sticker}
                          className="h-11 w-11 transition-transform duration-300 group-hover:scale-105 group-hover:-rotate-3"
                        />
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleTogglePin(win.id)}
                          aria-label={win.pinned ? "Unpin win" : "Keep at top"}
                          title={win.pinned ? "Pinned at top" : "Keep at top"}
                          className={`flex h-8 w-8 items-center justify-center rounded-xl transition cursor-pointer ${
                            win.pinned
                              ? "text-amber-300 bg-amber-400/12"
                              : "text-zinc-500 opacity-60 sm:opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:text-zinc-200 hover:bg-white/[0.05]"
                          }`}
                        >
                          <Bookmark
                            className="h-3.5 w-3.5"
                            fill={win.pinned ? "currentColor" : "none"}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(win.id)}
                          aria-label="Remove win"
                          title="Remove"
                          className="flex h-8 w-8 items-center justify-center rounded-xl text-zinc-500 opacity-60 sm:opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:text-rose-300 hover:bg-white/[0.05] transition cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Win Text in Warm Editorial Serif */}
                    <div className="space-y-1.5">
                      <p className="font-serif-soft text-base leading-snug text-zinc-100">
                        {win.title}
                      </p>
                      {win.note && (
                        <p className="text-xs leading-relaxed text-zinc-400">
                          {win.note}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Subtle Footer Date */}
                  <div className="flex items-center justify-between text-[11px] text-zinc-500 pt-1 border-t border-[var(--border-subtle)]">
                    <span>{formatWinDate(win.winDate)}</span>
                    {win.pinned && (
                      <span className="text-amber-300/80 text-[10px]">Kept close</span>
                    )}
                  </div>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </section>
      )}
      <UndoToast
        open={Boolean(pendingDelete)}
        message={
          pendingDelete ? `Removed "${pendingDelete.win.title}"` : ""
        }
        onUndo={handleUndoDelete}
        onDismiss={handleDismissUndo}
      />
    </motion.div>
  );
}
