"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronRight,
  Eye,
  EyeOff,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Repeat,
  Trash2,
  X,
} from "lucide-react";
import { DraftRestoredPill } from "@/components/DraftRestoredPill";
import { PatternStatusGlyph } from "@/components/PatternStatusGlyph";
import { TendingDots } from "@/components/TendingDots";
import { SOFT_SPOT_EMBLEMS, SoftSpotEmblem } from "@/components/SoftSpotEmblems";
import { UndoToast } from "@/components/UndoToast";
import { readDraft, useAutoDraft } from "@/lib/draftStore";
import { handleFormModEnter } from "@/lib/keyboardShortcuts";
import {
  formatPartnerLabels,
  getPersonalNames,
  subscribeActiveCouplesSpaceId,
  subscribePersonalNames,
  type PersonalNames,
} from "@/lib/appSpace";
import {
  createCouplesLoop,
  deleteCouplesLoop,
  loadCouplesData,
  updateCouplesLoop,
} from "@/lib/couplesStore";
import { sfx } from "@/lib/sfx";
import type { CouplesLoopRecord, CouplesLoopStage } from "@/modules/couples/types";
import type { SoftSpotEmblemId, SoftSpotStage } from "@/types/mirror";

function toPatternStage(stage: CouplesLoopStage): SoftSpotStage {
  if (stage === "active") return "tender";
  if (stage === "noticing") return "noticing";
  return "softening";
}

const STAGE_META: {
  id: CouplesLoopStage;
  label: string;
  pill: string;
}[] = [
  {
    id: "active",
    label: "Active",
    pill: "border-rose-400/35 bg-rose-500/14 text-rose-200",
  },
  {
    id: "noticing",
    label: "Noticing",
    pill: "border-amber-400/40 bg-amber-500/14 text-amber-200",
  },
  {
    id: "steadier",
    label: "Steadier",
    pill: "border-emerald-400/40 bg-emerald-500/14 text-emerald-200",
  },
];

const STARTER_LOOPS = [
  {
    title: "One pushes to solve right away while the other pulls back",
    emblem: "pebble" as SoftSpotEmblemId,
    pauseSignal: "Say 'timeout - I love you' and take 15 minutes in separate rooms",
    partnerAFeels: "Worried that distance means we're drifting apart",
    partnerBFeels: "Overwhelmed and worried about saying the wrong thing",
    repairRitual: "Come back with tea and take turns sharing one sentence each",
  },
  {
    title: "Small logistical stress turns into sharp tone",
    emblem: "candle" as SoftSpotEmblemId,
    pauseSignal: "Touch shoulders gently and say 'same team'",
    partnerAFeels: "Stretched thin and wanting to feel supported",
    partnerBFeels: "Caught off guard and feeling criticized",
    repairRitual: "Name the stress instead of each other and divide one task",
  },
  {
    title: "Waiting for the other person to reach out first after tension",
    emblem: "raindrop" as SoftSpotEmblemId,
    pauseSignal: "Send a warm emoji or make a small gesture before bed",
    partnerAFeels: "Afraid of being brushed off if I reach out first",
    partnerBFeels: "Unsure if the other wants space or closeness",
    repairRitual: "Trade 2 minutes of quiet listening the next morning",
  },
];

const COUPLES_LOOPS_VIEW_KEY = "lovemyself_couples_loops_view_v1";

export function CouplesLoopsView() {
  const [loops, setLoops] = useState<CouplesLoopRecord[]>([]);
  const [names, setNames] = useState<PersonalNames>({ myName: "", partnerName: "" });
  const [loading, setLoading] = useState(true);
  const [mounted, setMounted] = useState(false);

  const [blurOn, setBlurOn] = useState(false);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(COUPLES_LOOPS_VIEW_KEY);
      if (saved === "grid" || saved === "list") {
        setViewMode(saved);
      }
    } catch {
      // ignore
    }
  }, []);

  const changeViewMode = (next: "grid" | "list") => {
    setViewMode(next);
    sfx.tick(510);
    try {
      window.localStorage.setItem(COUPLES_LOOPS_VIEW_KEY, next);
    } catch {
      // ignore
    }
  };
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [emblem, setEmblem] = useState<SoftSpotEmblemId>("pebble");
  const [stage, setStage] = useState<CouplesLoopStage>("active");
  const [pauseSignal, setPauseSignal] = useState("");
  const [partnerAFeels, setPartnerAFeels] = useState("");
  const [partnerBFeels, setPartnerBFeels] = useState("");
  const [repairRitual, setRepairRitual] = useState("");
  const [saving, setSaving] = useState(false);

  const loopDraft = useAutoDraft(
    "couples_loop_composer",
    { title, emblem, stage, pauseSignal, partnerAFeels, partnerBFeels, repairRitual },
    {
      enabled: !editingId,
      isEmpty: (d) =>
        !d.title.trim() &&
        !d.pauseSignal.trim() &&
        !d.partnerAFeels.trim() &&
        !d.partnerBFeels.trim() &&
        !d.repairRitual.trim(),
    }
  );

  useEffect(() => {
    const saved = readDraft<{
      title?: string;
      emblem?: SoftSpotEmblemId;
      stage?: CouplesLoopStage;
      pauseSignal?: string;
      partnerAFeels?: string;
      partnerBFeels?: string;
      repairRitual?: string;
    }>("couples_loop_composer");
    if (
      saved?.data &&
      (saved.data.title?.trim() ||
        saved.data.pauseSignal?.trim() ||
        saved.data.repairRitual?.trim())
    ) {
      if (saved.data.title) setTitle(saved.data.title);
      if (saved.data.emblem) setEmblem(saved.data.emblem);
      if (saved.data.stage) setStage(saved.data.stage);
      if (saved.data.pauseSignal) setPauseSignal(saved.data.pauseSignal);
      if (saved.data.partnerAFeels) setPartnerAFeels(saved.data.partnerAFeels);
      if (saved.data.partnerBFeels) setPartnerBFeels(saved.data.partnerBFeels);
      if (saved.data.repairRitual) setRepairRitual(saved.data.repairRitual);
      setComposerOpen(true);
      loopDraft.markHydrated(saved.updatedAt);
    } else {
      loopDraft.markHydrated(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [pendingDelete, setPendingDelete] = useState<{
    loop: CouplesLoopRecord;
    index: number;
  } | null>(null);
  const deleteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingRef = useRef<{ loop: CouplesLoopRecord; index: number } | null>(null);

  useEffect(() => {
    setMounted(true);
    setNames(getPersonalNames());
    const unsub = subscribePersonalNames(setNames);
    const refresh = () => {
      loadCouplesData()
        .then((b) => {
          setLoops(b.loops);
          setComposerOpen((prev) => prev || b.loops.length === 0);
        })
        .finally(() => setLoading(false));
    };
    refresh();
    const unsubSpace = subscribeActiveCouplesSpaceId(refresh);

    return () => {
      unsub();
      unsubSpace();
      if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
      if (pendingRef.current) void deleteCouplesLoop(pendingRef.current.loop.id);
    };
  }, []);

  const labels = formatPartnerLabels(names);
  const selectedLoop = selectedId ? loops.find((l) => l.id === selectedId) ?? null : null;

  const resetForm = (close = false) => {
    loopDraft.clearNow();
    setEditingId(null);
    setTitle("");
    setStage("active");
    setPauseSignal("");
    setPartnerAFeels("");
    setPartnerBFeels("");
    setRepairRitual("");
    if (close) setComposerOpen(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || saving) return;

    const payload = {
      title: title.trim(),
      emblem,
      stage,
      pauseSignal: pauseSignal.trim(),
      partnerAFeels: partnerAFeels.trim(),
      partnerBFeels: partnerBFeels.trim(),
      repairRitual: repairRitual.trim(),
      pillar: null,
    };
    const currentEditingId = editingId;
    const snapshot = loops;
    const nowIso = new Date().toISOString();

    if (currentEditingId) {
      setLoops((prev) =>
        prev.map((l) =>
          l.id === currentEditingId ? { ...l, ...payload, updatedAt: nowIso } : l
        )
      );
    } else {
      const optimistic: CouplesLoopRecord = {
        id: `temp-loop-${Date.now()}`,
        ...payload,
        cameUpCount: 0,
        repairedCount: 0,
        lastRepairedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setLoops((prev) => [optimistic, ...prev]);
    }
    sfx.chime();
    resetForm(true);

    setSaving(true);
    try {
      const next = currentEditingId
        ? await updateCouplesLoop(currentEditingId, payload)
        : await createCouplesLoop(payload);
      setLoops(next.loops);
    } catch {
      setLoops(snapshot);
    } finally {
      setSaving(false);
    }
  };

  const handleAction = async (id: string, action: "came_up" | "repaired") => {
    if (action === "repaired") sfx.chime();
    else sfx.tick(480);

    const snapshot = loops;
    const nowIso = new Date().toISOString();
    setLoops((prev) =>
      prev.map((l) =>
        l.id === id
          ? {
              ...l,
              cameUpCount: action === "came_up" ? l.cameUpCount + 1 : l.cameUpCount,
              repairedCount:
                action === "repaired" ? l.repairedCount + 1 : l.repairedCount,
              lastRepairedAt: action === "repaired" ? nowIso : l.lastRepairedAt,
              updatedAt: nowIso,
            }
          : l
      )
    );
    try {
      const next = await updateCouplesLoop(id, { action });
      setLoops(next.loops);
    } catch {
      setLoops(snapshot);
    }
  };

  const handleStage = async (id: string, nextStage: CouplesLoopStage) => {
    sfx.tick(540);
    const snapshot = loops;
    const nowIso = new Date().toISOString();
    setLoops((prev) =>
      prev.map((l) =>
        l.id === id ? { ...l, stage: nextStage, updatedAt: nowIso } : l
      )
    );
    try {
      const next = await updateCouplesLoop(id, { stage: nextStage });
      setLoops(next.loops);
    } catch {
      setLoops(snapshot);
    }
  };

  const handleDelete = (id: string) => {
    const index = loops.findIndex((l) => l.id === id);
    if (index === -1) return;
    const target = loops[index];

    if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
    if (pendingRef.current) void deleteCouplesLoop(pendingRef.current.loop.id);

    sfx.tick(340);
    setSelectedId(null);
    setLoops((prev) => prev.filter((l) => l.id !== id));
    const nextPending = { loop: target, index };
    pendingRef.current = nextPending;
    setPendingDelete(nextPending);

    deleteTimerRef.current = setTimeout(() => {
      if (pendingRef.current?.loop.id === target.id) {
        void deleteCouplesLoop(target.id);
        pendingRef.current = null;
        setPendingDelete(null);
      }
    }, 5000);
  };

  const handleUndo = () => {
    if (!pendingRef.current) return;
    if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
    const { loop, index } = pendingRef.current;
    pendingRef.current = null;
    setPendingDelete(null);
    sfx.chime();
    setLoops((prev) => {
      const copy = [...prev];
      copy.splice(Math.min(index, copy.length), 0, loop);
      return copy;
    });
  };

  const handleDismiss = () => {
    if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
    if (pendingRef.current) {
      void deleteCouplesLoop(pendingRef.current.loop.id);
      pendingRef.current = null;
    }
    setPendingDelete(null);
  };

  const blurClass = blurOn
    ? "blur-[6px] group-hover/veil:blur-0 transition duration-200 select-none"
    : "";

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-400/10 border border-[var(--border-subtle)] shrink-0">
            <Repeat className="h-5 w-5 text-amber-300" />
          </div>
          <div className="space-y-0.5">
            <h1 className="text-2xl sm:text-3xl text-zinc-50 leading-tight">Our Loops</h1>
            <p className="text-sm text-zinc-400">
              It&apos;s {labels.pairTitle} vs. the loop - map your pause signals &amp; repair rituals.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setBlurOn((v) => !v);
              sfx.tick(500);
            }}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs border transition cursor-pointer ${
              blurOn
                ? "border-amber-400/40 bg-amber-500/12 text-amber-200"
                : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-100"
            }`}
          >
            {blurOn ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {blurOn ? "Privacy blur on" : "Privacy blur"}
          </button>

          {loops.length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (composerOpen && !editingId) setComposerOpen(false);
                else {
                  resetForm(false);
                  setComposerOpen(true);
                }
                sfx.tick(540);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-2 text-xs font-medium transition cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              {composerOpen && !editingId ? "Close form" : "Add Loop"}
            </button>
          )}
        </div>
      </header>

      {composerOpen && (
        <form onSubmit={handleSubmit} onKeyDown={handleFormModEnter} className="mirror-card rounded-3xl p-5 sm:p-6 space-y-4">
          {loopDraft.restoredAt && !editingId && (
            <DraftRestoredPill
              restoredAt={loopDraft.restoredAt}
              label="Loop draft restored"
              onDiscard={() => resetForm(false)}
            />
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 py-1.5 px-1">
              {SOFT_SPOT_EMBLEMS.map((em) => (
                <button
                  key={em.id}
                  type="button"
                  onClick={() => {
                    setEmblem(em.id);
                    sfx.tick(520);
                  }}
                  className={`flex h-10 w-10 items-center justify-center rounded-xl transition cursor-pointer ${
                    emblem === em.id
                      ? `${em.bgClass} ring-2 ring-amber-400/50 scale-105`
                      : "bg-white/[0.025] opacity-75 hover:opacity-100"
                  }`}
                >
                  <SoftSpotEmblem id={em.id} className="h-7 w-7" />
                </button>
              ))}
            </div>
            <div className="inline-flex rounded-full border border-[var(--border-subtle)] p-1 text-xs">
              {STAGE_META.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStage(s.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 transition cursor-pointer border ${
                    stage === s.id
                      ? `${s.pill} font-medium`
                      : "border-transparent text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  <PatternStatusGlyph
                    stage={toPatternStage(s.id)}
                    className="h-3.5 w-3.5"
                    showTooltip={false}
                  />
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Name the recurring loop (e.g., One wants to solve now, the other needs quiet)..."
            maxLength={180}
            className="mirror-input w-full rounded-2xl px-4 py-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={partnerAFeels}
              onChange={(e) => setPartnerAFeels(e.target.value)}
              placeholder={`What ${labels.me} feels underneath (optional)...`}
              className="mirror-input rounded-2xl px-4 py-2.5 text-xs text-zinc-200 placeholder:text-zinc-500 focus:outline-none"
            />
            <input
              type="text"
              value={partnerBFeels}
              onChange={(e) => setPartnerBFeels(e.target.value)}
              placeholder={`What ${labels.partner} feels underneath (optional)...`}
              className="mirror-input rounded-2xl px-4 py-2.5 text-xs text-zinc-200 placeholder:text-zinc-500 focus:outline-none"
            />
            <input
              type="text"
              value={pauseSignal}
              onChange={(e) => setPauseSignal(e.target.value)}
              placeholder="Our agreed pause signal (optional)..."
              className="mirror-input rounded-2xl px-4 py-2.5 text-xs text-zinc-200 placeholder:text-zinc-500 focus:outline-none"
            />
            <input
              type="text"
              value={repairRitual}
              onChange={(e) => setRepairRitual(e.target.value)}
              placeholder="How we come back together (optional)..."
              className="mirror-input rounded-2xl px-4 py-2.5 text-xs text-zinc-200 placeholder:text-zinc-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2">
            {loops.length > 0 && (
              <button
                type="button"
                onClick={() => resetForm(true)}
                className="rounded-full border border-[var(--border-subtle)] px-4 py-2 text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={!title.trim() || saving}
              className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2 text-xs font-medium transition cursor-pointer disabled:opacity-35"
            >
              <Plus className="h-3.5 w-3.5" />
              {editingId ? "Save changes" : "Save Loop"}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-32 rounded-2xl mirror-shimmer" />
          ))}
        </div>
      ) : loops.length === 0 ? (
        <section className="space-y-3">
          <div className="text-xs text-zinc-400">
            Common couples loops - tap any to personalize for {labels.pairTitle}:
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {STARTER_LOOPS.map((st) => (
              <button
                key={st.title}
                type="button"
                onClick={() => {
                  setTitle(st.title);
                  setEmblem(st.emblem);
                  setPauseSignal(st.pauseSignal);
                  setPartnerAFeels(st.partnerAFeels);
                  setPartnerBFeels(st.partnerBFeels);
                  setRepairRitual(st.repairRitual);
                  setComposerOpen(true);
                  sfx.tick(560);
                }}
                className="mirror-card rounded-2xl p-4 text-left hover:border-[var(--border-strong)] transition cursor-pointer space-y-2"
              >
                <div className="flex items-center gap-2.5">
                  <SoftSpotEmblem id={st.emblem} className="h-6 w-6 shrink-0" />
                  <span className="font-serif-soft text-sm text-zinc-100 leading-snug">
                    {st.title}
                  </span>
                </div>
                <p className="text-xs text-zinc-400 line-clamp-2">{st.pauseSignal}</p>
              </button>
            ))}
          </div>
        </section>
      ) : (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-400">{loops.length} saved</span>
            <div
              role="group"
              aria-label="Loops layout"
              className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-white/[0.02] p-0.5"
            >
              <button
                type="button"
                onClick={() => changeViewMode("grid")}
                aria-label="Card view"
                aria-pressed={viewMode === "grid"}
                title="Card view"
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 sm:py-1 text-xs transition cursor-pointer ${
                  viewMode === "grid"
                    ? "border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-zinc-50 font-medium shadow-xs"
                    : "border border-transparent text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Cards</span>
              </button>
              <button
                type="button"
                onClick={() => changeViewMode("list")}
                aria-label="List view"
                aria-pressed={viewMode === "list"}
                title="List view"
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 sm:py-1 text-xs transition cursor-pointer ${
                  viewMode === "list"
                    ? "border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-zinc-50 font-medium shadow-xs"
                    : "border border-transparent text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <List className="h-3.5 w-3.5" />
                <span className="hidden md:inline">List</span>
              </button>
            </div>
          </div>

          <div
            className={
              viewMode === "grid"
                ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5"
                : "mirror-card rounded-2xl divide-y divide-[var(--border-subtle)] overflow-hidden"
            }
          >
            {loops.map((loop) => {
              return (
                <button
                  key={loop.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(loop.id);
                    sfx.tick(540);
                  }}
                  className={
                    viewMode === "grid"
                      ? "group group/veil mirror-card rounded-2xl p-4 sm:p-5 text-left hover:border-[var(--border-strong)] transition cursor-pointer flex flex-col justify-between gap-3.5"
                      : "group group/veil w-full px-4 py-3.5 text-left hover:bg-white/[0.03] transition flex items-center justify-between gap-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring)]"
                  }
                >
                  <div className="space-y-2.5 min-w-0">
                    <div className="flex items-start gap-3 min-w-0">
                      <SoftSpotEmblem id={loop.emblem} className="h-7 w-7 shrink-0" />
                      <span
                        className={`font-serif-soft text-base text-zinc-100 leading-snug ${blurClass}`}
                      >
                        {loop.title}
                      </span>
                    </div>
                    {viewMode === "grid" && loop.pauseSignal?.trim() && (
                      <p
                        className={`border-l-2 border-emerald-400/35 pl-3 text-xs text-zinc-300/90 leading-relaxed line-clamp-2 ${blurClass}`}
                      >
                        {loop.pauseSignal.trim()}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2.5 shrink-0">
                    <div className="hidden sm:flex items-center">
                      <TendingDots
                        count={loop.repairedCount}
                        lastTendedAt={loop.lastRepairedAt}
                        createdAt={loop.createdAt}
                        compact
                      />
                    </div>
                    <PatternStatusGlyph
                      stage={toPatternStage(loop.stage)}
                      className="h-6 w-6"
                    />
                    <ChevronRight className="h-4 w-4 text-zinc-500 group-hover:text-zinc-200" />
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Detail Modal */}
      {mounted &&
        createPortal(
          <AnimatePresence>
            {selectedLoop && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setSelectedId(null)}
                className="fixed inset-0 z-[95] flex items-center justify-center bg-black/55 backdrop-blur-sm p-4 sm:p-6"
              >
                <motion.div
                  role="dialog"
                  aria-modal="true"
                  initial={{ opacity: 0, y: 10, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.98 }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-xl rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 shadow-2xl space-y-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <SoftSpotEmblem id={selectedLoop.emblem} className="h-9 w-9 shrink-0" />
                      <h2 className="font-serif-soft text-xl text-zinc-50 leading-snug">
                        {selectedLoop.title}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedId(null)}
                      aria-label="Close"
                      className="rounded-full p-2 text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {STAGE_META.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => void handleStage(selectedLoop.id, s.id)}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs border cursor-pointer ${
                          selectedLoop.stage === s.id
                            ? `${s.pill} font-medium`
                            : "border-transparent bg-white/[0.03] text-zinc-400"
                        }`}
                      >
                        <PatternStatusGlyph
                          stage={toPatternStage(s.id)}
                          className="h-3.5 w-3.5"
                          showTooltip={false}
                        />
                        {s.label}
                      </button>
                    ))}
                  </div>

                  {(selectedLoop.partnerAFeels || selectedLoop.partnerBFeels) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      {selectedLoop.partnerAFeels && (
                        <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-3.5 space-y-1">
                          <div className="text-[11px] text-amber-300">{labels.me} underneath</div>
                          <p className="text-zinc-200 leading-relaxed">
                            {selectedLoop.partnerAFeels}
                          </p>
                        </div>
                      )}
                      {selectedLoop.partnerBFeels && (
                        <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] p-3.5 space-y-1">
                          <div className="text-[11px] text-emerald-300">
                            {labels.partner} underneath
                          </div>
                          <p className="text-zinc-200 leading-relaxed">
                            {selectedLoop.partnerBFeels}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {selectedLoop.pauseSignal && (
                    <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.025] p-4 space-y-1">
                      <div className="text-[11px] uppercase tracking-[0.1em] text-emerald-400/90 font-medium">
                        Agreed pause signal
                      </div>
                      <p className="text-sm text-zinc-100">{selectedLoop.pauseSignal}</p>
                    </div>
                  )}

                  {selectedLoop.repairRitual && (
                    <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.025] p-4 space-y-1">
                      <div className="text-[11px] uppercase tracking-[0.1em] text-amber-300/90 font-medium">
                        Repair ritual
                      </div>
                      <p className="text-sm text-zinc-100">{selectedLoop.repairRitual}</p>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void handleAction(selectedLoop.id, "came_up")}
                        className="rounded-full border border-[var(--border-subtle)] bg-white/[0.03] hover:bg-white/[0.07] px-3.5 py-1.5 text-xs text-zinc-200 cursor-pointer"
                      >
                        Came up
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleAction(selectedLoop.id, "repaired")}
                        className="rounded-full border border-emerald-400/35 bg-emerald-500/14 hover:bg-emerald-500/22 px-3.5 py-1.5 text-xs text-emerald-200 font-medium cursor-pointer"
                      >
                        Repaired calmly
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(selectedLoop.id);
                          setTitle(selectedLoop.title);
                          setEmblem(selectedLoop.emblem);
                          setStage(selectedLoop.stage);
                          setPauseSignal(selectedLoop.pauseSignal);
                          setPartnerAFeels(selectedLoop.partnerAFeels);
                          setPartnerBFeels(selectedLoop.partnerBFeels);
                          setRepairRitual(selectedLoop.repairRitual);
                          setSelectedId(null);
                          setComposerOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-3 py-1.5 text-xs text-zinc-300 hover:text-zinc-100 cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(selectedLoop.id)}
                        className="inline-flex items-center gap-1 rounded-full border border-rose-500/25 px-3 py-1.5 text-xs text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove
                      </button>
                    </div>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      <UndoToast
        open={Boolean(pendingDelete)}
        message={pendingDelete ? `Removed "${pendingDelete.loop.title}"` : ""}
        onUndo={handleUndo}
        onDismiss={handleDismiss}
      />
    </div>
  );
}
