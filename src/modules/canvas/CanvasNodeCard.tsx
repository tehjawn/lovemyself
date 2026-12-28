"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Link2,
  PanelRightOpen,
  StickyNote,
  Waves,
  X,
} from "lucide-react";
import { PatternStatusGlyph } from "@/components/PatternStatusGlyph";
import { DimensionIcon } from "@/components/SemanticIcons";
import { SoftSpotEmblem } from "@/components/SoftSpotEmblems";
import { TendingDots } from "@/components/TendingDots";
import { WinSticker } from "@/components/WinStickers";
import { handleActionModEnter } from "@/lib/keyboardShortcuts";
import {
  CANVAS_CARD_WIDTH,
  NOTE_TINT_STYLES,
  type CanvasNode,
  type CanvasNoteTint,
} from "./types";

const TINT_KEYS: CanvasNoteTint[] = ["oat", "sage", "clay", "mist"];

export const CanvasNodeCard = React.memo(function CanvasNodeCard({
  node,
  selected,
  inspected,
  dimmed,
  isConnectSource,
  isConnectTarget,
  connectMode,
  onPointerDownNode,
  onInspectNode,
  onStartConnect,
  onCompleteConnect,
  onUpdateNote,
  onRemove,
}: {
  node: CanvasNode;
  selected: boolean;
  inspected: boolean;
  dimmed: boolean;
  isConnectSource: boolean;
  isConnectTarget: boolean;
  connectMode: boolean;
  onPointerDownNode: (e: React.PointerEvent<HTMLDivElement>, nodeId: string) => void;
  onInspectNode: (nodeId: string) => void;
  onStartConnect: (e: React.PointerEvent, nodeId: string) => void;
  onCompleteConnect: (nodeId: string) => void;
  onUpdateNote: (nodeId: string, patch: { title?: string; body?: string; tint?: CanvasNoteTint }) => void;
  onRemove: (nodeId: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(node.title);
  const [draftBody, setDraftBody] = useState(node.body || "");
  const [isClipped, setIsClipped] = useState(false);
  const titleRef = useRef<HTMLInputElement | null>(null);
  const displayTitleRef = useRef<HTMLDivElement | null>(null);
  const displayBodyRef = useRef<HTMLParagraphElement | null>(null);

  useEffect(() => {
    setDraftTitle(node.title);
    setDraftBody(node.body || "");
  }, [node.title, node.body]);

  useEffect(() => {
    if (editing) {
      titleRef.current?.focus();
      titleRef.current?.select();
    }
  }, [editing]);

  // Measure whether clamped title or body actually overflows so we only show "Read more" when helpful
  useEffect(() => {
    if (editing) {
      setIsClipped(false);
      return;
    }
    const raf = requestAnimationFrame(() => {
      const t = displayTitleRef.current;
      const b = displayBodyRef.current;
      const titleOverflows = Boolean(t && t.scrollHeight > t.clientHeight + 2);
      const bodyOverflows = Boolean(b && b.scrollHeight > b.clientHeight + 2);
      setIsClipped(titleOverflows || bodyOverflows);
    });
    return () => cancelAnimationFrame(raf);
  }, [editing, node.title, node.body]);

  const commitEdit = () => {
    setEditing(false);
    const cleanTitle = draftTitle.trim() || "Untitled thought";
    const cleanBody = draftBody.trim();
    if (cleanTitle !== node.title || cleanBody !== (node.body || "")) {
      onUpdateNote(node.id, { title: cleanTitle, body: cleanBody });
    }
  };

  const kindMeta = (() => {
    switch (node.kind) {
      case "pattern":
        return {
          badge: "Pattern",
          surface: "border-rose-400/22 bg-[var(--bg-surface)]",
          badgeTone: "text-rose-200/85",
        };
      case "epiphany":
        return {
          badge: node.themeLabel || "Epiphany",
          surface: "border-emerald-400/24 bg-[var(--bg-surface)]",
          badgeTone: "text-emerald-200/85",
        };
      case "win":
        return {
          badge: "Small Win",
          surface: "border-amber-300/24 bg-[var(--bg-surface)]",
          badgeTone: "text-amber-200/90",
        };
      case "skill":
        return {
          badge: "Core Skill",
          surface: "border-violet-400/25 bg-[var(--bg-surface)]",
          badgeTone: "text-violet-200/90",
        };
      case "pulse":
        return {
          badge: "Moment",
          surface: "border-cyan-400/24 bg-[var(--bg-surface)]",
          badgeTone: "text-cyan-200/85",
        };
      case "note": {
        const tint = NOTE_TINT_STYLES[node.tint || "oat"];
        return {
          badge: "Note",
          surface: `${tint.cardClass} backdrop-blur-sm`,
          badgeTone: "text-zinc-300",
        };
      }
    }
  })();

  return (
    <div
      data-canvas-node={node.id}
      style={{
        width: CANVAS_CARD_WIDTH,
        transform: `translate3d(${node.x}px, ${node.y}px, 0)`,
      }}
      onPointerDown={(e) => {
        if (editing) return;
        if (connectMode) {
          e.stopPropagation();
          onCompleteConnect(node.id);
          return;
        }
        onPointerDownNode(e, node.id);
      }}
      onPointerUp={(e) => {
        if (isConnectTarget) {
          e.stopPropagation();
          onCompleteConnect(node.id);
        }
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        if (node.kind === "note") {
          setEditing(true);
        } else {
          onInspectNode(node.id);
        }
      }}
      className={`group absolute top-0 left-0 rounded-2xl border p-4 shadow-[0_12px_32px_-16px_rgba(0,0,0,0.55)] transition-[opacity,border-color,box-shadow] duration-200 select-none ${
        kindMeta.surface
      } ${
        editing
          ? "cursor-text ring-2 ring-emerald-300/50 z-30"
          : connectMode || isConnectTarget
            ? "cursor-crosshair"
            : "cursor-grab active:cursor-grabbing"
      } ${
        selected || inspected
          ? "ring-2 ring-[var(--focus-ring)] border-[var(--border-strong)] z-20"
          : isConnectSource
            ? "ring-2 ring-emerald-300/60 border-emerald-300/50 z-20"
            : isConnectTarget
              ? "hover:ring-2 hover:ring-emerald-300/55 hover:border-emerald-300/45"
              : "hover:border-[var(--border-strong)] z-10"
      } ${dimmed ? "opacity-40" : "opacity-100"}`}
    >
      {/* Left & Right Connection Ports (pull to draw a thread) */}
      {!editing && (
        <>
          <button
            type="button"
            aria-label="Connect from left"
            title="Drag or click to connect a thread"
            onPointerDown={(e) => onStartConnect(e, node.id)}
            className={`absolute -left-2.5 top-1/2 -translate-y-1/2 h-5 w-5 rounded-full flex items-center justify-center transition cursor-crosshair ${
              selected || isConnectSource || connectMode
                ? "opacity-100"
                : "opacity-0 group-hover:opacity-100"
            }`}
          >
            <span className="h-2.5 w-2.5 rounded-full border border-emerald-300/80 bg-[var(--bg-obsidian)] group-hover:bg-emerald-300/85 shadow-sm transition" />
          </button>
          <button
            type="button"
            aria-label="Connect from right"
            title="Drag or click to connect a thread"
            onPointerDown={(e) => onStartConnect(e, node.id)}
            className={`absolute -right-2.5 top-1/2 -translate-y-1/2 h-5 w-5 rounded-full flex items-center justify-center transition cursor-crosshair ${
              selected || isConnectSource || connectMode
                ? "opacity-100"
                : "opacity-0 group-hover:opacity-100"
            }`}
          >
            <span className="h-2.5 w-2.5 rounded-full border border-emerald-300/80 bg-[var(--bg-obsidian)] group-hover:bg-emerald-300/85 shadow-sm transition" />
          </button>
        </>
      )}

      {/* Top Row: Kind Emblem + Subtle Label + Quick Connect/Remove */}
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2 min-w-0">
          {node.kind === "pattern" && (
            <SoftSpotEmblem id={node.emblem || "pebble"} className="h-5 w-5 shrink-0" />
          )}
          {node.kind === "epiphany" && (
            <BookOpen className="h-3.5 w-3.5 text-emerald-300/85 shrink-0" />
          )}
          {node.kind === "win" && (
            <WinSticker id={node.sticker || "daisy"} className="h-5 w-5 shrink-0" />
          )}
          {node.kind === "skill" && node.dimension && (
            <DimensionIcon dimension={node.dimension} className="h-3.5 w-3.5 text-violet-300 shrink-0" />
          )}
          {node.kind === "pulse" && (
            <Waves className="h-3.5 w-3.5 text-cyan-300/85 shrink-0" />
          )}
          {node.kind === "note" && (
            <StickyNote className="h-3.5 w-3.5 text-amber-200/85 shrink-0" />
          )}
          <span className={`text-[10px] uppercase tracking-[0.11em] truncate ${kindMeta.badgeTone}`}>
            {kindMeta.badge}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {node.kind === "pattern" && node.stage && (
            <PatternStatusGlyph stage={node.stage} className="h-4.5 w-4.5" showTooltip={false} />
          )}
          {node.kind === "skill" && typeof node.score === "number" && (
            <span className="font-mono text-[11px] text-zinc-300">{node.score}%</span>
          )}
          {!editing && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onInspectNode(node.id);
              }}
              title="Read full details (double-click or Enter)"
              aria-label="Read full details"
              className={`rounded-md p-1.5 sm:p-1 transition cursor-pointer ${
                inspected
                  ? "text-emerald-300 bg-emerald-500/12 opacity-100"
                  : selected
                    ? "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] opacity-100"
                    : "text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.06] opacity-0 group-hover:opacity-100"
              }`}
            >
              <PanelRightOpen className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
            </button>
          )}
          {!editing && (
            <button
              type="button"
              onPointerDown={(e) => onStartConnect(e, node.id)}
              title="Connect thread to another card"
              aria-label="Connect card"
              className={`rounded-md p-1.5 sm:p-1 text-zinc-500 hover:text-emerald-300 hover:bg-white/[0.06] transition cursor-crosshair ${
                selected ? "opacity-100" : "opacity-0 group-hover:opacity-100"
              }`}
            >
              <Link2 className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
            </button>
          )}
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onRemove(node.id);
            }}
            title="Remove from canvas (your original entry stays safe)"
            aria-label="Remove from canvas"
            className={`rounded-md p-1.5 sm:p-1 text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer ${
              selected ? "opacity-100" : "opacity-0 group-hover:opacity-100"
            }`}
          >
            <X className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
          </button>
        </div>
      </div>

      {/* Content (Editable inline for freeform Notes) */}
      {editing ? (
        <div
          className="space-y-2"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <input
            ref={titleRef}
            type="text"
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setEditing(false);
                return;
              }
              handleActionModEnter(e, commitEdit);
            }}
            placeholder="Thought title..."
            className="w-full bg-transparent font-serif-soft text-sm text-zinc-50 placeholder:text-zinc-500 border-b border-[var(--border-subtle)] pb-1 focus:outline-none"
          />
          <textarea
            rows={3}
            value={draftBody}
            onChange={(e) => setDraftBody(e.target.value)}
            onBlur={commitEdit}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setEditing(false);
                return;
              }
              handleActionModEnter(e, commitEdit);
            }}
            placeholder="Write softly... (Cmd/Ctrl+Enter to save)"
            className="composer-field w-full bg-transparent text-xs text-zinc-300 placeholder:text-zinc-500 resize-none leading-relaxed focus:outline-none"
          />
        </div>
      ) : (
        <div className="space-y-1.5 min-w-0">
          <div
            ref={displayTitleRef}
            className="font-serif-soft text-sm text-zinc-100 leading-snug line-clamp-3 break-words"
          >
            {node.title}
          </div>
          {node.body && (
            <p
              ref={displayBodyRef}
              className="text-[11px] text-zinc-400 leading-relaxed line-clamp-2 break-words"
            >
              {node.body}
            </p>
          )}
          {isClipped && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onInspectNode(node.id);
              }}
              className="inline-flex items-center gap-1 text-[10.5px] text-zinc-400 hover:text-emerald-200 transition pt-0.5 cursor-pointer"
            >
              <span>Read more</span>
            </button>
          )}
        </div>
      )}

      {/* Subtle Footer: Tending dots OR Note tint picker when selected */}
      {(node.kind === "pattern" || node.kind === "epiphany") && (
        <div className="mt-2.5 pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between">
          <TendingDots
            count={node.tendedCount ?? 0}
            lastTendedAt={node.lastTendedAt}
            compact
          />
          {node.dateLabel && (
            <span className="text-[10px] text-zinc-500">{node.dateLabel}</span>
          )}
        </div>
      )}

      {node.kind === "note" && selected && !editing && (
        <div
          className="mt-2.5 pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-1.5">
            {TINT_KEYS.map((tint) => (
              <button
                key={tint}
                type="button"
                aria-label={`Set tint ${NOTE_TINT_STYLES[tint].label}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onUpdateNote(node.id, { tint });
                }}
                className={`h-3.5 w-3.5 rounded-full transition cursor-pointer ${
                  NOTE_TINT_STYLES[tint].dotClass
                } ${
                  (node.tint || "oat") === tint
                    ? "ring-2 ring-zinc-100 scale-110"
                    : "opacity-55 hover:opacity-95"
                }`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setEditing(true);
            }}
            className="text-[10px] text-zinc-400 hover:text-zinc-100 cursor-pointer"
          >
            Edit
          </button>
        </div>
      )}
    </div>
  );
});
