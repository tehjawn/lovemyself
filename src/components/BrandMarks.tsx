"use client";

import React, { useId } from "react";

export const GENTLE_STREAM_SOLO_TOP =
  "M 7 34 C 18 34 22 12 32 12 C 42 12 46 34 57 34 Z";
export const GENTLE_STREAM_SOLO_BOTTOM =
  "M 7 37 C 18 37 22 53.5 32 53.5 C 42 53.5 46 37 57 37 Z";
export const GENTLE_STREAM_SOLO_CUT =
  "M 5 42.6 Q 18.5 39.4 32 42.6 T 59 42.6";

export const GENTLE_STREAM_PAIR_LEFT_TOP =
  "M 4 34 C 14 34 18 12.5 27.5 12.5 C 37 12.5 41 34 51 34 Z";
export const GENTLE_STREAM_PAIR_RIGHT_TOP =
  "M 25 34 C 35 34 39 12.5 48.5 12.5 C 58 12.5 62 34 72 34 Z";
export const GENTLE_STREAM_PAIR_LEFT_BOTTOM =
  "M 4 37 C 14 37 18 53 27.5 53 C 37 53 41 37 51 37 Z";
export const GENTLE_STREAM_PAIR_RIGHT_BOTTOM =
  "M 25 37 C 35 37 39 53 48.5 53 C 58 53 62 37 72 37 Z";
export const GENTLE_STREAM_PAIR_CUT =
  "M 2 42.6 Q 20 39.4 38 42.6 T 74 42.6";

/**
 * LoveMyself / Solo brand mark ("Gentle Stream Cut"):
 * One tall, sweeping wavelength crest above a crisp mirror seam,
 * with its matched reflection gently crossed by one flowing S-curve stream cut.
 */
export function GentleStreamSoloMark({
  className = "h-8 w-8",
}: {
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const maskId = `gsc-solo-${uid}`;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      className={`${className} shrink-0 transition-transform duration-300 group-hover:scale-[1.04]`}
      aria-hidden
    >
      <defs>
        <mask id={maskId}>
          <rect x="0" y="0" width="64" height="64" fill="white" />
          <path
            d={GENTLE_STREAM_SOLO_CUT}
            stroke="black"
            strokeWidth="3.1"
            strokeLinecap="round"
            fill="none"
          />
        </mask>
      </defs>
      <path d={GENTLE_STREAM_SOLO_TOP} fill="var(--brand-sage, #9db8a0)" />
      <path
        d={GENTLE_STREAM_SOLO_BOTTOM}
        fill="var(--brand-sage-mirror, #586c5c)"
        mask={`url(#${maskId})`}
      />
    </svg>
  );
}

/**
 * LoveOurselves / Shared brand mark ("Gentle Stream Cut" Venn pair):
 * Two phase-shifted wavelengths (oat sand + eucalyptus sage) overlapping into
 * a radiant warm center crest, mirrored below across one shared flowing stream cut.
 */
export function GentleStreamPairMark({
  className = "h-8 w-10",
}: {
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const clipTopId = `gsc-pt-${uid}`;
  const clipBotId = `gsc-pb-${uid}`;
  const maskId = `gsc-pm-${uid}`;

  return (
    <svg
      viewBox="0 0 76 64"
      fill="none"
      className={`${className} shrink-0 transition-transform duration-300 group-hover:scale-[1.04]`}
      aria-hidden
    >
      <defs>
        <clipPath id={clipTopId}>
          <path d={GENTLE_STREAM_PAIR_LEFT_TOP} />
        </clipPath>
        <clipPath id={clipBotId}>
          <path d={GENTLE_STREAM_PAIR_LEFT_BOTTOM} />
        </clipPath>
        <mask id={maskId}>
          <rect x="0" y="0" width="76" height="64" fill="white" />
          <path
            d={GENTLE_STREAM_PAIR_CUT}
            stroke="black"
            strokeWidth="3.1"
            strokeLinecap="round"
            fill="none"
          />
        </mask>
      </defs>

      {/* Upper overlapping wavelengths */}
      <path
        d={GENTLE_STREAM_PAIR_LEFT_TOP}
        fill="var(--brand-sand, #ddbb88)"
        fillOpacity="0.92"
      />
      <path
        d={GENTLE_STREAM_PAIR_RIGHT_TOP}
        fill="var(--brand-sage, #9db8a0)"
        fillOpacity="0.92"
      />
      <path
        clipPath={`url(#${clipTopId})`}
        d={GENTLE_STREAM_PAIR_RIGHT_TOP}
        fill="var(--brand-lens, #f3eadb)"
      />

      {/* Lower mirrored wavelengths crossed by one shared gentle stream cut */}
      <g mask={`url(#${maskId})`}>
        <path
          d={GENTLE_STREAM_PAIR_LEFT_BOTTOM}
          fill="var(--brand-sand-mirror, #8a7252)"
        />
        <path
          d={GENTLE_STREAM_PAIR_RIGHT_BOTTOM}
          fill="var(--brand-sage-mirror, #586c5c)"
        />
        <path
          clipPath={`url(#${clipBotId})`}
          d={GENTLE_STREAM_PAIR_RIGHT_BOTTOM}
          fill="var(--brand-lens-mirror, #b2a899)"
        />
      </g>
    </svg>
  );
}
