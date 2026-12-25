"use client";

import React from "react";
import type { SoftSpotStage } from "@/types/mirror";

export interface PatternStatusMeta {
  label: string;
  description: string;
}

export const PATTERN_STATUS_INFO: Record<SoftSpotStage, PatternStatusMeta> = {
  tender: {
    label: "Active",
    description: "Still catches me off guard - worth extra care",
  },
  noticing: {
    label: "Noticing",
    description: "Catching it sooner and pausing more often",
  },
  softening: {
    label: "Steadier",
    description: "Comes up less often and passes much faster",
  },
};

/**
 * Cozy hand-drawn looping status glyphs replacing repetitive text pills:
 * - Active (tender): soft rose hand-drawn tangled scribble cycling 3 organic frames
 * - Noticing (noticing): soft amber moderate wavy scribble cycling 3 fluid frames
 * - Steadier (softening): soft sage steady breathing pulse ring
 */
export function PatternStatusGlyph({
  stage,
  className = "h-6 w-6",
  showTooltip = true,
}: {
  stage: SoftSpotStage;
  className?: string;
  showTooltip?: boolean;
}) {
  const meta = PATTERN_STATUS_INFO[stage];
  const titleText = showTooltip ? `${meta.label} - ${meta.description}` : undefined;

  if (stage === "tender") {
    return (
      <span
        className={`relative inline-flex items-center justify-center text-rose-300/90 shrink-0 ${className}`}
        title={titleText}
        aria-label={meta.label}
        role="img"
      >
        <svg
          viewBox="0 0 28 28"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-full w-full overflow-visible"
        >
          {/* Frame 1: loose hand-drawn tangled loop */}
          <path
            className="pattern-frame pattern-frame-1"
            d="M6.5 16.5 C5 10.5, 11.5 6, 15.5 9.5 C19 12.5, 11.5 19.5, 9 15.5 C7 12.2, 16.5 7.5, 20.5 12 C23.2 15.2, 18.5 21.5, 13.5 19.8 C9.5 18.5, 13 11.5, 18.5 14"
          />
          {/* Frame 2: gently shifted organic tangle */}
          <path
            className="pattern-frame pattern-frame-2"
            d="M7 15.5 C5.8 9.8, 12.8 6.5, 16.2 10.2 C19.4 13.8, 10.8 20, 8.8 14.8 C7.2 11, 17.5 8.2, 21 13 C23 16, 17.5 22, 12.8 19.2 C9 17.2, 14 11, 19.2 14.8"
          />
          {/* Frame 3: slightly rotated sketchbook wobble */}
          <path
            className="pattern-frame pattern-frame-3"
            d="M6 15.8 C5.5 11.2, 10.5 6.2, 15 9 C18.8 11.5, 12.2 19, 9.5 16.2 C7.2 13.5, 15.8 7, 20 11.4 C23.5 14.8, 19 21, 14 20.2 C10.2 19.5, 12.4 12, 18 13.4"
          />
        </svg>
      </span>
    );
  }

  if (stage === "noticing") {
    return (
      <span
        className={`relative inline-flex items-center justify-center text-amber-300/90 shrink-0 ${className}`}
        title={titleText}
        aria-label={meta.label}
        role="img"
      >
        <svg
          viewBox="0 0 28 28"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-full w-full overflow-visible"
        >
          {/* Frame 1: moderate hand-drawn wave */}
          <path
            className="pattern-wave pattern-frame-1"
            d="M4.5 15.5 C7.5 9.5, 10.5 9.5, 13.5 15 C16.5 20.5, 19.5 18.5, 23.5 12.5"
          />
          {/* Frame 2: gliding soft wave */}
          <path
            className="pattern-wave pattern-frame-2"
            d="M4.5 13.5 C7.5 18.5, 11 18.5, 14 13.5 C17 8.8, 20.2 10.5, 23.5 15.2"
          />
          {/* Frame 3: settling middle wave */}
          <path
            className="pattern-wave pattern-frame-3"
            d="M4.5 14.5 C7.8 11, 11 17.5, 14.2 14.2 C17.2 11.2, 20.2 16.5, 23.5 13.5"
          />
        </svg>
      </span>
    );
  }

  // Steadier (softening): calm sage breathing pulse
  return (
    <span
      className={`relative inline-flex items-center justify-center text-emerald-300/90 shrink-0 ${className}`}
      title={titleText}
      aria-label={meta.label}
      role="img"
    >
      <svg
        viewBox="0 0 28 28"
        fill="none"
        className="h-full w-full overflow-visible"
      >
        {/* Soft breathing outer ring */}
        <circle
          cx="14"
          cy="14"
          r="8.5"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeDasharray="2.5 2"
          className="pattern-steady-halo"
        />
        {/* Inner warm steady center */}
        <circle
          cx="14"
          cy="14"
          r="4.2"
          fill="currentColor"
          className="pattern-steady-core"
        />
      </svg>
    </span>
  );
}
