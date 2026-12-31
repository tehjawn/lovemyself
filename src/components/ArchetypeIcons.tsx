"use client";

import React from "react";

export type SoloArchetypeSlug =
  | "calm-connector"
  | "self-aware-responder"
  | "growing-anchor"
  | "thoughtful-peacekeeper"
  | "deeply-attuned"
  | "careful-defender"
  | "guarded-protector";

export type CouplesArchetypeSlug =
  | "rooted-interdependent"
  | "warm-growing-together"
  | "finding-shared-rhythm"
  | "gentle-rebuilding-season";

export type ArchetypeSlug = SoloArchetypeSlug | CouplesArchetypeSlug;

const NAME_TO_SLUG: Record<string, ArchetypeSlug> = {
  "calm connector": "calm-connector",
  "self-aware responder": "self-aware-responder",
  "growing anchor": "growing-anchor",
  "thoughtful peacekeeper": "thoughtful-peacekeeper",
  "deeply attuned": "deeply-attuned",
  "careful defender": "careful-defender",
  "guarded protector": "guarded-protector",
  "rooted & interdependent": "rooted-interdependent",
  "warm & growing together": "warm-growing-together",
  "finding your shared rhythm": "finding-shared-rhythm",
  "gentle rebuilding season": "gentle-rebuilding-season",
};

export function resolveArchetypeSlug(nameOrSlug: string | null | undefined): ArchetypeSlug {
  if (!nameOrSlug) return "self-aware-responder";
  const key = nameOrSlug.trim().toLowerCase();
  if (key in NAME_TO_SLUG) return NAME_TO_SLUG[key];
  const validSlugs = new Set<string>(Object.values(NAME_TO_SLUG));
  if (validSlugs.has(key)) return key as ArchetypeSlug;
  return "self-aware-responder";
}

/**
 * Minimal, flat, theme-adaptive geometric-organic icons for every
 * LoveMyself reflection archetype and LoveOurselves couples archetype.
 * Uses pure flat fills with opacity layering on `currentColor` so every
 * icon stays calm and crisp across all 8 elemental Light/Dark themes.
 */
export function ArchetypeIcon({
  name,
  className = "h-5 w-5",
}: {
  name: string | null | undefined;
  className?: string;
}) {
  const slug = resolveArchetypeSlug(name);

  switch (slug) {
    /* 1. Calm Connector: Two overlapping balanced circles + radiant center lens over steady ground */
    case "calm-connector":
      return (
        <svg viewBox="0 0 32 32" fill="none" className={`${className} shrink-0`} aria-hidden>
          <circle cx="11.8" cy="14.2" r="6.8" fill="currentColor" fillOpacity="0.34" />
          <circle cx="20.2" cy="14.2" r="6.8" fill="currentColor" fillOpacity="0.34" />
          <path
            d="M 16 8.85 A 6.8 6.8 0 0 1 16 19.55 A 6.8 6.8 0 0 1 16 8.85 Z"
            fill="currentColor"
          />
          <rect x="7" y="23.6" width="18" height="2.6" rx="1.3" fill="currentColor" fillOpacity="0.82" />
        </svg>
      );

    /* 2. Self-Aware Responder: Calm horizon dome with clear reflection & stillness core */
    case "self-aware-responder":
      return (
        <svg viewBox="0 0 32 32" fill="none" className={`${className} shrink-0`} aria-hidden>
          <path
            d="M 6 15.8 A 10 10 0 0 1 26 15.8 Z"
            fill="currentColor"
            fillOpacity="0.92"
          />
          <path
            d="M 8 18.6 C 10.6 23.8 21.4 23.8 24 18.6 Z"
            fill="currentColor"
            fillOpacity="0.38"
          />
          <rect x="11.5" y="25" width="9" height="2.1" rx="1.05" fill="currentColor" fillOpacity="0.32" />
        </svg>
      );

    /* 3. Growing Anchor: Balanced two-leaf sprout rising cleanly from a solid grounded stone */
    case "growing-anchor":
      return (
        <svg viewBox="0 0 32 32" fill="none" className={`${className} shrink-0`} aria-hidden>
          <path
            d="M 6.5 26.2 A 9.5 7.2 0 0 1 25.5 26.2 Z"
            fill="currentColor"
            fillOpacity="0.38"
          />
          <rect x="15" y="12.2" width="2" height="9.4" rx="1" fill="currentColor" fillOpacity="0.88" />
          <path
            d="M 15.6 14.8 C 15.6 9.6 10.8 6.8 6.8 7.8 C 7.6 12.2 11.2 15 15.6 14.8 Z"
            fill="currentColor"
          />
          <path
            d="M 16.4 13.6 C 16.4 8.4 21.2 5.6 25.2 6.6 C 24.4 11 20.8 13.8 16.4 13.6 Z"
            fill="currentColor"
            fillOpacity="0.68"
          />
        </svg>
      );

    /* 4. Thoughtful Peacekeeper: Three smooth stacked river stones in quiet equilibrium */
    case "thoughtful-peacekeeper":
      return (
        <svg viewBox="0 0 32 32" fill="none" className={`${className} shrink-0`} aria-hidden>
          <rect x="6" y="20.4" width="20" height="5.6" rx="2.8" fill="currentColor" fillOpacity="0.36" />
          <rect x="9" y="13.4" width="14" height="5.2" rx="2.6" fill="currentColor" fillOpacity="0.68" />
          <rect x="12" y="7" width="8" height="4.6" rx="2.3" fill="currentColor" />
        </svg>
      );

    /* 5. Deeply Attuned: Warm central core with radiating flat ripple arcs */
    case "deeply-attuned":
      return (
        <svg viewBox="0 0 32 32" fill="none" className={`${className} shrink-0`} aria-hidden>
          <circle cx="16" cy="16" r="3.8" fill="currentColor" />
          <path
            d="M 10.6 10.6 A 7.6 7.6 0 0 0 10.6 21.4 L 12.3 19.7 A 5.2 5.2 0 0 1 12.3 12.3 Z"
            fill="currentColor"
            fillOpacity="0.64"
          />
          <path
            d="M 21.4 10.6 A 7.6 7.6 0 0 1 21.4 21.4 L 19.7 19.7 A 5.2 5.2 0 0 0 19.7 12.3 Z"
            fill="currentColor"
            fillOpacity="0.64"
          />
          <path
            d="M 7.1 7.6 A 12 12 0 0 0 7.1 24.4 L 8.9 22.6 A 9.5 9.5 0 0 1 8.9 9.4 Z"
            fill="currentColor"
            fillOpacity="0.30"
          />
          <path
            d="M 24.9 7.6 A 12 12 0 0 1 24.9 24.4 L 23.1 22.6 A 9.5 9.5 0 0 0 23.1 9.4 Z"
            fill="currentColor"
            fillOpacity="0.30"
          />
        </svg>
      );

    /* 6. Careful Defender: Soft-cornered flat shield cradling a warm inner core */
    case "careful-defender":
      return (
        <svg viewBox="0 0 32 32" fill="none" className={`${className} shrink-0`} aria-hidden>
          <path
            d="M 16 4.8 L 25.2 8.5 C 25.9 8.8 26.3 9.4 26.3 10.2 L 26.3 15.6 C 26.3 21.4 21.9 25.6 16 27.6 C 10.1 25.6 5.7 21.4 5.7 15.6 L 5.7 10.2 C 5.7 9.4 6.1 8.8 6.8 8.5 Z"
            fill="currentColor"
            fillOpacity="0.34"
          />
          <path
            d="M 16 4.8 L 25.2 8.5 C 25.9 8.8 26.3 9.4 26.3 10.2 L 26.3 12.1 L 16 8.2 L 5.7 12.1 L 5.7 10.2 C 5.7 9.4 6.1 8.8 6.8 8.5 Z"
            fill="currentColor"
            fillOpacity="0.72"
          />
          <circle cx="16" cy="16.4" r="3.9" fill="currentColor" />
        </svg>
      );

    /* 7. Guarded Protector: Quiet sheltering arch enclosing a safe inner orb */
    case "guarded-protector":
      return (
        <svg viewBox="0 0 32 32" fill="none" className={`${className} shrink-0`} aria-hidden>
          <path
            d="M 5.5 22.4 A 10.5 11.4 0 0 1 26.5 22.4 L 22.4 22.4 A 6.4 7.3 0 0 0 9.6 22.4 Z"
            fill="currentColor"
            fillOpacity="0.90"
          />
          <circle cx="16" cy="19.6" r="3.6" fill="currentColor" fillOpacity="0.45" />
          <rect x="7" y="24.8" width="18" height="2.4" rx="1.2" fill="currentColor" fillOpacity="0.34" />
        </svg>
      );

    /* Couples 1. Rooted & Interdependent: Two distinct domes sharing one steady ground */
    case "rooted-interdependent":
      return (
        <svg viewBox="0 0 32 32" fill="none" className={`${className} shrink-0`} aria-hidden>
          <path d="M 5.5 20.5 A 5.5 6.5 0 0 1 16.5 20.5 Z" fill="currentColor" fillOpacity="0.88" />
          <path d="M 15.5 20.5 A 5.5 6.5 0 0 1 26.5 20.5 Z" fill="currentColor" fillOpacity="0.48" />
          <path
            d="M 7.5 23.2 C 11 27 21 27 24.5 23.2 Z"
            fill="currentColor"
            fillOpacity="0.36"
          />
        </svg>
      );

    /* Couples 2. Warm & Growing Together: Twin leaves rising from one shared stem */
    case "warm-growing-together":
      return (
        <svg viewBox="0 0 32 32" fill="none" className={`${className} shrink-0`} aria-hidden>
          <rect x="15" y="13.5" width="2" height="12.5" rx="1" fill="currentColor" fillOpacity="0.45" />
          <path
            d="M 15.5 17.5 C 15.5 10.5 10.2 6.8 6.2 8.2 C 7.2 13.8 10.8 17.6 15.5 17.5 Z"
            fill="currentColor"
          />
          <path
            d="M 16.5 15.8 C 16.5 9.2 21.8 5.8 25.8 7.2 C 24.8 12.6 21.2 16 16.5 15.8 Z"
            fill="currentColor"
            fillOpacity="0.58"
          />
        </svg>
      );

    /* Couples 3. Finding Your Shared Rhythm: Two gentle paired wave crests */
    case "finding-shared-rhythm":
      return (
        <svg viewBox="0 0 32 32" fill="none" className={`${className} shrink-0`} aria-hidden>
          <path
            d="M 4.5 18.8 C 8.5 18.8 9.8 10.5 13.8 10.5 C 17.8 10.5 19.1 18.8 23.1 18.8 Z"
            fill="currentColor"
            fillOpacity="0.46"
          />
          <path
            d="M 9.2 22.8 C 13.2 22.8 14.5 14.5 18.5 14.5 C 22.5 14.5 23.8 22.8 27.8 22.8 Z"
            fill="currentColor"
            fillOpacity="0.90"
          />
        </svg>
      );

    /* Couples 4. Gentle Rebuilding Season: Soft rising sun above two resting stones */
    case "gentle-rebuilding-season":
      return (
        <svg viewBox="0 0 32 32" fill="none" className={`${className} shrink-0`} aria-hidden>
          <path d="M 9 18.5 A 7 7 0 0 1 23 18.5 Z" fill="currentColor" fillOpacity="0.90" />
          <rect x="6" y="21" width="9" height="4.2" rx="2.1" fill="currentColor" fillOpacity="0.42" />
          <rect x="17" y="21" width="9" height="4.2" rx="2.1" fill="currentColor" fillOpacity="0.42" />
        </svg>
      );
  }
}

/**
 * Returns subtle theme-aware foreground + soft tile tones for each archetype
 * so icons feel grounded, calm, and cohesive across every screen.
 */
export function getArchetypeIconToneClass(name: string | null | undefined): string {
  const slug = resolveArchetypeSlug(name);
  switch (slug) {
    case "calm-connector":
    case "self-aware-responder":
    case "rooted-interdependent":
    case "warm-growing-together":
      return "text-emerald-300";
    case "thoughtful-peacekeeper":
    case "deeply-attuned":
    case "careful-defender":
    case "finding-shared-rhythm":
      return "text-amber-300";
    case "guarded-protector":
    case "gentle-rebuilding-season":
      return "text-cyan-300";
    default:
      return "text-zinc-200";
  }
}
