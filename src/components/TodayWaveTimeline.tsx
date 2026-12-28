"use client";

import React, { useId, useMemo, useState } from "react";
import type { CheckInRecord } from "@/types/mirror";
import { formatLocalTime } from "@/lib/dateUtils";

interface WavePointStyle {
  label: string;
  /** Vertical position inside the 40px SVG wave band (higher calm = smaller y) */
  y: number;
  dotClass: string;
  haloClass: string;
  textClass: string;
}

function getWavePointStyle(anxietyScore: number): WavePointStyle {
  if (anxietyScore <= 2) {
    return {
      label: "Calm",
      y: 10,
      dotClass: "bg-emerald-300",
      haloClass: "ring-emerald-400/25 bg-emerald-400/15",
      textClass: "text-emerald-200/90",
    };
  }
  if (anxietyScore <= 4) {
    return {
      label: "Steady",
      y: 16,
      dotClass: "bg-zinc-200",
      haloClass: "ring-zinc-300/25 bg-zinc-200/12",
      textClass: "text-zinc-200",
    };
  }
  if (anxietyScore <= 6) {
    return {
      label: "Stirred",
      y: 23,
      dotClass: "bg-amber-300",
      haloClass: "ring-amber-400/25 bg-amber-400/15",
      textClass: "text-amber-200/90",
    };
  }
  if (anxietyScore <= 8) {
    return {
      label: "Heavy",
      y: 29,
      dotClass: "bg-orange-300",
      haloClass: "ring-orange-400/25 bg-orange-400/15",
      textClass: "text-orange-200/90",
    };
  }
  return {
    label: "Overwhelmed",
    y: 33,
    dotClass: "bg-rose-300",
    haloClass: "ring-rose-400/25 bg-rose-400/15",
    textClass: "text-rose-200/90",
  };
}

/** Build a silky smooth cubic-bezier SVG path passing through all (x, y) wave stops */
function buildWavePaths(points: Array<{ x: number; y: number }>): {
  strokePath: string;
  fillPath: string;
} {
  if (points.length < 2) return { strokePath: "", fillPath: "" };

  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const curr = points[i];
    const next = points[i + 1];
    const midX = (curr.x + next.x) / 2;
    d += ` C ${midX.toFixed(1)} ${curr.y.toFixed(1)}, ${midX.toFixed(1)} ${next.y.toFixed(1)}, ${next.x.toFixed(1)} ${next.y.toFixed(1)}`;
  }

  const first = points[0];
  const last = points[points.length - 1];
  const fillPath = `${d} L ${last.x.toFixed(1)} 40 L ${first.x.toFixed(1)} 40 Z`;

  return { strokePath: d, fillPath };
}

export interface TodayWaveTimelineProps {
  entries: CheckInRecord[];
  showCount?: boolean;
  compact?: boolean;
  /** Optional interactive detail snippet on tap/click */
  interactive?: boolean;
}

export function TodayWaveTimeline({
  entries,
  showCount = true,
  compact = false,
  interactive = true,
}: TodayWaveTimelineProps) {
  const gradId = useId();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const stops = useMemo(() => {
    const n = entries.length;
    return entries.map((entry, idx) => {
      const style = getWavePointStyle(entry.anxietyScore);
      const x = n > 0 ? ((idx + 0.5) / n) * 1000 : 500;
      const time = formatLocalTime(entry.createdAt);
      const isLatest = idx === n - 1;
      return {
        entry,
        style,
        x,
        time,
        isLatest,
      };
    });
  }, [entries]);

  const { strokePath, fillPath } = useMemo(
    () => buildWavePaths(stops.map((s) => ({ x: s.x, y: s.style.y }))),
    [stops]
  );

  if (entries.length === 0) return null;

  const selectedStop = selectedId
    ? stops.find((s) => s.entry.id === selectedId) ?? null
    : null;

  const countText =
    entries.length === 1 ? "1 check-in" : `${entries.length} check-ins`;

  const minTrackWidth = entries.length > 4 ? `${entries.length * 88}px` : undefined;

  return (
    <div className={compact ? "space-y-2.5" : "space-y-3"}>
      {/* Quiet Header */}
      <div className="flex items-center justify-center gap-1.5 text-[11px] uppercase tracking-[0.14em] text-zinc-500">
        <span>Today&apos;s wave</span>
        {showCount && (
          <>
            <span aria-hidden>·</span>
            <span>{countText}</span>
          </>
        )}
      </div>

      {/* Horizontal Scroll Wrapper (only scrolls gracefully if 5+ check-ins on narrow screens) */}
      <div className="overflow-x-auto pb-1 -mx-1 px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div
          style={minTrackWidth ? { minWidth: minTrackWidth } : undefined}
          className="relative mx-auto w-full"
        >
          {/* SVG Smooth Wave Layer (exact 1:1 y-pixel alignment with the 40px node track) */}
          <div className="relative h-10 w-full">
            {stops.length >= 2 ? (
              <svg
                viewBox="0 0 1000 40"
                preserveAspectRatio="none"
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-10 w-full overflow-visible"
              >
                <defs>
                  <linearGradient
                    id={gradId}
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="0%" stopColor="currentColor" stopOpacity="0.14" />
                    <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path
                  d={fillPath}
                  fill={`url(#${gradId})`}
                  className="text-emerald-400"
                />
                <path
                  d={strokePath}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                  className="text-zinc-400/45"
                />
              </svg>
            ) : (
              /* Single check-in: gentle fading horizon line through the node */
              <div
                aria-hidden="true"
                style={{ top: `${stops[0].style.y}px` }}
                className="pointer-events-none absolute inset-x-10 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent"
              />
            )}

            {/* Perfectly circular HTML nodes aligned directly on the wave points */}
            <div
              style={{
                gridTemplateColumns: `repeat(${stops.length}, minmax(0, 1fr))`,
              }}
              className="relative grid h-10 w-full"
            >
              {stops.map(({ entry, style, isLatest }) => {
                const isSelected = selectedId === entry.id;
                return (
                  <div key={entry.id} className="relative h-full">
                    <button
                      type="button"
                      disabled={!interactive}
                      onClick={() =>
                        interactive &&
                        setSelectedId((prev) => (prev === entry.id ? null : entry.id))
                      }
                      aria-label={`${formatLocalTime(entry.createdAt) || "Check-in"}: ${style.label}`}
                      style={{ top: `${style.y}px` }}
                      className={`group absolute left-1/2 -translate-x-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full focus:outline-none ${
                        interactive ? "cursor-pointer" : "cursor-default"
                      }`}
                    >
                      <span
                        className={`flex items-center justify-center rounded-full transition-all duration-300 ${
                          isLatest || isSelected
                            ? `h-5 w-5 ring-1 ${style.haloClass}`
                            : "h-4 w-4 group-hover:bg-white/[0.06]"
                        }`}
                      >
                        <span
                          className={`block rounded-full transition-transform duration-200 ${
                            isLatest || isSelected
                              ? `h-2.5 w-2.5 ${style.dotClass}`
                              : `h-2 w-2 ${style.dotClass} opacity-75 group-hover:opacity-100`
                          }`}
                        />
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Crisp Aligned Labels & Timestamps */}
          <div
            style={{
              gridTemplateColumns: `repeat(${stops.length}, minmax(0, 1fr))`,
            }}
            className="grid w-full pt-1.5"
          >
            {stops.map(({ entry, style, time, isLatest }) => {
              const isSelected = selectedId === entry.id;
              return (
                <button
                  key={entry.id}
                  type="button"
                  disabled={!interactive}
                  onClick={() =>
                    interactive &&
                    setSelectedId((prev) => (prev === entry.id ? null : entry.id))
                  }
                  className={`flex flex-col items-center gap-0.5 px-1 text-center focus:outline-none ${
                    interactive ? "cursor-pointer" : "cursor-default"
                  }`}
                >
                  <span
                    className={`text-xs leading-tight transition-colors ${
                      isLatest || isSelected
                        ? "font-medium text-zinc-100"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {style.label}
                  </span>
                  {time && (
                    <span className="text-[11px] leading-tight text-zinc-500 tabular-nums">
                      {time}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Optional subtle detail line when a user taps a point on the timeline */}
      {selectedStop && (
        <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 pt-1 text-xs text-zinc-400">
          <span className="text-zinc-500 tabular-nums">
            {selectedStop.time || "Earlier"}
          </span>
          <span className={selectedStop.style.textClass}>
            {selectedStop.style.label}
          </span>
          {selectedStop.entry.moodScore != null && (
            <span className="text-zinc-500">
              · Steadiness {selectedStop.entry.moodScore}/10
            </span>
          )}
          {selectedStop.entry.feelingWords &&
            selectedStop.entry.feelingWords.length > 0 && (
              <span className="text-zinc-400">
                · {selectedStop.entry.feelingWords.slice(0, 3).join(", ")}
              </span>
            )}
          {selectedStop.entry.journalText &&
            !selectedStop.entry.journalText.startsWith("Daily pulse:") && (
              <span className="italic text-zinc-300 max-w-sm truncate">
                · &ldquo;{selectedStop.entry.journalText}&rdquo;
              </span>
            )}
        </div>
      )}
    </div>
  );
}
