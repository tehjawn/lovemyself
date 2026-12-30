"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { SPRING_PILL, TRANSITION_TAB } from "@/lib/motion";
import { Check, Eye, HeartHandshake, Plus } from "lucide-react";
import {
  formatPartnerLabels,
  getPersonalNames,
  speakerDisplayName,
  subscribeActiveCouplesSpaceId,
  subscribePersonalNames,
  type PartnerSpeaker,
  type PersonalNames,
} from "@/lib/appSpace";
import { createCouplesPulse, loadCouplesData } from "@/lib/couplesStore";
import { formatLocalTime, getLocalDateKey, isTodayEntry } from "@/lib/dateUtils";
import { sfx } from "@/lib/sfx";
import { DraftRestoredPill } from "@/components/DraftRestoredPill";
import { PatternStatusGlyph } from "@/components/PatternStatusGlyph";
import { readDraft, useAutoDraft } from "@/lib/draftStore";
import { handleFormModEnter } from "@/lib/keyboardShortcuts";
import { PartnerSpeakerPill } from "@/modules/couples/components/PartnerSpeakerPill";
import { PassRevealCard } from "@/modules/couples/components/PassRevealCard";
import type { CouplesDataBundle } from "@/modules/couples/types";

const CONNECTION_LEVELS = [
  {
    value: 1,
    label: "Distant",
    size: "h-12 w-12 sm:h-14 sm:w-14",
    active: "border-cyan-400 bg-cyan-400/75 scale-105",
  },
  {
    value: 2,
    label: "A bit tense",
    size: "h-9 w-9 sm:h-11 sm:w-11",
    active: "border-amber-400 bg-amber-400/75 scale-105",
  },
  {
    value: 3,
    label: "Steady",
    size: "h-7 w-7 sm:h-8 sm:w-8",
    active: "border-zinc-300 bg-zinc-300/75 scale-105",
  },
  {
    value: 4,
    label: "Warm",
    size: "h-9 w-9 sm:h-11 sm:w-11",
    active: "border-emerald-400/90 bg-emerald-400/75 scale-105",
  },
  {
    value: 5,
    label: "Deeply close",
    size: "h-12 w-12 sm:h-14 sm:w-14",
    active: "border-emerald-400 bg-emerald-400/90 scale-105",
  },
];

const SHARED_TAGS = [
  "Quality Time",
  "Great Talk",
  "Laughing Together",
  "Busy Week",
  "Need Space",
  "Misunderstood",
  "Repaired Well",
];

export function CouplesTodayView() {
  const [bundle, setBundle] = useState<CouplesDataBundle | null>(null);
  const [names, setNames] = useState<PersonalNames>({ myName: "", partnerName: "" });
  const [tab, setTab] = useState<"pulse" | "reveal">("pulse");

  const [speaker, setSpeaker] = useState<PartnerSpeaker>("together");
  const [connectionScore, setConnectionScore] = useState<number>(4);
  const [tags, setTags] = useState<string[]>([]);
  const [gratitudeNote, setGratitudeNote] = useState("");
  const [needNote, setNeedNote] = useState("");
  const [loopIds, setLoopIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const pulseDraft = useAutoDraft(
    "couples_today_pulse",
    { speaker, connectionScore, tags, gratitudeNote, needNote, loopIds },
    {
      enabled: !saved,
      isEmpty: (d) =>
        !d.gratitudeNote.trim() &&
        !d.needNote.trim() &&
        d.tags.length === 0 &&
        d.loopIds.length === 0,
    }
  );

  useEffect(() => {
    const restored = readDraft<{
      speaker?: PartnerSpeaker;
      connectionScore?: number;
      tags?: string[];
      gratitudeNote?: string;
      needNote?: string;
      loopIds?: string[];
    }>("couples_today_pulse");
    if (
      restored?.data &&
      (restored.data.gratitudeNote?.trim() ||
        restored.data.needNote?.trim() ||
        (restored.data.tags && restored.data.tags.length > 0) ||
        (restored.data.loopIds && restored.data.loopIds.length > 0))
    ) {
      if (restored.data.speaker) setSpeaker(restored.data.speaker);
      if (typeof restored.data.connectionScore === "number") {
        setConnectionScore(restored.data.connectionScore);
      }
      if (Array.isArray(restored.data.tags)) setTags(restored.data.tags);
      if (typeof restored.data.gratitudeNote === "string") {
        setGratitudeNote(restored.data.gratitudeNote);
      }
      if (typeof restored.data.needNote === "string") setNeedNote(restored.data.needNote);
      if (Array.isArray(restored.data.loopIds)) setLoopIds(restored.data.loopIds);
      pulseDraft.markHydrated(restored.updatedAt);
    } else {
      pulseDraft.markHydrated(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setNames(getPersonalNames());
    const unsub = subscribePersonalNames(setNames);
    loadCouplesData().then(setBundle);
    const unsubSpace = subscribeActiveCouplesSpaceId(() => {
      loadCouplesData().then(setBundle);
    });
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get("tab") === "reveal") setTab("reveal");
    }
    return () => {
      unsub();
      unsubSpace();
    };
  }, []);

  const labels = formatPartnerLabels(names);

  const toggleTag = (tag: string) => {
    sfx.tick(520);
    setTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const payload = {
      speaker,
      connectionScore,
      tags,
      gratitudeNote,
      needNote,
      loopIds,
    };

    const prevBundle = bundle;
    const optimisticPulse = {
      id: `temp-us-pulse-${Date.now()}`,
      entryDate: getLocalDateKey(),
      createdAt: new Date().toISOString(),
      ...payload,
    };

    if (bundle) {
      setBundle({
        ...bundle,
        pulses: [optimisticPulse, ...bundle.pulses],
      });
    }
    pulseDraft.clearNow();
    setSaved(true);
    setTags([]);
    setGratitudeNote("");
    setNeedNote("");
    setLoopIds([]);
    sfx.chime();

    setSaving(true);
    try {
      const next = await createCouplesPulse(payload);
      setBundle(next);
    } catch {
      setBundle(prevBundle);
      setSaved(false);
    } finally {
      setSaving(false);
    }
  };

  if (saved) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-xl mx-auto py-12 text-center space-y-6"
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-emerald-400/35 bg-emerald-500/12 text-emerald-300">
          <Check className="h-5 w-5" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl text-zinc-50">Saved for {labels.pairTitle}</h1>
          <p className="text-sm text-zinc-400">
            Stored safely in your private LoveOurselves space.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            href="/us"
            className="rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2.5 text-xs font-medium transition"
          >
            Back to Our Summary
          </Link>
          <button
            type="button"
            onClick={() => setSaved(false)}
            className="rounded-full border border-[var(--border-strong)] px-5 py-2.5 text-xs text-zinc-300 hover:text-zinc-100 hover:bg-white/[0.04] transition cursor-pointer"
          >
            Log another
          </button>
        </div>
      </motion.div>
    );
  }

  const activeLevel =
    CONNECTION_LEVELS.find((l) => l.value === connectionScore) ?? CONNECTION_LEVELS[3];

  const todaySharedPulses = (bundle?.pulses || []).filter((p) =>
    isTodayEntry(p.entryDate)
  );
  const todaySharedWave = [...todaySharedPulses].reverse();

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      {/* Calm Mode Switcher: Together Pulse vs Pass & Reveal */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] p-1 text-xs">
          {[
            { id: "pulse" as const, label: "Together Pulse" },
            { id: "reveal" as const, label: "Pass & Reveal" },
          ].map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  sfx.tick(item.id === "reveal" ? 580 : 520);
                }}
                className={`relative rounded-full px-4 py-1.5 font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  active ? "text-zinc-950" : "text-zinc-400 hover:text-zinc-100"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="couples-today-tab"
                    transition={SPRING_PILL}
                    className="absolute inset-0 rounded-full bg-zinc-100"
                  />
                )}
                {item.id === "reveal" && <Eye className="relative z-10 h-3.5 w-3.5" />}
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </div>

        {todaySharedPulses.length > 0 && tab === "pulse" && (
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-200">
            <Check className="h-3 w-3 text-emerald-300" />{" "}
            {todaySharedPulses.length === 1
              ? "1 check-in today"
              : `${todaySharedPulses.length} check-ins today`}
          </span>
        )}
      </div>

      <AnimatePresence mode="wait">
        {tab === "reveal" ? (
          <motion.div
            key="reveal-view"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={TRANSITION_TAB}
          >
            <PassRevealCard
              bundle={bundle}
              names={names}
              onBundleChange={(next) => setBundle(next)}
            />
          </motion.div>
        ) : (
          <motion.div
            key="pulse-view"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={TRANSITION_TAB}
            className="space-y-9"
          >
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          {pulseDraft.restoredAt && (
            <DraftRestoredPill
              restoredAt={pulseDraft.restoredAt}
              label="Together pulse draft restored"
              onDiscard={() => {
                pulseDraft.clearNow();
                setTags([]);
                setGratitudeNote("");
                setNeedNote("");
                setLoopIds([]);
                setConnectionScore(4);
                sfx.tick(440);
              }}
              className="mb-1"
            />
          )}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-zinc-500">Together Pulse · {labels.pairTitle}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl text-zinc-50 leading-tight">
            How are we feeling today?
          </h1>
        </div>
        <PartnerSpeakerPill
          value={speaker}
          onChange={setSpeaker}
          names={names}
          layoutPrefix="today-speaker"
          prefixLabel="Sharing as"
        />
      </header>

      {todaySharedWave.length > 0 && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-white/[0.02] px-4 py-3 space-y-2">
          <div className="text-[11px] uppercase tracking-[0.14em] text-zinc-500">
            Today&apos;s shared wave
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {todaySharedWave.map((p, idx) => {
              const lvl =
                CONNECTION_LEVELS.find((l) => l.value === p.connectionScore) ??
                CONNECTION_LEVELS[2];
              const glyphStage =
                p.connectionScore >= 4
                  ? "softening"
                  : p.connectionScore === 3
                    ? "noticing"
                    : "tender";
              const t = formatLocalTime(p.createdAt);
              return (
                <React.Fragment key={p.id}>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] px-2.5 py-1 text-xs text-zinc-300">
                    <PatternStatusGlyph stage={glyphStage} className="h-3.5 w-3.5" showTooltip={false} />
                    {t && <span className="text-zinc-500">{t}</span>}
                    <span>{lvl.label}</span>
                  </span>
                  {idx < todaySharedWave.length - 1 && (
                    <span className="text-[11px] text-zinc-600" aria-hidden>
                      →
                    </span>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>
      )}

      <form onSubmit={handleSave} onKeyDown={handleFormModEnter} className="mirror-card rounded-3xl p-6 sm:p-8 space-y-7">
        {/* 5-Circle Connection Scale */}
        <div className="space-y-4 text-center">
          <div className="text-xs text-zinc-400">Sense of connection right now</div>
          <div className="flex items-center justify-center gap-3 sm:gap-5">
            <span className="text-xs text-zinc-500 hidden sm:inline">Distant</span>
            {CONNECTION_LEVELS.map((lvl) => {
              const selected = connectionScore === lvl.value;
              return (
                <button
                  key={lvl.value}
                  type="button"
                  onClick={() => {
                    setConnectionScore(lvl.value);
                    sfx.tick(460 + lvl.value * 35);
                  }}
                  aria-label={lvl.label}
                  className={`rounded-full border-2 transition-all duration-200 cursor-pointer ${lvl.size} ${
                    selected
                      ? lvl.active
                      : "border-[var(--border-strong)] bg-white/[0.03] hover:bg-white/[0.07]"
                  }`}
                />
              );
            })}
            <span className="text-xs text-zinc-500 hidden sm:inline">Deeply close</span>
          </div>
          <div className="font-serif-soft text-base text-zinc-100">{activeLevel.label}</div>
        </div>

        {/* Shared Moments / Context Tags */}
        <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-6">
          <div className="text-xs text-zinc-500">What colored today? (optional)</div>
          <div className="flex flex-wrap gap-2">
            {SHARED_TAGS.map((tag) => {
              const selected = tags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleTag(tag)}
                  className={`rounded-full px-3.5 py-1.5 text-xs transition cursor-pointer ${
                    selected
                      ? "bg-zinc-100 text-zinc-950 font-medium"
                      : "bg-white/[0.03] text-zinc-400 hover:text-zinc-100"
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        </div>

        {/* Gentle Gratitude + Need Lines */}
        <div className="space-y-3">
          <input
            type="text"
            value={gratitudeNote}
            onChange={(e) => setGratitudeNote(e.target.value)}
            placeholder="One small thing I appreciated today (optional)..."
            maxLength={320}
            className="mirror-input w-full rounded-2xl px-4 py-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
          />
          <input
            type="text"
            value={needNote}
            onChange={(e) => setNeedNote(e.target.value)}
            placeholder="One small thing that would feel good tonight (optional)..."
            maxLength={320}
            className="mirror-input w-full rounded-2xl px-4 py-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
          />
        </div>

        {/* Optional Loop Tagging */}
        {bundle && bundle.loops.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs text-zinc-500">Did one of our loops come up today?</div>
            <div className="flex flex-wrap gap-1.5">
              {bundle.loops.slice(0, 6).map((loop) => {
                const active = loopIds.includes(loop.id);
                return (
                  <button
                    key={loop.id}
                    type="button"
                    onClick={() => {
                      sfx.tick(520);
                      setLoopIds((prev) =>
                        prev.includes(loop.id)
                          ? prev.filter((id) => id !== loop.id)
                          : [...prev, loop.id]
                      );
                    }}
                    className={`rounded-full px-3 py-1.5 text-xs border transition cursor-pointer ${
                      active
                        ? "border-amber-400/50 bg-amber-500/18 text-amber-100 font-medium"
                        : "border-transparent bg-white/[0.03] text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {loop.title}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className={
              todaySharedPulses.length > 0
                ? "inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.04] text-zinc-200 hover:bg-white/[0.08] hover:text-zinc-50 px-5 py-2.5 text-xs font-medium transition cursor-pointer disabled:opacity-50"
                : "inline-flex items-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-6 py-2.5 text-xs font-medium transition cursor-pointer disabled:opacity-50"
            }
          >
            <Plus className="h-3.5 w-3.5" />
            {saving
              ? "Saving..."
              : todaySharedPulses.length > 0
                ? "Add another pulse"
                : "Save Together Pulse"}
          </button>
        </div>
      </form>

      {/* Recent Shared Pulses */}
      {bundle && bundle.pulses.length > 0 && (
        <section className="space-y-3">
          <div className="text-xs text-zinc-500">Recent pulses</div>
          <div className="space-y-2.5">
            {bundle.pulses.slice(0, 5).map((p) => (
              <div
                key={p.id}
                className="mirror-card rounded-2xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-zinc-300">
                    <span className="inline-flex items-center gap-1 text-emerald-300 font-medium">
                      <HeartHandshake className="h-3.5 w-3.5" />
                      {p.connectionScore >= 5
                        ? "Close"
                        : p.connectionScore === 4
                          ? "Warm"
                          : p.connectionScore === 3
                            ? "Steady"
                            : p.connectionScore === 2
                              ? "Tender"
                              : "Distant"}
                    </span>
                    <span className="text-zinc-500">·</span>
                    <span className="text-zinc-200">{speakerDisplayName(p.speaker, names)}</span>
                    <span className="text-zinc-500">
                      ·{" "}
                      {(() => {
                        const parts = p.entryDate.split("-").map(Number);
                        if (parts.length === 3 && parts.every(Number.isFinite)) {
                          return new Date(parts[0], parts[1] - 1, parts[2]).toLocaleDateString(
                            undefined,
                            { month: "short", day: "numeric" }
                          );
                        }
                        return p.entryDate;
                      })()}
                    </span>
                  </div>
                  {(p.gratitudeNote || p.needNote) && (
                    <p className="text-zinc-400 leading-relaxed">
                      {p.gratitudeNote}
                      {p.gratitudeNote && p.needNote ? " · " : ""}
                      {p.needNote}
                    </p>
                  )}
                </div>
                {p.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1 shrink-0">
                    {p.tags.slice(0, 3).map((t) => (
                      <span
                        key={t}
                        className="rounded-full bg-white/[0.04] px-2.5 py-0.5 text-[11px] text-zinc-400"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
