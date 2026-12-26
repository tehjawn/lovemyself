"use client";

import React, { useMemo } from "react";
import {
  CANVAS_CARD_WIDTH,
  EDGE_RELATION_META,
  estimateNodeHeight,
  type CanvasEdge,
  type CanvasNode,
} from "./types";

interface Point {
  x: number;
  y: number;
}

export interface WorldBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function getAnchorPair(a: CanvasNode, b: CanvasNode): {
  p1: Point;
  p2: Point;
  c1: Point;
  c2: Point;
  mid: Point;
} {
  const ah = estimateNodeHeight(a);
  const bh = estimateNodeHeight(b);
  const ax = a.x + CANVAS_CARD_WIDTH / 2;
  const ay = a.y + ah / 2;
  const bx = b.x + CANVAS_CARD_WIDTH / 2;
  const by = b.y + bh / 2;

  const dx = bx - ax;
  const dy = by - ay;

  let p1: Point;
  let p2: Point;
  let c1: Point;
  let c2: Point;

  if (Math.abs(dx) >= Math.abs(dy) * 0.75) {
    // Horizontal connection (left/right ports)
    const right = dx >= 0;
    p1 = { x: right ? a.x + CANVAS_CARD_WIDTH : a.x, y: ay };
    p2 = { x: right ? b.x : b.x + CANVAS_CARD_WIDTH, y: by };
    const bend = Math.max(54, Math.min(180, Math.abs(p2.x - p1.x) * 0.48));
    c1 = { x: p1.x + (right ? bend : -bend), y: p1.y };
    c2 = { x: p2.x + (right ? -bend : bend), y: p2.y };
  } else {
    // Vertical connection (top/bottom edges)
    const down = dy >= 0;
    p1 = { x: ax, y: down ? a.y + ah : a.y };
    p2 = { x: bx, y: down ? b.y : b.y + bh };
    const bend = Math.max(48, Math.min(160, Math.abs(p2.y - p1.y) * 0.48));
    c1 = { x: p1.x, y: p1.y + (down ? bend : -bend) };
    c2 = { x: p2.x, y: p2.y + (down ? -bend : bend) };
  }

  // Cubic bezier midpoint at t = 0.5
  const mid = {
    x: 0.125 * p1.x + 0.375 * c1.x + 0.375 * c2.x + 0.125 * p2.x,
    y: 0.125 * p1.y + 0.375 * c1.y + 0.375 * c2.y + 0.125 * p2.y,
  };

  return { p1, p2, c1, c2, mid };
}

export const CanvasEdgesLayer = React.memo(function CanvasEdgesLayer({
  nodesById,
  edges,
  visibleBounds,
  selectedEdgeId,
  selectedNodeId,
  ambientPulse,
  draftThread,
  onSelectEdge,
}: {
  nodesById: Map<string, CanvasNode>;
  edges: CanvasEdge[];
  visibleBounds: WorldBounds | null;
  selectedEdgeId: string | null;
  selectedNodeId: string | null;
  ambientPulse: { edgeId: string; seq: number } | null;
  draftThread: { fromId: string; toX: number; toY: number } | null;
  onSelectEdge: (edgeId: string) => void;
}) {
  // Memoize cubic bezier path geometry + viewport frustum culling for 200+ edge scaling
  const preparedEdges = useMemo(() => {
    const out: {
      edge: CanvasEdge;
      d: string;
      p2: Point;
      mid: Point;
      stroke: string;
      labelText: string;
    }[] = [];

    for (const edge of edges) {
      const from = nodesById.get(edge.fromId);
      const to = nodesById.get(edge.toId);
      if (!from || !to) continue;

      // Skip edges completely outside the buffered viewport unless selected
      if (visibleBounds && edge.id !== selectedEdgeId) {
        const minX = Math.min(from.x, to.x);
        const maxX = Math.max(from.x, to.x) + CANVAS_CARD_WIDTH;
        const minY = Math.min(from.y, to.y);
        const maxY = Math.max(
          from.y + estimateNodeHeight(from),
          to.y + estimateNodeHeight(to)
        );
        if (
          maxX < visibleBounds.minX ||
          minX > visibleBounds.maxX ||
          maxY < visibleBounds.minY ||
          minY > visibleBounds.maxY
        ) {
          continue;
        }
      }

      const meta = EDGE_RELATION_META[edge.relation] || EDGE_RELATION_META.mirrors;
      const { p1, p2, c1, c2, mid } = getAnchorPair(from, to);
      const d = `M ${p1.x} ${p1.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${p2.x} ${p2.y}`;
      out.push({
        edge,
        d,
        p2,
        mid,
        stroke: meta.stroke,
        labelText: (edge.label || meta.label).trim(),
      });
    }
    return out;
  }, [edges, nodesById, visibleBounds, selectedEdgeId]);

  const draftPath = (() => {
    if (!draftThread) return null;
    const from = nodesById.get(draftThread.fromId);
    if (!from) return null;
    const cx = from.x + CANVAS_CARD_WIDTH / 2;
    const cy = from.y + estimateNodeHeight(from) / 2;
    const right = draftThread.toX >= cx;
    const p1x = right ? from.x + CANVAS_CARD_WIDTH : from.x;
    const p1y = cy;
    const bend = Math.max(48, Math.abs(draftThread.toX - p1x) * 0.45);
    const c1x = p1x + (right ? bend : -bend);
    const c2x = draftThread.toX + (right ? -bend : bend);
    return `M ${p1x} ${p1y} C ${c1x} ${p1y}, ${c2x} ${draftThread.toY}, ${draftThread.toX} ${draftThread.toY}`;
  })();

  return (
    <svg
      className="pointer-events-none absolute top-0 left-0 overflow-visible"
      width="1"
      height="1"
      aria-hidden
    >
      {preparedEdges.map(({ edge, d, p2, mid, stroke, labelText }) => {
        const isSelected = selectedEdgeId === edge.id;
        const touchesSelectedNode =
          selectedNodeId !== null &&
          (edge.fromId === selectedNodeId || edge.toId === selectedNodeId);
        const dimmed =
          selectedNodeId !== null && !touchesSelectedNode && !isSelected;
        const isPulsing =
          !dimmed && ambientPulse !== null && ambientPulse.edgeId === edge.id;

        return (
          <g
            key={edge.id}
            style={{ opacity: dimmed ? 0.16 : isSelected || touchesSelectedNode ? 1 : 0.62 }}
            className="transition-opacity duration-200"
          >
            {/* Soft outer glow on active/selected threads */}
            {(isSelected || touchesSelectedNode) && (
              <path
                d={d}
                fill="none"
                stroke={stroke}
                strokeWidth={6}
                strokeOpacity={0.18}
                strokeLinecap="round"
              />
            )}

            {/* Visible silk bezier thread */}
            <path
              d={d}
              fill="none"
              stroke={stroke}
              strokeWidth={isSelected ? 2.4 : touchesSelectedNode ? 2.1 : 1.6}
              strokeDasharray={edge.relation === "mirrors" ? "5 5" : undefined}
              strokeLinecap="round"
            />

            {/* Infrequent, whisper-soft traveling glow along a random thread (100% GPU CSS) */}
            {isPulsing && (
              <g key={`pulse-${ambientPulse.seq}`}>
                <path
                  d={d}
                  pathLength={100}
                  fill="none"
                  stroke={stroke}
                  strokeWidth={6}
                  strokeOpacity={0.22}
                  strokeLinecap="round"
                  className="canvas-thread-pulse"
                />
                <path
                  d={d}
                  pathLength={100}
                  fill="none"
                  stroke={stroke}
                  strokeWidth={2.2}
                  strokeOpacity={0.85}
                  strokeLinecap="round"
                  className="canvas-thread-pulse"
                />
              </g>
            )}

            {/* Soft endpoint anchor bead */}
            <circle cx={p2.x} cy={p2.y} r={isSelected ? 4 : 3} fill={stroke} />

            {/* Wide transparent click target so selecting a thread feels effortless */}
            <path
              d={d}
              fill="none"
              stroke="transparent"
              strokeWidth={18}
              className="pointer-events-auto cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                onSelectEdge(edge.id);
              }}
            />

            {/* Gentle midpoint relation label pill */}
            {labelText && (
              <g
                transform={`translate(${mid.x}, ${mid.y})`}
                className="pointer-events-auto cursor-pointer"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectEdge(edge.id);
                }}
              >
                <rect
                  x={-(labelText.length * 3.6 + 10)}
                  y={-10}
                  width={labelText.length * 7.2 + 20}
                  height={20}
                  rx={10}
                  fill="var(--bg-elevated)"
                  stroke={stroke}
                  strokeOpacity={isSelected ? 0.7 : 0.35}
                  strokeWidth={1}
                />
                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={stroke}
                  fontSize="10.5"
                  fontFamily="var(--font-sans)"
                >
                  {labelText}
                </text>
              </g>
            )}
          </g>
        );
      })}

      {/* Live preview thread while dragging to connect */}
      {draftPath && (
        <path
          d={draftPath}
          fill="none"
          stroke="#99a78d"
          strokeWidth={2}
          strokeDasharray="5 5"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
});
