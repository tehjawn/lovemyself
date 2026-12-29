"use client";

import React, { useMemo, useState } from "react";

function bandLabelForScore(val: number): string {
  if (val >= 75) return "Rooted";
  if (val >= 58) return "Steady";
  if (val >= 40) return "Growing";
  return "Tender";
}

function clampPct(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(100, v));
}

export function CalmRadarChart({
  data,
  angleKey,
  showPrevious = false,
  tickFontSize = 12,
  hideNumericValues = false,
}: {
  data: Record<string, string | number | null>[];
  angleKey: string;
  showPrevious?: boolean;
  outerRadius?: string;
  tickFontSize?: number;
  hideNumericValues?: boolean;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const n = data.length;
  const cx = 180;
  const cy = 148;
  const radius = 92;
  const labelRadius = 114;

  const points = useMemo(() => {
    if (n === 0) return [];
    return data.map((row, idx) => {
      const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / n;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const score = clampPct(Number(row.score ?? 0));
      const prevRaw = row.previous;
      const previous =
        prevRaw === null || prevRaw === undefined ? null : clampPct(Number(prevRaw));
      const label = String(row[angleKey] ?? "");
      const scoreR = (score / 100) * radius;
      const prevR = previous !== null ? (previous / 100) * radius : null;
      const lx = cx + cos * labelRadius;
      const ly = cy + sin * labelRadius;
      const textAnchor: "start" | "middle" | "end" =
        Math.abs(cos) < 0.2 ? "middle" : cos > 0 ? "start" : "end";
      const dy = Math.abs(sin) > 0.85 ? (sin < 0 ? -4 : 11) : 4;

      return {
        idx,
        label,
        score,
        previous,
        axisX: cx + cos * radius,
        axisY: cy + sin * radius,
        x: cx + cos * scoreR,
        y: cy + sin * scoreR,
        prevX: prevR !== null ? cx + cos * prevR : null,
        prevY: prevR !== null ? cy + sin * prevR : null,
        lx,
        ly: ly + dy,
        textAnchor,
      };
    });
  }, [data, angleKey, n]);

  if (n === 0) return null;

  const gridRings = [0.25, 0.5, 0.75, 1];
  const makePolygon = (scale: number) =>
    Array.from({ length: n }, (_, i) => {
      const angle = -Math.PI / 2 + (i * 2 * Math.PI) / n;
      return `${(cx + Math.cos(angle) * radius * scale).toFixed(1)},${(
        cy +
        Math.sin(angle) * radius * scale
      ).toFixed(1)}`;
    }).join(" ");

  const currentPoly = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const hasPrev =
    showPrevious && points.every((p) => p.prevX !== null && p.prevY !== null);
  const prevPoly = hasPrev
    ? points.map((p) => `${p.prevX!.toFixed(1)},${p.prevY!.toFixed(1)}`).join(" ")
    : "";

  const hovered = hoveredIdx !== null ? points[hoveredIdx] ?? null : null;

  return (
    <div
      className="relative h-full w-full select-none flex items-center justify-center"
      onMouseLeave={() => setHoveredIdx(null)}
    >
      <svg
        viewBox="0 0 360 296"
        className="h-full w-full max-w-[360px] overflow-visible"
        role="img"
        aria-label="Strengths radar overview"
      >
        {/* Concentric grid rings */}
        {gridRings.map((scale) => (
          <polygon
            key={scale}
            points={makePolygon(scale)}
            fill="none"
            stroke="var(--border-strong)"
            strokeOpacity={0.55}
            strokeWidth={0.9}
          />
        ))}

        {/* Radial axes */}
        {points.map((p) => (
          <line
            key={`axis-${p.idx}`}
            x1={cx}
            y1={cy}
            x2={p.axisX.toFixed(1)}
            y2={p.axisY.toFixed(1)}
            stroke="var(--border-strong)"
            strokeOpacity={0.45}
            strokeWidth={0.85}
          />
        ))}

        {/* Optional previous reflection polygon */}
        {hasPrev && (
          <polygon
            points={prevPoly}
            fill="var(--theme-accent-muted)"
            fillOpacity={0.04}
            stroke="var(--theme-accent-muted)"
            strokeOpacity={0.34}
            strokeWidth={1}
            strokeDasharray="2 4"
          />
        )}

        {/* Current polygon */}
        <polygon
          points={currentPoly}
          fill="var(--theme-accent)"
          fillOpacity={0.24}
          stroke="var(--theme-accent)"
          strokeWidth={1.8}
          strokeLinejoin="round"
        />

        {/* Subtle interactive vertices */}
        {points.map((p) => {
          const active = hoveredIdx === p.idx;
          return (
            <g
              key={`pt-${p.idx}`}
              onMouseEnter={() => setHoveredIdx(p.idx)}
              onFocus={() => setHoveredIdx(p.idx)}
              onBlur={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              <circle cx={p.x} cy={p.y} r={14} fill="transparent" />
              <circle
                cx={p.x}
                cy={p.y}
                r={active ? 4 : 2.2}
                fill="var(--theme-accent)"
                opacity={active ? 1 : 0.72}
              />
            </g>
          );
        })}

        {/* Axis labels */}
        {points.map((p) => (
          <text
            key={`lbl-${p.idx}`}
            x={p.lx.toFixed(1)}
            y={p.ly.toFixed(1)}
            textAnchor={p.textAnchor}
            fontSize={tickFontSize}
            fill={hoveredIdx === p.idx ? "var(--text-primary)" : "var(--text-secondary)"}
            className="transition-colors duration-150 cursor-pointer"
            onMouseEnter={() => setHoveredIdx(p.idx)}
          >
            {p.label}
          </text>
        ))}
      </svg>

      {hovered && (
        <div
          style={{
            left: `${(hovered.x / 360) * 100}%`,
            top: `${Math.max(8, (hovered.y / 296) * 100 - 12)}%`,
            backgroundColor: "var(--tooltip-bg)",
            borderColor: "var(--tooltip-border)",
            color: "var(--tooltip-text)",
          }}
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-full z-20 whitespace-nowrap rounded-xl border px-3 py-1.5 text-xs shadow-lg"
        >
          <div className="font-medium">{hovered.label}</div>
          <div className="opacity-80">
            {hideNumericValues ? bandLabelForScore(hovered.score) : `${hovered.score}%`}
            {hasPrev && hovered.previous !== null
              ? ` · prev ${
                  hideNumericValues
                    ? bandLabelForScore(hovered.previous)
                    : `${hovered.previous}%`
                }`
              : ""}
          </div>
        </div>
      )}
    </div>
  );
}

export function CalmSparklineChart({
  data,
  gradientId,
  seriesName = "Steadiness",
  showYAxis = false,
  showDots = true,
  hideNumericValues = false,
}: {
  data: { label: string; score: number }[];
  gradientId: string;
  seriesName?: string;
  showYAxis?: boolean;
  showDots?: boolean;
  hideNumericValues?: boolean;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const width = 420;
  const height = 140;
  const padLeft = showYAxis && !hideNumericValues ? 34 : 14;
  const padRight = 14;
  const padTop = 12;
  const padBottom = 24;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const { coords, linePath, areaPath } = useMemo(() => {
    if (data.length === 0) return { coords: [], linePath: "", areaPath: "" };
    const pts = data.map((d, idx) => {
      const x =
        data.length === 1
          ? padLeft + plotW / 2
          : padLeft + (idx / (data.length - 1)) * plotW;
      const clamped = clampPct(d.score);
      const y = padTop + plotH - (clamped / 100) * plotH;
      return { x, y, label: d.label, score: clamped };
    });

    const line = pts.reduce((acc, p, i) => {
      if (i === 0) return `M ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
      const prev = pts[i - 1];
      const cx = ((prev.x + p.x) / 2).toFixed(1);
      return `${acc} C ${cx} ${prev.y.toFixed(1)}, ${cx} ${p.y.toFixed(1)}, ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    }, "");

    const baseY = (padTop + plotH).toFixed(1);
    const area =
      pts.length > 0
        ? `${line} L ${pts[pts.length - 1].x.toFixed(1)} ${baseY} L ${pts[0].x.toFixed(1)} ${baseY} Z`
        : "";

    return { coords: pts, linePath: line, areaPath: area };
  }, [data, padLeft, plotW, padTop, plotH]);

  if (coords.length === 0) return null;

  const hovered = hoveredIdx !== null ? coords[hoveredIdx] ?? null : null;
  const first = coords[0];
  const last = coords[coords.length - 1];

  return (
    <div
      className="relative h-full w-full select-none"
      onMouseLeave={() => setHoveredIdx(null)}
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="h-full w-full overflow-visible"
        role="img"
        aria-label={seriesName}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="var(--theme-accent)" stopOpacity={0.28} />
            <stop offset="95%" stopColor="var(--theme-accent)" stopOpacity={0} />
          </linearGradient>
        </defs>

        {showYAxis && !hideNumericValues && (
          <g fill="var(--text-muted)" fontSize="10" textAnchor="end">
            <text x={padLeft - 6} y={padTop + 4}>100</text>
            <text x={padLeft - 6} y={padTop + plotH / 2 + 3}>50</text>
            <text x={padLeft - 6} y={padTop + plotH + 3}>0</text>
          </g>
        )}

        {coords.length > 1 && <path d={areaPath} fill={`url(#${gradientId})`} />}
        {coords.length > 1 && (
          <path
            d={linePath}
            fill="none"
            stroke="var(--theme-accent)"
            strokeWidth={2}
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        )}

        {coords.map((p, idx) => {
          const active = hoveredIdx === idx;
          return (
            <g
              key={`${p.label}-${idx}`}
              onMouseEnter={() => setHoveredIdx(idx)}
              className="cursor-pointer"
            >
              <circle cx={p.x} cy={p.y} r={14} fill="transparent" />
              {(showDots || active || coords.length === 1) && (
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={active ? 4.2 : 3}
                  fill="var(--theme-accent)"
                />
              )}
            </g>
          );
        })}

        {/* Quiet start / end X labels */}
        <g fill="var(--text-muted)" fontSize="10.5">
          <text x={first.x} y={height - 4} textAnchor="start">
            {first.label}
          </text>
          {coords.length > 1 && last.label !== first.label && (
            <text x={last.x} y={height - 4} textAnchor="end">
              {last.label}
            </text>
          )}
        </g>
      </svg>

      {hovered && (
        <div
          style={{
            left: `${Math.max(14, Math.min(86, (hovered.x / width) * 100))}%`,
            top: `${Math.max(10, (hovered.y / height) * 100 - 10)}%`,
            backgroundColor: "var(--tooltip-bg)",
            borderColor: "var(--tooltip-border)",
            color: "var(--tooltip-text)",
          }}
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-full z-20 whitespace-nowrap rounded-xl border px-2.5 py-1 text-xs shadow-lg"
        >
          <span className="opacity-70 mr-1.5">{hovered.label}</span>
          <span className="font-medium">
            {hideNumericValues ? bandLabelForScore(hovered.score) : hovered.score}
          </span>
        </div>
      )}
    </div>
  );
}
