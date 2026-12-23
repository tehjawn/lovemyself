"use client";

import React from "react";

export type WinStickerId =
  | "daisy"
  | "smiley"
  | "sprout"
  | "star"
  | "heart"
  | "sun"
  | "cloud"
  | "tulip";

export interface WinStickerMeta {
  id: WinStickerId;
  label: string;
  bgClass: string;
}

export const WIN_STICKERS: WinStickerMeta[] = [
  { id: "daisy", label: "Daisy", bgClass: "bg-amber-400/14" },
  { id: "smiley", label: "Smiley", bgClass: "bg-emerald-400/14" },
  { id: "sprout", label: "Sprout", bgClass: "bg-emerald-500/14" },
  { id: "star", label: "Sparkle", bgClass: "bg-amber-400/14" },
  { id: "heart", label: "Heart", bgClass: "bg-rose-400/14" },
  { id: "sun", label: "Sunbeam", bgClass: "bg-orange-400/14" },
  { id: "cloud", label: "Cloud", bgClass: "bg-cyan-400/14" },
  { id: "tulip", label: "Tulip", bgClass: "bg-rose-400/14" },
];

/**
 * Cozy, minimal, child-like hand-drawn SVG stickers using theme-aware Tailwind
 * color tokens so every stroke stays warm and clearly legible in both Dark and Light modes.
 */
export function WinSticker({
  id,
  className = "h-8 w-8",
}: {
  id: WinStickerId;
  className?: string;
}) {
  switch (id) {
    case "daisy":
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden>
          <g
            stroke="currentColor"
            className="text-zinc-300"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="currentColor"
            fillOpacity="0.16"
          >
            <path d="M24 18 C21 11, 22 6, 25 6.5 C28 7, 27.5 13, 25 18" />
            <path d="M25.5 29.5 C28 36, 26.5 41.5, 23.5 41 C20.5 40.5, 21.5 34.5, 23.5 29.5" />
            <path d="M18.5 23 C11.5 20.5, 6.5 22, 7 25 C7.5 28, 13 27.5, 18.5 25" />
            <path d="M29.5 25 C36.5 27.5, 41.5 25.5, 41 22.5 C40.5 19.5, 35 20.5, 29.5 23" />
            <path d="M19.5 19.5 C14 14.5, 11 11, 13.5 9.2 C16 7.5, 19.5 12, 22 17.5" />
            <path d="M28.5 28.5 C33.5 33.5, 37 36.5, 34.5 38.5 C32 40.5, 28.5 35.5, 26.5 30" />
            <path d="M28 19 C32.5 13.5, 36.5 11, 38.2 13.5 C40 16, 35.5 19.5, 30 21.8" />
            <path d="M20 28.5 C15 33.5, 11.5 36.5, 9.8 34 C8 31.5, 12.5 28, 18.2 26" />
          </g>
          <path
            d="M24 18.2 C27.8 18, 30.2 20.8, 29.8 24.4 C29.4 27.8, 26.8 30.1, 23.4 29.8 C20 29.5, 17.9 27, 18.3 23.5 C18.7 20.1, 21 18.4, 24 18.2 Z"
            fill="currentColor"
            fillOpacity="0.82"
            stroke="currentColor"
            className="text-amber-400"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <circle cx="22.5" cy="23.2" r="0.9" fill="#4a3a28" />
          <circle cx="25.6" cy="24.8" r="0.9" fill="#4a3a28" />
        </svg>
      );

    case "smiley":
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden>
          <path
            d="M24.4 7.5 C34.5 7.8, 41 14.8, 40.5 24.6 C40 34.2, 33 40.6, 23.4 40.3 C13.5 40, 7.2 33.2, 7.6 23.6 C8 14, 14.8 7.2, 24.4 7.5 Z"
            fill="currentColor"
            fillOpacity="0.24"
            stroke="currentColor"
            className="text-amber-400"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <ellipse cx="14.6" cy="27.2" rx="2.7" ry="1.7" fill="currentColor" fillOpacity="0.45" className="text-rose-400" />
          <ellipse cx="33.4" cy="26.8" rx="2.7" ry="1.7" fill="currentColor" fillOpacity="0.45" className="text-rose-400" />
          <circle cx="18.6" cy="21.4" r="1.8" fill="currentColor" className="text-zinc-200" />
          <circle cx="29.4" cy="21" r="1.8" fill="currentColor" className="text-zinc-200" />
          <path
            d="M17.2 28.4 C20 32.8, 28.2 32.6, 30.8 28"
            stroke="currentColor"
            className="text-zinc-200"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
        </svg>
      );

    case "sprout":
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden>
          <path
            d="M11 38.5 C17 34.8, 31 34.8, 37 38.5"
            stroke="currentColor"
            className="text-amber-400"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <path
            d="M24 36 C23.6 29, 24.4 23.5, 24.2 18"
            stroke="currentColor"
            className="text-emerald-400"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <path
            d="M23.8 25 C16.5 24.5, 11.5 19.5, 12.2 14.5 C17.5 14, 22.8 18, 23.8 25 Z"
            fill="currentColor"
            fillOpacity="0.3"
            stroke="currentColor"
            className="text-emerald-400"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M24.2 22.5 C31.2 21.5, 36.2 16.5, 35.5 11.5 C30 11.5, 25 15.8, 24.2 22.5 Z"
            fill="currentColor"
            fillOpacity="0.34"
            stroke="currentColor"
            className="text-emerald-400"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case "star":
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden>
          <path
            d="M24.3 7.8 L28.6 18.2 L39.8 19.1 L31.1 26.4 L33.8 37.6 L24 31.6 L14.4 37.8 L16.9 26.6 L8.4 19.4 L19.5 18.3 Z"
            fill="currentColor"
            fillOpacity="0.28"
            stroke="currentColor"
            className="text-amber-400"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="38.5" cy="11" r="1.6" fill="currentColor" fillOpacity="0.85" className="text-amber-400" />
          <circle cx="9.8" cy="34.5" r="1.3" fill="currentColor" fillOpacity="0.85" className="text-emerald-400" />
        </svg>
      );

    case "heart":
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden>
          <path
            d="M24.2 38.4 C15.2 31.5, 8.8 25.5, 9.2 18.4 C9.6 12.6, 14.2 9.4, 18.8 10.2 C21.8 10.7, 23.4 12.8, 24.2 14.8 C25.2 12.6, 27.2 10.5, 30.2 10.2 C35 9.8, 39.2 13.4, 38.8 19 C38.4 25.8, 32.2 31.6, 24.2 38.4 Z"
            fill="currentColor"
            fillOpacity="0.3"
            stroke="currentColor"
            className="text-rose-400"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M14.4 16.5 C15.2 14.6, 16.8 13.8, 18.5 14"
            stroke="currentColor"
            strokeOpacity="0.55"
            className="text-rose-100"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );

    case "sun":
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden>
          <path
            d="M24.2 15.2 C29.2 15.4, 33 19.2, 32.8 24.2 C32.6 29.2, 28.8 32.8, 23.8 32.6 C18.8 32.4, 15.2 28.6, 15.4 23.8 C15.6 18.8, 19.4 15, 24.2 15.2 Z"
            fill="currentColor"
            fillOpacity="0.32"
            stroke="currentColor"
            className="text-amber-400"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <g stroke="currentColor" className="text-amber-400" strokeWidth="2.3" strokeLinecap="round">
            <path d="M24 6.8 L24.2 11.2" />
            <path d="M24 36.8 L23.8 41.2" />
            <path d="M7 24 L11.4 24.2" />
            <path d="M36.8 24 L41.2 23.8" />
            <path d="M12.2 12.2 L15.4 15.2" />
            <path d="M32.8 32.6 L36 35.8" />
            <path d="M35.8 12.2 L32.6 15.4" />
            <path d="M15.4 32.8 L12 36" />
          </g>
        </svg>
      );

    case "cloud":
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden>
          <path
            d="M14.5 34.5 C9.8 34.5, 7.2 31.2, 7.6 27.2 C8 23.5, 11 21.4, 14.2 21.6 C15.4 15.8, 20.5 12.4, 26.2 13.2 C31.4 13.9, 34.6 17.8, 35 22.4 C38.5 22.6, 41 25.4, 40.6 29 C40.2 32.6, 37.2 34.6, 33.4 34.5 Z"
            fill="currentColor"
            fillOpacity="0.24"
            stroke="currentColor"
            className="text-cyan-400"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="20.4" cy="25.6" r="1.2" fill="currentColor" className="text-zinc-300" />
          <circle cx="27.6" cy="25.6" r="1.2" fill="currentColor" className="text-zinc-300" />
          <path
            d="M21.8 28.4 C23.2 29.8, 24.8 29.8, 26.2 28.4"
            stroke="currentColor"
            className="text-zinc-300"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );

    case "tulip":
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden>
          <path
            d="M24 26.5 C23.6 32.5, 24.2 37, 24 41"
            stroke="currentColor"
            className="text-emerald-400"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M23.8 36.5 C18.5 35.5, 15.5 32.5, 16.2 29.5 C19.8 30.2, 22.4 32.8, 23.8 36.5 Z"
            fill="currentColor"
            fillOpacity="0.3"
            stroke="currentColor"
            className="text-emerald-400"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M15.5 14 C15.2 22.5, 18.8 27, 24 27 C29.2 27, 32.8 22.5, 32.5 14 L27.6 18.2 L24 11.5 L20.4 18.2 Z"
            fill="currentColor"
            fillOpacity="0.32"
            stroke="currentColor"
            className="text-rose-400"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
}
