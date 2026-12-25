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
          {/* Frame 1: wide figure-eight knot curling left-to-right */}
          <path
            className="pattern-frame pattern-frame-1"
            d="M4.5 18.5 C2.5 11, 10 4.5, 16 7.5 C22 10.5, 17 20, 10.5 19.5 C5 19, 8.5 9.5, 17.5 10.5 C24 11.2, 23 19.5, 16 22"
          />
          {/* Frame 2: diagonal dive & bottom-left loop curling up-right */}
          <path
            className="pattern-frame pattern-frame-2"
            d="M7.5 6.5 C15 3.5, 24.5 9.5, 20.5 16.5 C16.5 23.5, 5.5 22.5, 5.5 15 C5.5 8.5, 15.5 11, 14.5 17.5 C13.8 22, 22.5 18, 23.5 11.5"
          />
          {/* Frame 3: high outer arc coiling inward with loose right tail */}
          <path
            className="pattern-frame pattern-frame-3"
            d="M22.5 19.5 C16 24.5, 4 19, 6.5 11 C9 3.5, 20 5.5, 19.5 13 C19 19, 9.5 16.5, 11.5 11.5 C13.2 7.5, 21.5 9.5, 23.5 15"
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
          {/* Frame 1: high crest left, deep trough right */}
          <path
            className="pattern-wave pattern-frame-1"
            d="M3.5 15.5 C6.5 7, 11 7, 14 14.5 C17 22, 21.5 21, 24.5 12"
          />
          {/* Frame 2: deep dip left, rising arch right */}
          <path
            className="pattern-wave pattern-frame-2"
            d="M3.5 12 C6.5 20.5, 10.5 20.5, 14 13.5 C17.5 6.5, 21.5 8.5, 24.5 16.5"
          />
          {/* Frame 3: softer diagonal ripple lifting up-right */}
          <path
            className="pattern-wave pattern-frame-3"
            d="M3.5 17.5 C7.5 13.5, 9.5 9, 13.5 12.5 C17.5 16, 19.5 19.5, 24.5 9.5"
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
