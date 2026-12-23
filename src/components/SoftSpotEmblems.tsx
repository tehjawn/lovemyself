"use client";

import React from "react";
import type { SoftSpotEmblemId } from "@/types/mirror";

export interface SoftSpotEmblemMeta {
  id: SoftSpotEmblemId;
  label: string;
  bgClass: string;
}

export const SOFT_SPOT_EMBLEMS: SoftSpotEmblemMeta[] = [
  { id: "pebble", label: "Pebble", bgClass: "bg-amber-400/12" },
  { id: "raindrop", label: "Raindrop", bgClass: "bg-cyan-400/12" },
  { id: "leaf", label: "Leaf", bgClass: "bg-emerald-400/12" },
  { id: "cloud", label: "Cloud", bgClass: "bg-cyan-400/12" },
  { id: "shell", label: "Shell", bgClass: "bg-rose-400/12" },
  { id: "candle", label: "Candle", bgClass: "bg-amber-400/14" },
];

/**
 * Calm, hand-drawn organic SVG emblems using theme-aware Tailwind color tokens
 * so they remain soft and legible in both Cozy Umber (Dark) and Warm Linen (Light).
 */
export function SoftSpotEmblem({
  id,
  className = "h-8 w-8",
}: {
  id: SoftSpotEmblemId;
  className?: string;
}) {
  switch (id) {
    case "pebble":
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden>
          <path
            d="M11 30.5 C9.5 23, 14.5 14.5, 24.5 13.5 C34.5 12.5, 39.5 19.5, 38.2 27.5 C37 34.5, 29.5 36.8, 21.5 36.4 C15.2 36.1, 12 34.5, 11 30.5 Z"
            fill="currentColor"
            fillOpacity="0.22"
            stroke="currentColor"
            className="text-amber-400"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M17.5 21.5 C20.5 19.2, 25.5 18.8, 29.5 20.2"
            stroke="currentColor"
            strokeOpacity="0.55"
            className="text-zinc-300"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="29.5" cy="27.5" r="1.4" fill="currentColor" fillOpacity="0.55" className="text-amber-400" />
        </svg>
      );

    case "raindrop":
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden>
          <path
            d="M24 9.5 C24 9.5, 35.5 22.5, 35.5 29.2 C35.5 35.2, 30.4 39.5, 24 39.5 C17.6 39.5, 12.5 35.2, 12.5 29.2 C12.5 22.5, 24 9.5, 24 9.5 Z"
            fill="currentColor"
            fillOpacity="0.24"
            stroke="currentColor"
            className="text-cyan-400"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M18.2 28.8 C18.2 31.8, 20.4 34, 23 34.4"
            stroke="currentColor"
            strokeOpacity="0.6"
            className="text-zinc-200"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );

    case "leaf":
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden>
          <path
            d="M12.5 36.5 C13 21.5, 22.5 12, 36.5 11.5 C36 25.5, 27 35.5, 12.5 36.5 Z"
            fill="currentColor"
            fillOpacity="0.26"
            stroke="currentColor"
            className="text-emerald-400"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M11.5 37.5 C18 31, 24.5 24.5, 31 18"
            stroke="currentColor"
            className="text-emerald-400"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M20.5 28.5 L20 22.8 M25.5 23.5 L30.2 24"
            stroke="currentColor"
            strokeOpacity="0.65"
            className="text-emerald-400"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );

    case "cloud":
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden>
          <path
            d="M14.5 34 C9.8 34, 7.2 30.8, 7.6 26.8 C8 23.2, 11 21, 14.2 21.2 C15.4 15.6, 20.5 12.2, 26.2 13 C31.4 13.7, 34.6 17.6, 35 22.2 C38.5 22.4, 41 25.2, 40.6 28.8 C40.2 32.4, 37.2 34.2, 33.4 34 Z"
            fill="currentColor"
            fillOpacity="0.22"
            stroke="currentColor"
            className="text-cyan-400"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M17.5 27.5 C21 25.8, 27 25.8, 30.5 27.5"
            stroke="currentColor"
            strokeOpacity="0.55"
            className="text-zinc-300"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </svg>
      );

    case "shell":
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden>
          <path
            d="M24 36.5 C15 36.5, 9.5 30.2, 10.5 22.5 C11.6 14.5, 17.5 10.5, 24 10.5 C30.5 10.5, 36.4 14.5, 37.5 22.5 C38.5 30.2, 33 36.5, 24 36.5 Z"
            fill="currentColor"
            fillOpacity="0.24"
            stroke="currentColor"
            className="text-rose-400"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M24 36 L24 11 M24 36 L16.5 14 M24 36 L31.5 14"
            stroke="currentColor"
            strokeOpacity="0.6"
            className="text-rose-400"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );

    case "candle":
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden>
          <path
            d="M24 9.5 C26.6 13.4, 27.2 16.5, 24 19.2 C20.8 16.5, 21.4 13.4, 24 9.5 Z"
            fill="currentColor"
            fillOpacity="0.5"
            stroke="currentColor"
            className="text-amber-400"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect
            x="17"
            y="22.5"
            width="14"
            height="16.5"
            rx="4"
            fill="currentColor"
            fillOpacity="0.18"
            stroke="currentColor"
            className="text-zinc-300"
            strokeWidth="2.2"
          />
          <path
            d="M24 19.5 L24 22.5"
            stroke="currentColor"
            className="text-amber-400"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );
  }
}
