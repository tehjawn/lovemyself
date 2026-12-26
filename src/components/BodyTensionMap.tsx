"use client";

import React from "react";
import { BODY_REGIONS, type BodyRegionId, type BodyTensionPoint } from "@/types/mirror";
import { sfx } from "@/lib/sfx";

interface Props {
  value: BodyTensionPoint[];
  onChange: (next: BodyTensionPoint[]) => void;
}

const REGION_COORDS: Record<BodyRegionId, { cx: number; cy: number; r: number }> = {
  head: { cx: 100, cy: 36, r: 12 },
  jaw: { cx: 100, cy: 56, r: 9.5 },
  neck_shoulders: { cx: 100, cy: 84, r: 15 },
  chest: { cx: 100, cy: 118, r: 15 },
  stomach: { cx: 100, cy: 158, r: 14 },
  hands: { cx: 46, cy: 168, r: 11 },
  lower_back: { cx: 154, cy: 168, r: 11 },
};

const INTENSITY_STYLE: Record<1 | 2 | 3, { fill: string; stroke: string; label: string }> = {
  1: { fill: "rgba(239, 234, 225, 0.14)", stroke: "rgba(223, 203, 180, 0.6)", label: "Mild" },
  2: { fill: "rgba(217, 194, 165, 0.24)", stroke: "rgba(217, 194, 165, 0.8)", label: "Mid" },
  3: { fill: "rgba(200, 142, 127, 0.3)", stroke: "rgba(200, 142, 127, 0.85)", label: "Tight" },
};

export function BodyTensionMap({ value, onChange }: Props) {
  const byRegion = new Map(value.map((v) => [v.region, v.intensity]));

  const cycleRegion = (region: BodyRegionId) => {
    const current = byRegion.get(region);
    if (!current) {
      sfx.pulse(1);
      onChange([...value, { region, intensity: 1 }]);
    } else if (current === 1) {
      sfx.pulse(2);
      onChange(value.map((v) => (v.region === region ? { ...v, intensity: 2 } : v)));
    } else if (current === 2) {
      sfx.pulse(3);
      onChange(value.map((v) => (v.region === region ? { ...v, intensity: 3 } : v)));
    } else {
      sfx.tick(340);
      onChange(value.filter((v) => v.region !== region));
    }
  };

  return (
    <div className="grid grid-cols-1 sm:grid-cols-[164px_1fr] gap-6 items-center">
      {/* Minimalist somatic silhouette */}
      <div className="relative mx-auto flex h-[210px] w-[164px] items-center justify-center">
        <svg viewBox="0 0 200 230" className="h-full w-full overflow-visible">
          <circle
            cx="100"
            cy="42"
            r="22"
            fill="rgba(255,255,255,0.02)"
            stroke="rgba(255,255,255,0.1)"
            strokeWidth="1.1"
          />
          <path
            d="M 70 76 Q 100 66 130 76 L 146 118 L 135 124 L 126 98 L 124 195 Q 100 202 76 195 L 74 98 L 65 124 L 54 118 Z"
            fill="rgba(255,255,255,0.02)"
            stroke="rgba(255,255,255,0.1)"
            strokeWidth="1.1"
          />
          <line
            x1="54"
            y1="118"
            x2="46"
            y2="156"
            stroke="rgba(255,255,255,0.07)"
            strokeDasharray="2 3"
          />
          <line
            x1="124"
            y1="168"
            x2="142"
            y2="168"
            stroke="rgba(255,255,255,0.07)"
            strokeDasharray="2 3"
          />

          {BODY_REGIONS.map((reg) => {
            const coord = REGION_COORDS[reg.id];
            const intensity = byRegion.get(reg.id);
            const style = intensity ? INTENSITY_STYLE[intensity] : null;
            return (
              <g
                key={reg.id}
                onClick={() => cycleRegion(reg.id)}
                className="cursor-pointer group"
              >
                <circle
                  cx={coord.cx}
                  cy={coord.cy}
                  r={coord.r}
                  fill={style ? style.fill : "rgba(255,255,255,0.03)"}
                  stroke={style ? style.stroke : "rgba(255,255,255,0.16)"}
                  strokeWidth={intensity ? 1.5 : 1}
                  className="transition-all duration-200 group-hover:stroke-white/45"
                />
                <text
                  x={coord.cx}
                  y={coord.cy + 3}
                  textAnchor="middle"
                  className="fill-zinc-300 text-[9px] font-mono select-none pointer-events-none"
                >
                  {intensity ? intensity : "·"}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Low-contrast tap list */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
        {BODY_REGIONS.map((reg) => {
          const intensity = byRegion.get(reg.id);
          return (
            <button
              key={reg.id}
              type="button"
              onClick={() => cycleRegion(reg.id)}
              className={`flex items-center justify-between rounded-xl px-3 py-2 text-left transition cursor-pointer ${
                intensity === 3
                  ? "bg-rose-500/12 text-rose-100"
                  : intensity === 2
                    ? "bg-amber-500/10 text-amber-100"
                    : intensity === 1
                      ? "bg-white/[0.08] text-zinc-100"
                      : "bg-white/[0.02] text-zinc-400 hover:bg-white/[0.045] hover:text-zinc-200"
              }`}
            >
              <span className="text-xs">{reg.label}</span>
              <span className="text-[11px] font-mono opacity-80">
                {intensity ? INTENSITY_STYLE[intensity].label : ""}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
