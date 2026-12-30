"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { SPRING_GENTLE } from "@/lib/motion";
import { Bookmark, Plus, Trash2 } from "lucide-react";
import { DraftRestoredPill } from "@/components/DraftRestoredPill";
import { UndoToast } from "@/components/UndoToast";
import { WIN_STICKERS, WinSticker, type WinStickerId } from "@/components/WinStickers";
import { readDraft, useAutoDraft } from "@/lib/draftStore";
import { handleFormModEnter } from "@/lib/keyboardShortcuts";
import {
  formatPartnerLabels,
  getPersonalNames,
  speakerDisplayName,
  subscribeActiveCouplesSpaceId,
  subscribePersonalNames,
  type PartnerSpeaker,
  type PersonalNames,
} from "@/lib/appSpace";
import {
  createCouplesAppreciation,
  deleteCouplesAppreciation,
  loadCouplesData,
  togglePinCouplesAppreciation,
} from "@/lib/couplesStore";
import { getLocalDateKey } from "@/lib/dateUtils";
import { sfx } from "@/lib/sfx";
import { showCalmToast } from "@/lib/toastStore";
import { PartnerSpeakerPill } from "@/modules/couples/components/PartnerSpeakerPill";
import type { CouplesAppreciationRecord } from "@/modules/couples/types";

const CARD_TILTS = ["-rotate-[0.5deg]", "rotate-[0.45deg]", "-rotate-[0.3deg]", "rotate-[0.55deg]"];

const STARTER_APPRECIATIONS: { text: string; sticker: WinStickerId }[] = [
  { text: "Made coffee without me even asking", sticker: "sun" },
  { text: "Listened calmly when I needed to vent", sticker: "daisy" },
  { text: "Checked in with a warm hug after a long day", sticker: "sprout" },
];

export function CouplesAppreciationsView() {
  const [items, setItems] = useState<CouplesAppreciationRecord[]>([]);
  const [names, setNames] = useState<PersonalNames>({ myName: "", partnerName: "" });
  const [loading, setLoading] = useState(true);

  const [author, setAuthor] = useState<PartnerSpeaker>("partner_a");
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [sticker, setSticker] = useState<WinStickerId>("daisy");
  const [saving, setSaving] = useState(false);

  const apprDraft = useAutoDraft(
    "couples_appreciation_composer",
    { author, title, note, sticker },
    { isEmpty: (d) => !d.title.trim() && !d.note.trim() }
  );

  useEffect(() => {
    const saved = readDraft<{
      author?: PartnerSpeaker;
      title?: string;
      note?: string;
      sticker?: WinStickerId;
    }>("couples_appreciation_composer");
    if (saved?.data && (saved.data.title?.trim() || saved.data.note?.trim())) {
      if (saved.data.author) setAuthor(saved.data.author);
      if (saved.data.title) setTitle(saved.data.title);
      if (saved.data.note) setNote(saved.data.note);
      if (saved.data.sticker) setSticker(saved.data.sticker);
      apprDraft.markHydrated(saved.updatedAt);
    } else {
      apprDraft.markHydrated(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [pendingDelete, setPendingDelete] = useState<{
    item: CouplesAppreciationRecord;
    index: number;
  } | null>(null);
  const deleteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingRef = useRef<{ item: CouplesAppreciationRecord; index: number } | null>(null);

  useEffect(() => {
    setNames(getPersonalNames());
    const unsub = subscribePersonalNames(setNames);
    const refresh = () => {
      loadCouplesData()
        .then((b) => setItems(b.appreciations))
        .finally(() => setLoading(false));
    };
    refresh();
    const unsubSpace = subscribeActiveCouplesSpaceId(refresh);

    return () => {
      unsub();
      unsubSpace();
      if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
      if (pendingRef.current) void deleteCouplesAppreciation(pendingRef.current.item.id);
    };
  }, []);

  const labels = formatPartnerLabels(names);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = title.trim();
    if (!cleaned || saving) return;

    const payload = {
      author,
      title: cleaned,
      note,
      sticker,
    };
    const snapshot = items;
    const optimistic: CouplesAppreciationRecord = {
      id: `temp-appr-${Date.now()}`,
      author: payload.author,
      title: payload.title,
      note: payload.note.trim(),
      sticker: payload.sticker,
      entryDate: getLocalDateKey(),
      pinned: false,
      createdAt: new Date().toISOString(),
    };

    const idx = WIN_STICKERS.findIndex((s) => s.id === sticker);
    apprDraft.clearNow();
    setItems((prev) => [optimistic, ...prev]);
    setTitle("");
    setNote("");
    setSticker(WIN_STICKERS[(idx + 1) % WIN_STICKERS.length].id);
    sfx.chime();

    setSaving(true);
    try {
      const next = await createCouplesAppreciation(payload);
      setItems(next.appreciations);
      showCalmToast({
        message: "Appreciation saved",
        tone: "sage",
        durationMs: 2600,
      });
    } catch {
      setItems(snapshot);
      showCalmToast({
        message: "Could not save appreciation right now",
        tone: "amber",
        durationMs: 3200,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePin = async (id: string) => {
    sfx.tick(620);
    const snapshot = items;
    setItems((prev) =>
      [...prev]
        .map((item) => (item.id === id ? { ...item, pinned: !item.pinned } : item))
        .sort((a, b) => {
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          return b.createdAt.localeCompare(a.createdAt);
        })
    );
    try {
      const next = await togglePinCouplesAppreciation(id);
      setItems(next.appreciations);
    } catch {
      setItems(snapshot);
    }
  };

  const handleDelete = (id: string) => {
    const index = items.findIndex((i) => i.id === id);
    if (index === -1) return;
    const target = items[index];

    if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
    if (pendingRef.current) void deleteCouplesAppreciation(pendingRef.current.item.id);

    sfx.tick(340);
    setItems((prev) => prev.filter((i) => i.id !== id));
    const nextPending = { item: target, index };
    pendingRef.current = nextPending;
    setPendingDelete(nextPending);

    deleteTimerRef.current = setTimeout(() => {
      if (pendingRef.current?.item.id === target.id) {
        void deleteCouplesAppreciation(target.id);
        pendingRef.current = null;
        setPendingDelete(null);
      }
    }, 5000);
  };

  const handleUndo = () => {
    if (!pendingRef.current) return;
    if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
    const { item, index } = pendingRef.current;
    pendingRef.current = null;
    setPendingDelete(null);
    sfx.chime();
    setItems((prev) => {
      const copy = [...prev];
      copy.splice(Math.min(index, copy.length), 0, item);
      return copy;
    });
  };

  const handleDismiss = () => {
    if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
    if (pendingRef.current) {
      void deleteCouplesAppreciation(pendingRef.current.item.id);
      pendingRef.current = null;
    }
    setPendingDelete(null);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-9">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-400/12 border border-[var(--border-subtle)] shrink-0">
            <WinSticker id="daisy" className="h-9 w-9" />
          </div>
          <div className="space-y-0.5">
            <h1 className="text-2xl sm:text-3xl text-zinc-50 leading-tight">
              Appreciations
            </h1>
            <p className="text-sm text-zinc-400">
              Little things {labels.pairTitle} love and appreciate about each other.
            </p>
          </div>
        </div>

        <PartnerSpeakerPill
          value={author}
          onChange={setAuthor}
          names={names}
          layoutPrefix="appreciation-author"
          prefixLabel="From"
        />
      </header>

      <form onSubmit={handleAdd} onKeyDown={handleFormModEnter} className="mirror-card rounded-3xl p-5 sm:p-6 space-y-4">
        {apprDraft.restoredAt && (title.trim() || note.trim()) && (
          <DraftRestoredPill
            restoredAt={apprDraft.restoredAt}
            onDiscard={() => {
              setTitle("");
              setNote("");
              apprDraft.clearNow();
              sfx.tick(440);
            }}
          />
        )}

        <div className="flex flex-wrap items-center gap-2.5 py-1 px-1">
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
                aria-label={`Choose ${st.label} sticker`}
                className={`flex h-11 w-11 items-center justify-center rounded-2xl border transition cursor-pointer ${
                  active
                    ? `${st.bgClass} border-[var(--border-strong)] scale-105`
                    : "border-transparent bg-white/[0.02] opacity-75 hover:opacity-100"
                }`}
              >
                <WinSticker id={st.id} className="h-8 w-8" />
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Something thoughtful or sweet you noticed..."
            maxLength={220}
            className="mirror-input flex-1 rounded-2xl px-4 py-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!title.trim() || saving}
            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 px-6 py-3 text-xs font-medium hover:bg-white transition cursor-pointer disabled:opacity-35 shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Keep note
          </button>
        </div>
      </form>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-44 rounded-3xl mirror-shimmer" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <section className="rounded-3xl border border-dashed border-[var(--border-strong)] py-12 px-6 text-center space-y-5">
          <div className="space-y-1.5 max-w-md mx-auto">
            <h2 className="font-serif-soft text-xl text-zinc-100">
              A shared jar for warm moments
            </h2>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Small thank-yous build lasting warmth. Tap an idea or write your own above.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            {STARTER_APPRECIATIONS.map((s) => (
              <button
                key={s.text}
                type="button"
                onClick={() => {
                  setTitle(s.text);
                  setSticker(s.sticker);
                  sfx.tick(540);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] hover:bg-white/[0.06] px-3.5 py-1.5 text-xs text-zinc-300 transition cursor-pointer"
              >
                <WinSticker id={s.sticker} className="h-4 w-4" />
                {s.text}
              </button>
            ))}
          </div>
        </section>
      ) : (
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          <AnimatePresence mode="popLayout" initial={false}>
            {items.map((item, idx) => {
              const stMeta =
                WIN_STICKERS.find((s) => s.id === item.sticker) ?? WIN_STICKERS[0];
              const tilt = CARD_TILTS[idx % CARD_TILTS.length];
              return (
                <motion.article
                  key={item.id}
                  layout
                  initial={{ opacity: 0, scale: 0.94, y: 8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.92 }}
                  transition={SPRING_GENTLE}
                  className={`group mirror-card rounded-3xl p-5 flex flex-col justify-between gap-5 transition-transform duration-300 hover:rotate-0 hover:-translate-y-0.5 ${tilt} ${
                    item.pinned ? "ring-1 ring-amber-300/25" : ""
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div
                        className={`flex h-13 w-13 items-center justify-center rounded-2xl ${stMeta.bgClass} border border-[var(--border-subtle)]`}
                      >
                        <WinSticker id={item.sticker} className="h-10 w-10" />
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDelete(item.id)}
                          aria-label="Remove appreciation"
                          className="flex h-8 w-8 items-center justify-center rounded-xl text-zinc-500 opacity-60 sm:opacity-0 group-hover:opacity-100 hover:text-rose-300 transition cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleTogglePin(item.id)}
                          aria-label={item.pinned ? "Unpin" : "Pin"}
                          className={`flex h-8 w-8 items-center justify-center rounded-xl transition cursor-pointer ${
                            item.pinned
                              ? "text-amber-300 bg-amber-400/12"
                              : "text-zinc-500 opacity-60 sm:opacity-0 group-hover:opacity-100 hover:text-zinc-100"
                          }`}
                        >
                          <Bookmark
                            className="h-3.5 w-3.5"
                            fill={item.pinned ? "currentColor" : "none"}
                          />
                        </button>
                      </div>
                    </div>

                    <p className="font-serif-soft text-base leading-snug text-zinc-100">
                      {item.title}
                    </p>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-zinc-500 pt-2 border-t border-[var(--border-subtle)]">
                    <span>From {speakerDisplayName(item.author, names)}</span>
                    <span>
                      {(() => {
                        const parts = item.entryDate.split("-").map(Number);
                        if (parts.length === 3 && parts.every(Number.isFinite)) {
                          return new Date(parts[0], parts[1] - 1, parts[2]).toLocaleDateString(
                            undefined,
                            { month: "short", day: "numeric" }
                          );
                        }
                        return item.entryDate;
                      })()}
                    </span>
                  </div>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </section>
      )}

      <UndoToast
        open={Boolean(pendingDelete)}
        message={pendingDelete ? `Removed "${pendingDelete.item.title}"` : ""}
        onUndo={handleUndo}
        onDismiss={handleDismiss}
      />
    </div>
  );
}
