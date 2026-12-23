"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Feather,
  Flower2,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { DimensionIcon } from "@/components/SemanticIcons";
import {
  SOFT_SPOT_EMBLEMS,
  SoftSpotEmblem,
} from "@/components/SoftSpotEmblems";
import { sfx } from "@/lib/sfx";
import {
  isWebMode,
  webAddSoftSpot,
  webAddWin,
  webDeleteSoftSpot,
  webListSoftSpots,
  webTouchSoftSpot,
  webUpdateSoftSpot,
} from "@/lib/webStore";
import { ASSESSMENT_DIMENSIONS } from "@/modules/assessment/questions";
import type { DimensionId } from "@/modules/assessment/types";
import type {
  SoftSpotEmblemId,
  SoftSpotRecord,
  SoftSpotStage,
} from "@/types/mirror";

const VEIL_STORAGE_KEY = "lovemyself_soft_veil_v1";

const STAGE_META: {
  id: SoftSpotStage;
  label: string;
  cue: string;
  pillActive: string;
}[] = [
  {
    id: "tender",
    label: "Tender",
    cue: "Still stings quickly—handle with extra care",
    pillActive: "bg-rose-500/18 text-rose-200 border-rose-400/45",
  },
  {
    id: "noticing",
    label: "Noticing",
    cue: "Catching it sooner and pausing more often",
    pillActive: "bg-amber-500/18 text-amber-200 border-amber-400/45",
  },
  {
    id: "softening",
    label: "Softening",
    cue: "Visits less often and passes much faster",
    pillActive: "bg-emerald-500/18 text-emerald-200 border-emerald-400/45",
  },
];

const BODY_CUE_OPTIONS = [
  "Tight chest",
  "Knot in stomach",
  "Hot face",
  "Tense jaw",
  "Going numb",
  "Racing thoughts",
];

const OLD_REFLEX_OPTIONS = [
  "Go quiet",
  "Over-explain",
  "Snap back",
  "Check phone",
  "People-please",
  "Pull away",
];

interface StarterPebble {
  title: string;
  emblem: SoftSpotEmblemId;
  gentleAnchor: string;
  protecting: string;
  bodyCues: string[];
  oldReflexes: string[];
  dimension: DimensionId;
}

const STARTER_PEBBLES: StarterPebble[] = [
  {
    title: "Slow replies feel like pulling away",
    emblem: "raindrop",
    gentleAnchor: "Put the phone in another room for 20 minutes and tend to my own evening.",
    protecting: "This part of me just wants to feel chosen and steady.",
    bodyCues: ["Knot in stomach", "Racing thoughts"],
    oldReflexes: ["Check phone"],
    dimension: "autonomy",
  },
  {
    title: "Being corrected or critiqued feels like an attack",
    emblem: "shell",
    gentleAnchor: "Take one slow breath and ask a curious question before explaining myself.",
    protecting: "This part of me wants to feel good enough and respected.",
    bodyCues: ["Tight chest", "Hot face"],
    oldReflexes: ["Over-explain", "Snap back"],
    dimension: "non_reactive",
  },
  {
    title: "Sudden sharp tone or raised voice makes me freeze or fire back",
    emblem: "candle",
    gentleAnchor: "Lower my voice and ask for a 15-minute pause so we can talk calmly.",
    protecting: "This part of me remembers when loud voices didn't feel safe.",
    bodyCues: ["Tight chest", "Tense jaw"],
    oldReflexes: ["Snap back", "Pull away"],
    dimension: "deescalation",
  },
  {
    title: "Saying no brings a wave of guilt",
    emblem: "leaf",
    gentleAnchor: "Pause for an hour before saying yes; real friends want me rested.",
    protecting: "This part of me learned that keeping others happy kept me close.",
    bodyCues: ["Knot in stomach"],
    oldReflexes: ["People-please"],
    dimension: "autonomy",
  },
  {
    title: "Shutting down when my feelings are hurt",
    emblem: "cloud",
    gentleAnchor: "Trade silence for one plain sentence: 'That stung a little—can we talk?'",
    protecting: "This part of me worries that speaking up will push people away.",
    bodyCues: ["Tense jaw", "Going numb"],
    oldReflexes: ["Go quiet"],
    dimension: "direct_expression",
  },
  {
    title: "Lingering distance after an argument",
    emblem: "pebble",
    gentleAnchor: "Reach out with one warm line first—closeness matters more than pride.",
    protecting: "This part of me hates feeling rejected if I reach out first.",
    bodyCues: ["Tight chest", "Knot in stomach"],
    oldReflexes: ["Go quiet", "Pull away"],
    dimension: "repair",
  },
];

function formatRelativeDate(iso: string | null): string | null {
  if (!iso) return null;
  try {
    const dt = new Date(iso);
    const now = new Date();
    const sameDay =
      dt.getFullYear() === now.getFullYear() &&
      dt.getMonth() === now.getMonth() &&
      dt.getDate() === now.getDate();
    if (sameDay) return "Today";
    return dt.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch {
    return null;
  }
}

export function SoftSpotsView() {
  const [spots, setSpots] = useState<SoftSpotRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [veilOn, setVeilOn] = useState(false);

  // Composer / Edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [emblem, setEmblem] = useState<SoftSpotEmblemId>("pebble");
  const [stage, setStage] = useState<SoftSpotStage>("tender");
  const [gentleAnchor, setGentleAnchor] = useState("");
  const [protecting, setProtecting] = useState("");
  const [bodyCues, setBodyCues] = useState<string[]>([]);
  const [oldReflexes, setOldReflexes] = useState<string[]>([]);
  const [dimension, setDimension] = useState<DimensionId | null>(null);
  const [showDeeper, setShowDeeper] = useState(false);
  const [showStarters, setShowStarters] = useState(false);
  const [saving, setSaving] = useState(false);

  // Filter & Small Wins celebration bridge state
  const [stageFilter, setStageFilter] = useState<SoftSpotStage | "all">("all");
  const [celebrateSpotId, setCelebrateSpotId] = useState<string | null>(null);
  const [savedWinSpotIds, setSavedWinSpotIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    try {
      setVeilOn(window.localStorage.getItem(VEIL_STORAGE_KEY) === "1");
    } catch {
      // ignore
    }

    if (isWebMode()) {
      setSpots(webListSoftSpots());
      setLoading(false);
      return;
    }

    fetch("/api/soft-spots", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.softSpots) setSpots(d.softSpots);
      })
      .finally(() => setLoading(false));
  }, []);

  const toggleVeil = () => {
    const next = !veilOn;
    setVeilOn(next);
    sfx.tick(next ? 460 : 580);
    try {
      window.localStorage.setItem(VEIL_STORAGE_KEY, next ? "1" : "0");
    } catch {
      // ignore
    }
  };

  const resetComposer = () => {
    setEditingId(null);
    setTitle("");
    setGentleAnchor("");
    setProtecting("");
    setBodyCues([]);
    setOldReflexes([]);
    setDimension(null);
    setStage("tender");
    setShowDeeper(false);
    const idx = SOFT_SPOT_EMBLEMS.findIndex((e) => e.id === emblem);
    setEmblem(SOFT_SPOT_EMBLEMS[(idx + 1) % SOFT_SPOT_EMBLEMS.length].id);
  };

  const applyStarter = (starter: StarterPebble) => {
    setEditingId(null);
    setTitle(starter.title);
    setEmblem(starter.emblem);
    setStage("tender");
    setGentleAnchor(starter.gentleAnchor);
    setProtecting(starter.protecting);
    setBodyCues(starter.bodyCues);
    setOldReflexes(starter.oldReflexes);
    setDimension(starter.dimension);
    setShowDeeper(true);
    sfx.tick(560);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const startEditing = (spot: SoftSpotRecord) => {
    setEditingId(spot.id);
    setTitle(spot.title);
    setEmblem(spot.emblem);
    setStage(spot.stage);
    setGentleAnchor(spot.gentleAnchor);
    setProtecting(spot.protecting);
    setBodyCues(spot.bodyCues);
    setOldReflexes(spot.oldReflexes);
    setDimension((spot.dimension as DimensionId | null) ?? null);
    setShowDeeper(
      Boolean(
        spot.protecting ||
          spot.bodyCues.length > 0 ||
          spot.oldReflexes.length > 0 ||
          spot.dimension
      )
    );
    sfx.tick(520);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const toggleChip = (
    value: string,
    setter: React.Dispatch<React.SetStateAction<string[]>>
  ) => {
    sfx.tick(520);
    setter((prev) =>
      prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]
    );
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = title.trim();
    if (!cleaned || saving) return;

    setSaving(true);
    try {
      const payload = {
        title: cleaned,
        emblem,
        stage,
        gentleAnchor: gentleAnchor.trim(),
        protecting: protecting.trim(),
        bodyCues,
        oldReflexes,
        dimension,
      };

      if (editingId) {
        if (isWebMode()) {
          setSpots(webUpdateSoftSpot(editingId, payload));
        } else {
          const res = await fetch(`/api/soft-spots/${editingId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          if (res.ok) {
            const data = await res.json();
            setSpots(data.softSpots || []);
          }
        }
      } else if (isWebMode()) {
        const { softSpots } = webAddSoftSpot(payload);
        setSpots(softSpots);
      } else {
        const res = await fetch("/api/soft-spots", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (res.ok) {
          const data = await res.json();
          setSpots(data.softSpots || []);
        }
      }

      sfx.chime();
      resetComposer();
    } finally {
      setSaving(false);
    }
  };

  const handleStageChange = async (spot: SoftSpotRecord, nextStage: SoftSpotStage) => {
    if (spot.stage === nextStage) return;
    const rank: Record<SoftSpotStage, number> = {
      tender: 0,
      noticing: 1,
      softening: 2,
    };
    if (rank[nextStage] > rank[spot.stage]) {
      sfx.chime();
      if (nextStage === "softening") {
        setCelebrateSpotId(spot.id);
      }
    } else {
      sfx.tick(460);
    }

    if (isWebMode()) {
      setSpots(webUpdateSoftSpot(spot.id, { stage: nextStage }));
      return;
    }

    const res = await fetch(`/api/soft-spots/${spot.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stage: nextStage }),
    });
    if (res.ok) {
      const data = await res.json();
      setSpots(data.softSpots || []);
    }
  };

  const handleTouch = async (spot: SoftSpotRecord, action: "visited" | "handled") => {
    if (action === "handled") {
      sfx.chime();
      setCelebrateSpotId(spot.id);
      setSavedWinSpotIds((prev) => ({ ...prev, [spot.id]: false }));
    } else {
      sfx.tick(480);
    }

    if (isWebMode()) {
      setSpots(webTouchSoftSpot(spot.id, action));
      return;
    }

    const res = await fetch(`/api/soft-spots/${spot.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    if (res.ok) {
      const data = await res.json();
      setSpots(data.softSpots || []);
    }
  };

  const handleCelebrateAsWin = async (spot: SoftSpotRecord) => {
    const winTitle = `Met "${spot.title}" with calm care`;
    const winNote = spot.gentleAnchor
      ? `Gentle anchor: ${spot.gentleAnchor}`
      : "Noticed a soft spot and chose a gentler response.";

    if (isWebMode()) {
      webAddWin({
        title: winTitle,
        note: winNote,
        sticker: "sprout",
      });
    } else {
      await fetch("/api/wins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: winTitle,
          note: winNote,
          sticker: "sprout",
        }),
      });
    }

    sfx.chime();
    setSavedWinSpotIds((prev) => ({ ...prev, [spot.id]: true }));
  };

  const handleDelete = async (id: string) => {
    sfx.tick(340);
    if (editingId === id) resetComposer();
    if (isWebMode()) {
      setSpots(webDeleteSoftSpot(id));
      return;
    }
    const res = await fetch(`/api/soft-spots/${id}`, { method: "DELETE" });
    if (res.ok) {
      setSpots((prev) => prev.filter((s) => s.id !== id));
    }
  };

  const visibleSpots =
    stageFilter === "all" ? spots : spots.filter((s) => s.stage === stageFilter);

  const totalHandled = spots.reduce((sum, s) => sum + s.handledCount, 0);
  const veilTextClass = veilOn
    ? "blur-[6px] group-hover/veil:blur-0 focus-within:blur-0 transition duration-200 select-none group-hover/veil:select-auto"
    : "";

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="max-w-5xl mx-auto space-y-9"
    >
      {/* 1. Calm Visual Header + Soft Veil Toggle */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-400/10 border border-[var(--border-subtle)] shrink-0">
            <SoftSpotEmblem id="pebble" className="h-9 w-9" />
          </div>
          <div className="space-y-0.5">
            <h1 className="text-2xl sm:text-3xl text-zinc-50 leading-tight">
              Soft Spots
            </h1>
            <p className="text-sm text-zinc-400">
              Tender places learning a calmer rhythm—nothing here is broken.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleVeil}
            className={`inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-xs transition cursor-pointer ${
              veilOn
                ? "border border-amber-400/40 bg-amber-500/12 text-amber-200"
                : "border border-[var(--border-subtle)] bg-white/[0.02] text-zinc-400 hover:text-zinc-200 hover:border-[var(--border-strong)]"
            }`}
            title="Softly blur personal titles and notes until hovered"
          >
            {veilOn ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {veilOn ? "Soft Veil on" : "Soft Veil"}
          </button>
        </div>
      </header>

      {/* 2. Gentle Quick Composer */}
      <form
        onSubmit={handleSubmit}
        className="mirror-card rounded-3xl p-5 sm:p-6 space-y-4"
      >
        {/* Emblem Picker (wrapping cleanly, zero clipping) */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 py-1.5 px-1">
            {SOFT_SPOT_EMBLEMS.map((item) => {
              const selected = emblem === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setEmblem(item.id);
                    sfx.tick(540);
                  }}
                  title={item.label}
                  aria-label={`Choose ${item.label} emblem`}
                  className={`flex h-11 w-11 items-center justify-center rounded-2xl transition cursor-pointer ${
                    selected
                      ? `${item.bgClass} ring-2 ring-amber-400/60 scale-105`
                      : "bg-white/[0.025] hover:bg-white/[0.06] opacity-75 hover:opacity-100"
                  }`}
                >
                  <SoftSpotEmblem id={item.id} className="h-8 w-8" />
                </button>
              );
            })}
          </div>

          {/* Healing Stage Selector */}
          <div className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] p-1 text-xs">
            {STAGE_META.map((s) => {
              const active = stage === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setStage(s.id);
                    sfx.tick(520);
                  }}
                  title={s.cue}
                  className={`rounded-full px-3 py-1 transition cursor-pointer border ${
                    active
                      ? `${s.pillActive} font-medium`
                      : "border-transparent text-zinc-500 hover:text-zinc-200"
                  }`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Name + Gentle Anchor Inputs */}
        <div className="space-y-3">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Name a soft spot or pattern (e.g., Slow replies stir up worry)..."
            maxLength={180}
            className="w-full rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] px-4 py-3 text-base text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[var(--border-strong)]"
          />
          <input
            type="text"
            value={gentleAnchor}
            onChange={(e) => setGentleAnchor(e.target.value)}
            placeholder="My gentle anchor for next time (optional — e.g., Wait 15 min & take 3 slow breaths)..."
            maxLength={320}
            className="w-full rounded-2xl border border-[var(--border-subtle)] bg-white/[0.015] px-4 py-2.5 text-sm text-zinc-200 placeholder:text-zinc-500 focus:outline-none focus:border-[var(--border-strong)]"
          />
        </div>

        {/* Collapsible Deeper Reflection Drawer */}
        <AnimatePresence initial={false}>
          {showDeeper && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="space-y-4 border-t border-[var(--border-subtle)] pt-4">
                <div className="space-y-2">
                  <div className="text-xs text-zinc-500">How it shows up in my body</div>
                  <div className="flex flex-wrap gap-1.5">
                    {BODY_CUE_OPTIONS.map((cue) => {
                      const active = bodyCues.includes(cue);
                      return (
                        <button
                          key={cue}
                          type="button"
                          onClick={() => toggleChip(cue, setBodyCues)}
                          className={`rounded-full px-3 py-1 text-xs transition cursor-pointer ${
                            active
                              ? "bg-amber-500/20 text-amber-200 border border-amber-400/45"
                              : "bg-white/[0.03] text-zinc-400 hover:text-zinc-200 border border-transparent"
                          }`}
                        >
                          {cue}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs text-zinc-500">My old protective reflex</div>
                  <div className="flex flex-wrap gap-1.5">
                    {OLD_REFLEX_OPTIONS.map((reflex) => {
                      const active = oldReflexes.includes(reflex);
                      return (
                        <button
                          key={reflex}
                          type="button"
                          onClick={() => toggleChip(reflex, setOldReflexes)}
                          className={`rounded-full px-3 py-1 text-xs transition cursor-pointer ${
                            active
                              ? "bg-rose-500/18 text-rose-200 border border-rose-400/45"
                              : "bg-white/[0.03] text-zinc-400 hover:text-zinc-200 border border-transparent"
                          }`}
                        >
                          {reflex}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs text-zinc-500">
                    What this part of me is trying to protect (optional)
                  </div>
                  <input
                    type="text"
                    value={protecting}
                    onChange={(e) => setProtecting(e.target.value)}
                    placeholder="e.g., This part of me just wants to feel safe, heard, and chosen..."
                    maxLength={320}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-white/[0.015] px-3.5 py-2 text-sm text-zinc-200 placeholder:text-zinc-500 focus:outline-none focus:border-[var(--border-strong)]"
                  />
                </div>

                <div className="space-y-2">
                  <div className="text-xs text-zinc-500">
                    Link to a Practice skill (optional)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ASSESSMENT_DIMENSIONS.map((dim) => {
                      const active = dimension === dim.id;
                      return (
                        <button
                          key={dim.id}
                          type="button"
                          onClick={() => {
                            setDimension(active ? null : dim.id);
                            sfx.tick(540);
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs transition cursor-pointer ${
                            active
                              ? "bg-emerald-500/20 text-emerald-200 border border-emerald-400/45"
                              : "bg-white/[0.03] text-zinc-400 hover:text-zinc-200 border border-transparent"
                          }`}
                        >
                          <DimensionIcon dimension={dim.id} className="h-3 w-3" />
                          {dim.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Composer Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => {
                setShowDeeper((v) => !v);
                sfx.tick(500);
              }}
              className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-200 transition cursor-pointer"
            >
              {showDeeper ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
              {showDeeper ? "Hide deeper details" : "Explore a little deeper"}
            </button>

            {spots.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setShowStarters((v) => !v);
                  sfx.tick(500);
                }}
                className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
              >
                <Sparkles className="h-3 w-3" />
                {showStarters ? "Hide starter ideas" : "Starter ideas"}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {editingId && (
              <button
                type="button"
                onClick={resetComposer}
                className="rounded-full border border-[var(--border-subtle)] px-4 py-2 text-xs text-zinc-400 hover:text-zinc-200 transition cursor-pointer"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={!title.trim() || saving}
              className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2 text-xs font-medium transition cursor-pointer disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
              {editingId ? "Save changes" : "Add Soft Spot"}
            </button>
          </div>
        </div>
      </form>

      {/* 3. Starter Pebbles (Shown automatically when empty, or toggled anytime) */}
      {(!loading && spots.length === 0) || showStarters ? (
        <section className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs text-zinc-400">
              {spots.length === 0
                ? "Not sure where to start? Tap a common soft spot to personalize it:"
                : "Tap any starter to pre-fill and make it your own:"}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {STARTER_PEBBLES.map((starter) => (
              <button
                key={starter.title}
                type="button"
                onClick={() => applyStarter(starter)}
                className="group mirror-card rounded-2xl p-4 text-left hover:border-[var(--border-strong)] transition cursor-pointer space-y-2"
              >
                <div className="flex items-center gap-2.5">
                  <SoftSpotEmblem id={starter.emblem} className="h-6 w-6 shrink-0" />
                  <span className="font-serif-soft text-sm text-zinc-100 group-hover:text-zinc-50 leading-snug">
                    {starter.title}
                  </span>
                </div>
                <p className="text-xs text-zinc-500 leading-relaxed line-clamp-2">
                  {starter.gentleAnchor}
                </p>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {/* 4. Filter Strip & Soft Spot Cards */}
      {spots.length > 0 && (
        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setStageFilter("all");
                  sfx.tick(500);
                }}
                className={`rounded-full px-3 py-1.5 text-xs transition cursor-pointer ${
                  stageFilter === "all"
                    ? "bg-zinc-100 text-zinc-950 font-medium"
                    : "border border-[var(--border-subtle)] text-zinc-400 hover:text-zinc-200"
                }`}
              >
                All ({spots.length})
              </button>
              {STAGE_META.map((s) => {
                const count = spots.filter((sp) => sp.stage === s.id).length;
                const active = stageFilter === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setStageFilter(s.id);
                      sfx.tick(520);
                    }}
                    className={`rounded-full px-3 py-1.5 text-xs transition cursor-pointer ${
                      active
                        ? "bg-zinc-100 text-zinc-950 font-medium"
                        : "border border-[var(--border-subtle)] text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {s.label} ({count})
                  </button>
                );
              })}
            </div>

            {totalHandled > 0 && (
              <div className="text-xs text-emerald-300/90 inline-flex items-center gap-1.5">
                <Feather className="h-3.5 w-3.5" />
                {totalHandled} moment{totalHandled === 1 ? "" : "s"} met gently
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <AnimatePresence>
              {visibleSpots.map((spot) => {
                const emblemMeta =
                  SOFT_SPOT_EMBLEMS.find((e) => e.id === spot.emblem) ??
                  SOFT_SPOT_EMBLEMS[0];
                const dimMeta = spot.dimension
                  ? ASSESSMENT_DIMENSIONS.find((d) => d.id === spot.dimension)
                  : null;
                const lastHandled = formatRelativeDate(spot.lastHandledAt);
                const lastVisited = formatRelativeDate(spot.lastVisitedAt);
                const showCelebrate = celebrateSpotId === spot.id;
                const winSaved = Boolean(savedWinSpotIds[spot.id]);

                return (
                  <motion.div
                    key={spot.id}
                    layout
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.98 }}
                    className="group/veil mirror-card rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-4">
                      {/* Card Top Row */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div
                            className={`flex h-11 w-11 items-center justify-center rounded-2xl shrink-0 ${emblemMeta.bgClass}`}
                          >
                            <SoftSpotEmblem id={spot.emblem} className="h-8 w-8" />
                          </div>
                          <div className="min-w-0 space-y-1">
                            <h2
                              className={`font-serif-soft text-lg text-zinc-50 leading-snug ${veilTextClass}`}
                            >
                              {spot.title}
                            </h2>
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500">
                              {lastHandled && (
                                <span className="text-emerald-400/90">
                                  Met gently · {lastHandled}
                                </span>
                              )}
                              {lastHandled && lastVisited && <span>·</span>}
                              {lastVisited && <span>Visited · {lastVisited}</span>}
                              {!lastHandled && !lastVisited && (
                                <span>Added {formatRelativeDate(spot.createdAt) ?? "recently"}</span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEditing(spot)}
                            className="rounded-lg p-1.5 text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.05] transition cursor-pointer"
                            title="Edit soft spot"
                            aria-label="Edit soft spot"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(spot.id)}
                            className="rounded-lg p-1.5 text-zinc-500 hover:text-rose-300 hover:bg-rose-500/10 transition cursor-pointer"
                            title="Remove soft spot"
                            aria-label="Remove soft spot"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Healing Stage Switcher */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        {STAGE_META.map((s) => {
                          const active = spot.stage === s.id;
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => handleStageChange(spot, s.id)}
                              title={s.cue}
                              className={`rounded-full px-2.5 py-1 text-[11px] border transition cursor-pointer ${
                                active
                                  ? `${s.pillActive} font-medium`
                                  : "border-transparent bg-white/[0.025] text-zinc-500 hover:text-zinc-200"
                              }`}
                            >
                              {s.label}
                            </button>
                          );
                        })}
                      </div>

                      {/* Gentle Anchor */}
                      {spot.gentleAnchor && (
                        <div
                          className={`rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] px-4 py-3 space-y-1 ${veilTextClass}`}
                        >
                          <div className="text-[10px] uppercase tracking-[0.14em] text-emerald-400/90 font-medium">
                            My gentle anchor
                          </div>
                          <p className="text-sm text-zinc-200 leading-relaxed">
                            {spot.gentleAnchor}
                          </p>
                        </div>
                      )}

                      {/* Compassionate Reframe + Body/Reflex Cues */}
                      {(spot.protecting ||
                        spot.bodyCues.length > 0 ||
                        spot.oldReflexes.length > 0) && (
                        <div className={`space-y-2.5 ${veilTextClass}`}>
                          {spot.protecting && (
                            <p className="text-xs text-zinc-400 italic leading-relaxed border-l-2 border-amber-400/35 pl-3">
                              {spot.protecting}
                            </p>
                          )}
                          {(spot.bodyCues.length > 0 || spot.oldReflexes.length > 0) && (
                            <div className="flex flex-wrap gap-1.5">
                              {spot.bodyCues.map((c) => (
                                <span
                                  key={`b-${c}`}
                                  className="rounded-full bg-amber-500/10 text-amber-300/90 px-2.5 py-0.5 text-[11px]"
                                >
                                  {c}
                                </span>
                              ))}
                              {spot.oldReflexes.map((r) => (
                                <span
                                  key={`r-${r}`}
                                  className="rounded-full bg-white/[0.04] text-zinc-400 px-2.5 py-0.5 text-[11px]"
                                >
                                  {r}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Small Wins Celebration Bridge (after tapping Handled gently or Softening) */}
                    <AnimatePresence>
                      {showCelebrate && (
                        <motion.div
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          {winSaved ? (
                            <>
                              <span className="inline-flex items-center gap-1.5 text-emerald-200">
                                <Check className="h-3.5 w-3.5" /> Saved to Small Wins
                              </span>
                              <Link
                                href="/wins"
                                className="text-emerald-300 hover:text-emerald-200 font-medium inline-flex items-center gap-1"
                              >
                                View <ArrowRight className="h-3 w-3" />
                              </Link>
                            </>
                          ) : (
                            <>
                              <span className="text-emerald-200">
                                You met this gently—save to Small Wins?
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCelebrateAsWin(spot)}
                                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/20 hover:bg-emerald-400/30 text-emerald-100 px-3 py-1 font-medium transition cursor-pointer"
                              >
                                <Flower2 className="h-3 w-3" /> Save win
                              </button>
                            </>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Productive Card Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleTouch(spot, "visited")}
                          className="rounded-full border border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.06] px-3 py-1.5 text-xs text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
                        >
                          Visited today
                          {spot.visitedCount > 0 && (
                            <span className="ml-1.5 font-mono text-[11px] text-zinc-500">
                              {spot.visitedCount}
                            </span>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleTouch(spot, "handled")}
                          className="rounded-full border border-emerald-400/30 bg-emerald-500/10 hover:bg-emerald-500/18 px-3 py-1.5 text-xs text-emerald-200 font-medium transition cursor-pointer"
                        >
                          Handled gently
                          {spot.handledCount > 0 && (
                            <span className="ml-1.5 font-mono text-[11px] text-emerald-300">
                              {spot.handledCount}
                            </span>
                          )}
                        </button>
                      </div>

                      {dimMeta && (
                        <Link
                          href={`/practice?dimension=${dimMeta.id}`}
                          onClick={() => sfx.tick(560)}
                          className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-100 transition"
                          title={`Practice ${dimMeta.shortLabel} scenarios`}
                        >
                          Practice {dimMeta.shortLabel}
                          <ArrowRight className="h-3 w-3" />
                        </Link>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        </section>
      )}
    </motion.div>
  );
}
