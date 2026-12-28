"use client";

import React, { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Check, Clock, Edit3, X } from "lucide-react";
import type {
  MarkerHistoryEntry,
  MarkerStatus,
  MaturityMarker,
} from "@/types/mirror";
import { STATUS_META, StatusPill } from "@/components/StatusPill";
import { sfx } from "@/lib/sfx";
import {
  handleActionModEnter,
  useSubmitShortcutLabel,
} from "@/lib/keyboardShortcuts";
import { isWebMode, webListMarkers, webUpdateMarker } from "@/lib/webStore";

const STATUS_ORDER: MarkerStatus[] = ["strong", "building", "focus", "therapy"];

export default function MarkersPage() {
  const submitShortcut = useSubmitShortcutLabel();
  const [markers, setMarkers] = useState<MaturityMarker[]>([]);
  const [history, setHistory] = useState<MarkerHistoryEntry[]>([]);
  const [filter, setFilter] = useState<MarkerStatus | "all">("all");
  const [selected, setSelected] = useState<MaturityMarker | null>(null);

  // Edit drawer state
  const [draftStatus, setDraftStatus] = useState<MarkerStatus>("building");
  const [draftTakeaway, setDraftTakeaway] = useState("");
  const [draftNotes, setDraftNotes] = useState("");
  const [historyNote, setHistoryNote] = useState("");
  const [saving, setSaving] = useState(false);

  const load = async () => {
    if (isWebMode()) {
      const data = webListMarkers();
      setMarkers(data.markers);
      setHistory(data.history);
      return;
    }
    const res = await fetch("/api/markers");
    if (res.ok) {
      const data = await res.json();
      setMarkers(data.markers || []);
      setHistory(data.history || []);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openEditor = (m: MaturityMarker) => {
    sfx.tick(560);
    setSelected(m);
    setDraftStatus(m.status);
    setDraftTakeaway(m.takeaway);
    setDraftNotes(m.notes || "");
    setHistoryNote("");
  };

  const saveEdit = async () => {
    if (!selected) return;
    const target = selected;
    const nextStatus = draftStatus;
    const nextTakeaway = draftTakeaway;
    const nextNotes = draftNotes;
    const nextHistoryNote = historyNote.trim() || undefined;

    if (isWebMode()) {
      const data = webUpdateMarker({
        id: target.id,
        status: nextStatus,
        takeaway: nextTakeaway,
        notes: nextNotes,
        historyNote: nextHistoryNote,
      });
      setMarkers(data.markers);
      setHistory(data.history);
      sfx.statusShift(nextStatus === "strong" || nextStatus === "building");
      setSelected(null);
      return;
    }

    // Optimistically update marker, prepend history entry if status/note changed, and close drawer immediately
    const prevMarkers = markers;
    const prevHistory = history;
    const nowIso = new Date().toISOString();

    setMarkers((prev) =>
      prev.map((m) =>
        m.id === target.id
          ? {
              ...m,
              status: nextStatus,
              takeaway: nextTakeaway,
              notes: nextNotes,
              updatedAt: nowIso,
            }
          : m
      )
    );
    if (nextStatus !== target.status || nextHistoryNote) {
      const optimisticEntry: MarkerHistoryEntry = {
        id: -Date.now(),
        markerId: target.id,
        previousStatus: target.status,
        newStatus: nextStatus,
        note: nextHistoryNote || `Updated to ${nextStatus}`,
        recordedAt: nowIso,
      };
      setHistory((prev) => [optimisticEntry, ...prev]);
    }
    sfx.statusShift(nextStatus === "strong" || nextStatus === "building");
    setSelected(null);

    setSaving(true);
    try {
      const res = await fetch("/api/markers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: target.id,
          status: nextStatus,
          takeaway: nextTakeaway,
          notes: nextNotes,
          historyNote: nextHistoryNote,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setMarkers(data.markers);
        setHistory(data.history);
      } else {
        setMarkers(prevMarkers);
        setHistory(prevHistory);
      }
    } catch {
      setMarkers(prevMarkers);
      setHistory(prevHistory);
    } finally {
      setSaving(false);
    }
  };

  const counts = useMemo(() => {
    const next = {
      all: markers.length,
      strong: 0,
      building: 0,
      focus: 0,
      therapy: 0,
    };
    for (const m of markers) {
      next[m.status] += 1;
    }
    return next;
  }, [markers]);

  const markerById = useMemo(
    () => new Map(markers.map((m) => [m.id, m])),
    [markers]
  );

  const filtered = useMemo(
    () => (filter === "all" ? markers : markers.filter((m) => m.status === filter)),
    [markers, filter]
  );

  const selectedHistory = useMemo(
    () => (selected ? history.filter((h) => h.markerId === selected.id) : []),
    [history, selected]
  );

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="font-serif-soft text-2xl sm:font-sans sm:font-semibold tracking-tight text-zinc-50">
            20 Signs of Emotional Maturity
          </h1>
          <p className="hidden sm:block text-xs text-zinc-400 mt-1">
            Click any sign to update where you are today or jot down a quick reflection.
          </p>
        </div>

        {/* Status Filter Pills */}
        <div className="flex flex-nowrap overflow-x-auto no-scrollbar -mx-1 px-1 pb-0.5 sm:mx-0 sm:px-0 sm:pb-0 sm:flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setFilter("all");
              sfx.tick(460);
            }}
            className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium border transition cursor-pointer ${
              filter === "all"
                ? "border-zinc-100 bg-zinc-100 text-zinc-950"
                : "border-white/[0.07] bg-white/[0.02] text-zinc-400 hover:text-zinc-200"
            }`}
          >
            All ({counts.all})
          </button>
          {STATUS_ORDER.map((st) => {
            const meta = STATUS_META[st];
            const active = filter === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => {
                  setFilter(st);
                  sfx.tick(540);
                }}
                className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium border transition cursor-pointer ${
                  active
                    ? meta.pillClass
                    : "border-white/[0.07] bg-white/[0.02] text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
                {meta.label} ({counts[st]})
              </button>
            );
          })}
        </div>
      </div>

      {/* Mobile Card List (< sm) + Crisp Dark Table (sm+) */}
      <div className="sm:hidden space-y-2">
        {filtered.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => openEditor(m)}
            className="mirror-card cv-auto w-full rounded-2xl p-3.5 text-left space-y-1.5 active:scale-[0.99] transition cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] text-zinc-500 truncate">
                #{m.number} · {m.category}
              </span>
              <StatusPill status={m.status} />
            </div>
            <div className="text-sm font-medium text-zinc-100 leading-snug">
              {m.sign}
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed line-clamp-2">
              {m.takeaway}
            </p>
          </button>
        ))}
      </div>

      <div className="hidden sm:block mirror-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.08] bg-white/[0.02] text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                <th className="py-3.5 pl-5 pr-3 w-12">#</th>
                <th className="py-3.5 px-3">Sign</th>
                <th className="py-3.5 px-3 w-36">Status</th>
                <th className="py-3.5 px-3">Quick Takeaway</th>
                <th className="py-3.5 pl-2 pr-5 w-10 text-right"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05] text-sm">
              {filtered.map((m) => (
                <tr
                  key={m.id}
                  onClick={() => openEditor(m)}
                  className="group hover:bg-white/[0.035] transition-colors cursor-pointer"
                >
                  <td className="py-3.5 pl-5 pr-3 font-mono text-xs text-zinc-500">
                    {m.number}
                  </td>
                  <td className="py-3.5 px-3 font-medium text-zinc-100">
                    <div>{m.sign}</div>
                    <div className="text-[10px] text-zinc-500 mt-0.5">{m.category}</div>
                  </td>
                  <td className="py-3.5 px-3 whitespace-nowrap">
                    <StatusPill status={m.status} />
                  </td>
                  <td className="py-3.5 px-3 text-zinc-300 text-sm">
                    {m.takeaway}
                  </td>
                  <td className="py-3.5 pl-2 pr-5 text-right">
                    <Edit3 className="h-3.5 w-3.5 text-zinc-600 group-hover:text-zinc-200 transition inline-block" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Progression Timeline */}
      {history.length > 0 && (
        <div className="mirror-card rounded-2xl p-5 space-y-3 cv-auto">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
            <Clock className="h-3.5 w-3.5 text-emerald-400" />
            Status Progression History
          </div>
          <div className="space-y-2">
            {history.slice(0, 8).map((h) => {
              const marker = markerById.get(h.markerId);
              return (
                <div
                  key={h.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/[0.02] border border-white/[0.05] px-3.5 py-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-zinc-500">
                      {h.recordedAt.slice(0, 10)}
                    </span>
                    <span className="font-medium text-zinc-200">
                      #{marker?.number} {marker?.sign}
                    </span>
                    <span className="text-zinc-500">·</span>
                    <span className="text-zinc-400">{h.note}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {h.previousStatus && <StatusPill status={h.previousStatus} compact />}
                    <span className="text-zinc-500">→</span>
                    <StatusPill status={h.newStatus} compact />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Slide-over Editor Modal */}
      <AnimatePresence>
        {selected && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelected(null)}
            className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-6 overflow-y-auto overscroll-contain"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={`Edit marker #${selected.number}`}
              initial={{ opacity: 0, y: 16, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg my-auto rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-5 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-xs font-mono text-zinc-500">
                    MARKER #{selected.number} · {selected.category.toUpperCase()}
                  </div>
                  <h2 className="text-lg font-semibold text-zinc-50 mt-0.5">
                    {selected.sign}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="rounded-xl p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Status selector */}
              <div className="space-y-2">
                <label className="text-xs font-medium text-zinc-400">
                  Current Status
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {STATUS_ORDER.map((st) => {
                    const meta = STATUS_META[st];
                    const active = draftStatus === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => {
                          setDraftStatus(st);
                          sfx.tick(560);
                        }}
                        className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition cursor-pointer ${
                          active
                            ? meta.pillClass
                            : "border-white/[0.08] bg-white/[0.02] text-zinc-400 hover:border-white/20"
                        }`}
                      >
                        <span className="flex items-center gap-2 text-xs font-medium">
                          <span className={`h-2.5 w-2.5 rounded-full ${meta.dotClass}`} />
                          {meta.label}
                        </span>
                        {active && <Check className="h-3.5 w-3.5" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-400">
                  Quick Takeaway
                </label>
                <input
                  type="text"
                  value={draftTakeaway}
                  onChange={(e) => setDraftTakeaway(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-sm text-zinc-100 focus:outline-none focus:border-white/30"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-400">
                  Private Reflection Notes
                </label>
                <textarea
                  rows={3}
                  value={draftNotes}
                  onChange={(e) => setDraftNotes(e.target.value)}
                  onKeyDown={(e) => handleActionModEnter(e, () => void saveEdit(), !saving)}
                  placeholder="Patterns, therapy prompts, or concrete reminders..."
                  className="w-full rounded-xl border border-white/10 bg-black/40 p-3 text-xs text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-white/30"
                />
              </div>

              {draftStatus !== selected.status && (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-emerald-300">
                    Why did this marker shift? (logged in progression history)
                  </label>
                  <input
                    type="text"
                    value={historyNote}
                    onChange={(e) => setHistoryNote(e.target.value)}
                    placeholder="e.g. Spoke honestly instead of pulling away"
                    className="w-full rounded-xl border border-emerald-500/30 bg-emerald-500/[0.06] px-3.5 py-2 text-xs text-emerald-50 placeholder:text-emerald-200/40 focus:outline-none"
                  />
                </div>
              )}

              {selectedHistory.length > 0 && (
                <div className="space-y-1.5 border-t border-white/[0.06] pt-3">
                  <div className="text-[11px] font-medium text-zinc-500">
                    Marker History
                  </div>
                  <div className="space-y-1 max-h-24 overflow-y-auto text-[11px] text-zinc-400">
                    {selectedHistory.map((h) => (
                      <div key={h.id} className="flex items-center justify-between">
                        <span>
                          {h.recordedAt.slice(0, 10)} - {h.note}
                        </span>
                        <span className="font-mono text-zinc-300">
                          {h.previousStatus} → {h.newStatus}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="rounded-xl px-4 py-2 text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={saveEdit}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-100 text-zinc-950 px-5 py-2 text-xs font-semibold hover:bg-white transition cursor-pointer"
                >
                  {saving ? "Saving..." : "Save Marker"}
                  {!saving && (
                    <kbd className="hidden sm:inline font-mono text-[10px] opacity-55">
                      {submitShortcut}
                    </kbd>
                  )}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
