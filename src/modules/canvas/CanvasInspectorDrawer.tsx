"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Crosshair,
  Link2,
  StickyNote,
  Trash2,
  Waves,
  X,
} from "lucide-react";
import { PatternStatusGlyph } from "@/components/PatternStatusGlyph";
import { DimensionIcon } from "@/components/SemanticIcons";
import { SoftSpotEmblem } from "@/components/SoftSpotEmblems";
import { TendingDots } from "@/components/TendingDots";
import { WinSticker } from "@/components/WinStickers";
import { handleActionModEnter } from "@/lib/keyboardShortcuts";
import { EASE_PEACE } from "@/lib/motion";
import { DIMENSION_TOOLTIPS } from "@/modules/assessment/frameworks";
import { ASSESSMENT_DIMENSIONS } from "@/modules/assessment/questions";
import { CONTEXT_TAG_OPTIONS } from "@/types/mirror";
import {
  EDGE_RELATION_META,
  NOTE_TINT_STYLES,
  type CanvasEdge,
  type CanvasNode,
  type CanvasNoteTint,
  type JourneyCanvasSources,
} from "./types";

const TINT_KEYS: CanvasNoteTint[] = ["oat", "sage", "clay", "mist"];

const STAGE_LABEL: Record<string, string> = {
  tender: "Tender right now",
  noticing: "Active noticing",
  softening: "Growing steadier",
};

interface ConnectedNeighbor {
  edge: CanvasEdge;
  node: CanvasNode;
  direction: "out" | "in";
}

export function CanvasInspectorDrawer({
  node,
  sources,
  connected,
  onClose,
  onFocusNode,
  onStartConnectFromInspector,
  onSelectEdge,
  onUpdateNote,
  onRemove,
}: {
  node: CanvasNode;
  sources: JourneyCanvasSources | null;
  connected: ConnectedNeighbor[];
  onClose: () => void;
  onFocusNode: (nodeId: string) => void;
  onStartConnectFromInspector: (nodeId: string) => void;
  onSelectEdge: (edgeId: string) => void;
  onUpdateNote: (
    nodeId: string,
    patch: { title?: string; body?: string; tint?: CanvasNoteTint }
  ) => void;
  onRemove: (nodeId: string) => void;
}) {
  const [noteTitle, setNoteTitle] = useState(node.title);
  const [noteBody, setNoteBody] = useState(node.body || "");

  useEffect(() => {
    setNoteTitle(node.title);
    setNoteBody(node.body || "");
  }, [node.id, node.title, node.body]);

  const commitNote = () => {
    if (node.kind !== "note") return;
    const cleanTitle = noteTitle.trim() || "Untitled thought";
    const cleanBody = noteBody.trim();
    if (cleanTitle !== node.title || cleanBody !== (node.body || "")) {
      onUpdateNote(node.id, { title: cleanTitle, body: cleanBody });
    }
  };

  // Resolve full live Journey record so nothing is ever cut off
  const patternRecord =
    node.kind === "pattern" && node.refId
      ? sources?.patterns.find((p) => p.id === node.refId) ?? null
      : null;
  const epiphanyRecord =
    node.kind === "epiphany" && node.refId
      ? sources?.epiphanies.find((e) => e.id === node.refId) ?? null
      : null;
  const winRecord =
    node.kind === "win" && node.refId
      ? sources?.wins.find((w) => w.id === node.refId) ?? null
      : null;
  const pulseRecord =
    node.kind === "pulse" && node.refId
      ? sources?.pulses.find((p) => p.id === node.refId) ?? null
      : null;
  const skillMeta =
    node.kind === "skill" && node.dimension
      ? ASSESSMENT_DIMENSIONS.find((d) => d.id === node.dimension) ?? null
      : null;

  const headerMeta = (() => {
    switch (node.kind) {
      case "pattern":
        return {
          label: "Pattern",
          tone: "text-rose-200/90",
          href: "/patterns",
          linkLabel: "Open in Patterns",
        };
      case "epiphany":
        return {
          label: node.themeLabel || "Epiphany",
          tone: "text-emerald-200/90",
          href: "/epiphanies",
          linkLabel: "Open in Epiphanies",
        };
      case "win":
        return {
          label: "Small Win",
          tone: "text-amber-200/90",
          href: "/wins",
          linkLabel: "Open in Small Wins",
        };
      case "skill":
        return {
          label: "Core Skill",
          tone: "text-violet-200/90",
          href: "/assessment",
          linkLabel: "Open Deep Reflection",
        };
      case "pulse":
        return {
          label: "Moment",
          tone: "text-cyan-200/90",
          href: "/check-in",
          linkLabel: "Open Quick Check-in",
        };
      case "note":
        return {
          label: "Canvas Note",
          tone: "text-zinc-300",
          href: null,
          linkLabel: null,
        };
    }
  })();

  return (
    <motion.aside
      data-canvas-ui
      aria-label="Card details"
      initial={{ x: 24, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 24, opacity: 0 }}
      transition={{ duration: 0.32, ease: EASE_PEACE }}
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      className="absolute inset-x-2 bottom-2 top-auto max-h-[68%] sm:inset-x-auto sm:top-14 sm:right-3.5 sm:bottom-20 sm:max-h-none z-40 sm:w-[360px] rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/96 shadow-2xl backdrop-blur-xl flex flex-col overflow-hidden"
    >
      {/* Mobile sheet grab handle */}
      <div className="sm:hidden flex justify-center pt-2 pb-0.5 shrink-0" aria-hidden>
        <span className="h-1 w-8 rounded-full bg-white/15" />
      </div>
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[var(--border-subtle)] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {node.kind === "pattern" && (
            <SoftSpotEmblem id={node.emblem || "pebble"} className="h-5 w-5 shrink-0" />
          )}
          {node.kind === "epiphany" && (
            <BookOpen className="h-4 w-4 text-emerald-300/90 shrink-0" />
          )}
          {node.kind === "win" && (
            <WinSticker id={node.sticker || "daisy"} className="h-5 w-5 shrink-0" />
          )}
          {node.kind === "skill" && node.dimension && (
            <DimensionIcon dimension={node.dimension} className="h-4 w-4 text-violet-300 shrink-0" />
          )}
          {node.kind === "pulse" && (
            <Waves className="h-4 w-4 text-cyan-300/90 shrink-0" />
          )}
          {node.kind === "note" && (
            <StickyNote className="h-4 w-4 text-amber-200/90 shrink-0" />
          )}
          <span className={`text-[11px] uppercase tracking-[0.12em] truncate ${headerMeta.tone}`}>
            {headerMeta.label}
          </span>
          {node.dateLabel && (
            <span className="text-[11px] text-zinc-500 shrink-0">
              · {node.dateLabel}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close card details"
          title="Close (Esc)"
          className="rounded-lg p-1 text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Scrollable Full-Detail Body */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5 select-text">
        {/* === FREEFORM NOTE (Direct Comfortable Editing) === */}
        {node.kind === "note" ? (
          <div className="space-y-3">
            <input
              type="text"
              value={noteTitle}
              onChange={(e) => setNoteTitle(e.target.value)}
              onBlur={commitNote}
              onKeyDown={(e) => handleActionModEnter(e, commitNote)}
              placeholder="Thought title..."
              className="w-full bg-transparent font-serif-soft text-lg text-zinc-50 placeholder:text-zinc-500 border-b border-[var(--border-subtle)] pb-2 focus:outline-none"
            />
            <textarea
              rows={6}
              value={noteBody}
              onChange={(e) => setNoteBody(e.target.value)}
              onBlur={commitNote}
              onKeyDown={(e) => handleActionModEnter(e, commitNote)}
              placeholder="Write freely without limits..."
              className="composer-field w-full rounded-xl border border-[var(--border-subtle)] bg-white/[0.02] p-3 text-sm text-zinc-200 placeholder:text-zinc-500 leading-relaxed resize-y focus:outline-none"
            />
            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-zinc-500">Card tint</span>
              <div className="flex items-center gap-2">
                {TINT_KEYS.map((tint) => (
                  <button
                    key={tint}
                    type="button"
                    aria-label={`Set tint ${NOTE_TINT_STYLES[tint].label}`}
                    onClick={() => onUpdateNote(node.id, { tint })}
                    className={`h-4 w-4 rounded-full transition cursor-pointer ${
                      NOTE_TINT_STYLES[tint].dotClass
                    } ${
                      (node.tint || "oat") === tint
                        ? "ring-2 ring-zinc-100"
                        : "opacity-55 hover:opacity-100"
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Full Un-Truncated Primary Text */}
            <div className="space-y-2">
              <h3 className="font-serif-soft text-lg text-zinc-50 leading-relaxed break-words">
                {patternRecord?.title ||
                  epiphanyRecord?.insight ||
                  winRecord?.title ||
                  node.title}
              </h3>

              {/* Pattern live stage + tending */}
              {node.kind === "pattern" && (patternRecord?.stage || node.stage) && (
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="inline-flex items-center gap-2 text-xs text-zinc-400">
                    <PatternStatusGlyph
                      stage={patternRecord?.stage || node.stage!}
                      className="h-4.5 w-4.5"
                      showTooltip={false}
                    />
                    <span>
                      {STAGE_LABEL[patternRecord?.stage || node.stage!] || "Noticing"}
                    </span>
                  </span>
                  <TendingDots
                    count={patternRecord?.handledCount ?? node.tendedCount ?? 0}
                    lastTendedAt={patternRecord?.lastHandledAt ?? node.lastTendedAt}
                    compact
                  />
                </div>
              )}

              {/* Epiphany author & tending */}
              {node.kind === "epiphany" && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  {epiphanyRecord?.sourceAuthor ? (
                    <span className="text-xs text-zinc-400 italic">
                      {epiphanyRecord.sourceAuthor}
                    </span>
                  ) : (
                    <span className="text-[11px] text-zinc-500">Your realization</span>
                  )}
                  <TendingDots
                    count={epiphanyRecord?.tendedCount ?? node.tendedCount ?? 0}
                    lastTendedAt={epiphanyRecord?.lastTendedAt ?? node.lastTendedAt}
                    compact
                  />
                </div>
              )}
            </div>

            {/* === PATTERN DETAILS === */}
            {node.kind === "pattern" && (
              <div className="space-y-3">
                {(patternRecord?.gentleAnchor || node.body) && (
                  <div className="rounded-xl border border-emerald-400/20 bg-emerald-500/[0.06] p-3 space-y-1">
                    <div className="text-[10px] uppercase tracking-[0.12em] text-emerald-300/85">
                      Gentle anchor
                    </div>
                    <p className="text-xs text-zinc-200 leading-relaxed">
                      {patternRecord?.gentleAnchor || node.body}
                    </p>
                  </div>
                )}

                {patternRecord?.protecting && (
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-white/[0.02] p-3 space-y-1">
                    <div className="text-[10px] uppercase tracking-[0.12em] text-zinc-500">
                      What it&apos;s trying to protect
                    </div>
                    <p className="text-xs text-zinc-300 leading-relaxed">
                      {patternRecord.protecting}
                    </p>
                  </div>
                )}

                {patternRecord && patternRecord.bodyCues.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] uppercase tracking-[0.12em] text-zinc-500">
                      Early body cues
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {patternRecord.bodyCues.map((cue) => (
                        <span
                          key={cue}
                          className="rounded-full border border-[var(--border-subtle)] bg-white/[0.025] px-2.5 py-0.5 text-[11px] text-zinc-300"
                        >
                          {cue}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {patternRecord && patternRecord.oldReflexes.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] uppercase tracking-[0.12em] text-zinc-500">
                      Old reflexes to notice
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {patternRecord.oldReflexes.map((ref) => (
                        <span
                          key={ref}
                          className="rounded-full border border-rose-400/18 bg-rose-500/[0.05] px-2.5 py-0.5 text-[11px] text-rose-200/85"
                        >
                          {ref}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* === EPIPHANY DETAILS === */}
            {node.kind === "epiphany" &&
              (epiphanyRecord?.context || (node.body && !epiphanyRecord?.sourceAuthor)) && (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-white/[0.02] p-3 space-y-1">
                  <div className="text-[10px] uppercase tracking-[0.12em] text-zinc-500">
                    Context &amp; reflection
                  </div>
                  <p className="text-xs text-zinc-300 leading-relaxed whitespace-pre-wrap">
                    {epiphanyRecord?.context || node.body}
                  </p>
                </div>
              )}

            {/* === SMALL WIN DETAILS === */}
            {node.kind === "win" && (winRecord?.note || node.body) && (
              <div className="rounded-xl border border-amber-300/18 bg-amber-500/[0.05] p-3 space-y-1">
                <div className="text-[10px] uppercase tracking-[0.12em] text-amber-200/85">
                  Reflection note
                </div>
                <p className="text-xs text-zinc-200 leading-relaxed whitespace-pre-wrap">
                  {winRecord?.note || node.body}
                </p>
              </div>
            )}

            {/* === CORE SKILL DETAILS === */}
            {node.kind === "skill" && (
              <div className="space-y-3">
                {typeof node.score === "number" && (
                  <div className="rounded-xl border border-violet-400/20 bg-violet-500/[0.06] p-3 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-zinc-300">
                        {skillMeta?.label || node.body || node.title}
                      </span>
                      <span className="font-mono text-zinc-100">{node.score}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                      <div
                        style={{ width: `${Math.max(4, node.score)}%` }}
                        className="h-full rounded-full bg-violet-300/80"
                      />
                    </div>
                  </div>
                )}

                {node.dimension && DIMENSION_TOOLTIPS[node.dimension] && (
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    {DIMENSION_TOOLTIPS[node.dimension]}
                  </p>
                )}
              </div>
            )}

            {/* === MOMENT / PULSE DETAILS === */}
            {node.kind === "pulse" && (
              <div className="space-y-3">
                {pulseRecord?.feelingWords && pulseRecord.feelingWords.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {pulseRecord.feelingWords.map((word) => (
                      <span
                        key={word}
                        className="rounded-full border border-cyan-400/25 bg-cyan-500/[0.08] px-2.5 py-0.5 text-[11px] text-cyan-200"
                      >
                        {word}
                      </span>
                    ))}
                  </div>
                )}

                {pulseRecord && (
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-xl border border-[var(--border-subtle)] bg-white/[0.02] px-3 py-2">
                      <div className="text-[10px] text-zinc-500">Steadiness</div>
                      <div className="font-serif-soft text-base text-zinc-100 mt-0.5">
                        {Math.max(1, 11 - pulseRecord.anxietyScore)}/10
                      </div>
                    </div>
                    <div className="rounded-xl border border-[var(--border-subtle)] bg-white/[0.02] px-3 py-2">
                      <div className="text-[10px] text-zinc-500">Mood</div>
                      <div className="font-serif-soft text-base text-zinc-100 mt-0.5">
                        {pulseRecord.moodScore}/10
                      </div>
                    </div>
                  </div>
                )}

                {pulseRecord?.restraintWin && (
                  <div className="rounded-xl border border-emerald-400/18 bg-emerald-500/[0.05] p-3 space-y-1">
                    <div className="text-[10px] uppercase tracking-[0.12em] text-emerald-300/85">
                      Steady moment
                    </div>
                    <p className="text-xs text-zinc-200 leading-relaxed whitespace-pre-wrap">
                      {pulseRecord.restraintWin}
                    </p>
                  </div>
                )}

                {pulseRecord?.journalText && (
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-white/[0.02] p-3 space-y-1">
                    <div className="text-[10px] uppercase tracking-[0.12em] text-zinc-500">
                      Reflection
                    </div>
                    <p className="text-xs text-zinc-300 leading-relaxed whitespace-pre-wrap">
                      {pulseRecord.journalText}
                    </p>
                  </div>
                )}

                {pulseRecord?.triggerText && (
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-white/[0.02] p-3 space-y-1">
                    <div className="text-[10px] uppercase tracking-[0.12em] text-zinc-500">
                      What came up
                    </div>
                    <p className="text-xs text-zinc-300 leading-relaxed whitespace-pre-wrap">
                      {pulseRecord.triggerText}
                    </p>
                  </div>
                )}

                {!pulseRecord && node.body && (
                  <p className="text-xs text-zinc-300 leading-relaxed whitespace-pre-wrap">
                    {node.body}
                  </p>
                )}

                {pulseRecord && pulseRecord.contextTags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {pulseRecord.contextTags.map((tagId) => {
                      const label =
                        CONTEXT_TAG_OPTIONS.find((t) => t.id === tagId)?.label || tagId;
                      return (
                        <span
                          key={tagId}
                          className="rounded-full border border-[var(--border-subtle)] bg-white/[0.02] px-2.5 py-0.5 text-[11px] text-zinc-400"
                        >
                          {label}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* === WALKABLE CONNECTIONS ON THIS CANVAS === */}
        <div className="border-t border-[var(--border-subtle)] pt-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] uppercase tracking-[0.12em] text-zinc-500">
              Connected threads ({connected.length})
            </span>
            <button
              type="button"
              onClick={() => onStartConnectFromInspector(node.id)}
              className="inline-flex items-center gap-1 text-[11px] text-emerald-300/90 hover:text-emerald-200 transition cursor-pointer"
            >
              <Link2 className="h-3 w-3" />
              Connect
            </button>
          </div>

          {connected.length === 0 ? (
            <p className="text-[11px] text-zinc-500 leading-relaxed">
              No threads connected yet. Drag from a card&apos;s edge dot or tap Connect to link how this relates to your inner or outer world.
            </p>
          ) : (
            <div className="space-y-1.5">
              {connected.map(({ edge, node: other, direction }) => {
                const rel = EDGE_RELATION_META[edge.relation];
                return (
                  <div
                    key={edge.id}
                    className="group flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.05] hover:border-[var(--border-strong)] px-3 py-2 transition"
                  >
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSelectEdge(edge.id)}
                          title="Edit connection label"
                          className={`rounded-full border px-2 py-0.5 text-[10px] cursor-pointer ${rel.pillClass}`}
                        >
                          {direction === "out" ? `${rel.label} ->` : `<- ${rel.label}`}
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => onFocusNode(other.id)}
                        className="block w-full text-left text-xs text-zinc-200 hover:text-zinc-50 truncate cursor-pointer"
                      >
                        {other.title}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => onFocusNode(other.id)}
                      aria-label={`Jump to ${other.title}`}
                      className="text-zinc-500 group-hover:text-zinc-200 transition cursor-pointer shrink-0"
                    >
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Calm Footer Quick Actions */}
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-obsidian)]/40 shrink-0">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onFocusNode(node.id)}
            title="Center view on this card"
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] text-zinc-300 hover:text-zinc-50 hover:bg-white/[0.06] transition cursor-pointer"
          >
            <Crosshair className="h-3 w-3" />
            Center
          </button>

          <button
            type="button"
            onClick={() => onRemove(node.id)}
            title="Remove from canvas (your original entry stays safe)"
            className="inline-flex items-center justify-center rounded-full border border-transparent p-1.5 text-zinc-500 hover:text-rose-300 hover:bg-rose-500/10 transition cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>

        {headerMeta.href && headerMeta.linkLabel && (
          <Link
            href={headerMeta.href}
            className="inline-flex items-center gap-1 rounded-full bg-white/[0.07] hover:bg-white/[0.12] px-3 py-1 text-[11px] font-medium text-zinc-200 hover:text-zinc-50 transition"
          >
            {headerMeta.linkLabel}
            <ArrowUpRight className="h-3 w-3" />
          </Link>
        )}
      </div>
    </motion.aside>
  );
}
