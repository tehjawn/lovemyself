"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

const MIN_VISIBLE_MS = 560;
const FADE_OUT_MS = 340;

/**
 * SSR-rendered initial loading curtain that prevents first-paint hydration flickers.
 * Renders immediately from frame 0 with pure CSS animations (calm breathing core +
 * subtly energetic counter-rotating orbital arcs), holds for >= 0.4s, then lifts away.
 */
export function InitialLaunchSplash() {
  const pathname = usePathname();
  const [phase, setPhase] = useState<"visible" | "exiting" | "done">("visible");

  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const holdMs = prefersReduced ? 420 : MIN_VISIBLE_MS;
    const exitMs = prefersReduced ? 180 : FADE_OUT_MS;

    const exitTimer = setTimeout(() => {
      setPhase("exiting");
    }, holdMs);

    const doneTimer = setTimeout(() => {
      setPhase("done");
    }, holdMs + exitMs);

    return () => {
      clearTimeout(exitTimer);
      clearTimeout(doneTimer);
    };
  }, []);

  if (phase === "done") return null;

  const isOurselves = pathname.startsWith("/us");
  const exiting = phase === "exiting";

  return (
    <div
      role="status"
      aria-label="Loading LoveMyself"
      aria-live="polite"
      data-launch-splash={phase}
      className={`fixed inset-0 z-[150] flex items-center justify-center bg-[var(--bg-obsidian)] transition-[opacity,transform] duration-[340ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
        exiting
          ? "opacity-0 scale-[1.025] pointer-events-none"
          : "opacity-100 scale-100"
      }`}
    >
      {/* Zero-blur-filter pure radial gradient atmospheric glow */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
      >
        <div
          style={{
            background: isOurselves
              ? "radial-gradient(circle, rgba(207,163,151,0.22) 0%, rgba(207,163,151,0.08) 40%, rgba(207,163,151,0) 70%)"
              : "radial-gradient(circle, rgba(223,201,174,0.18) 0%, rgba(223,201,174,0.06) 40%, rgba(223,201,174,0) 70%)",
          }}
          className="launch-halo h-[440px] w-[440px] sm:h-[540px] sm:w-[540px] rounded-full"
        />
      </div>

      {/* Centered Emblem: calm core + energetic counter-rotating orbital arcs */}
      <div className="relative z-10 flex flex-col items-center gap-4">
        <div className="relative h-24 w-24 flex items-center justify-center">
          <svg
            viewBox="0 0 96 96"
            fill="none"
            className="h-24 w-24 overflow-visible"
            aria-hidden
          >
            {/* Whisper-quiet hairline guide ring */}
            <circle
              cx="48"
              cy="48"
              r="34"
              stroke="currentColor"
              strokeWidth="1"
              className="text-zinc-500/20"
            />

            {/* Outer kinetic arc + bright spark dot (warm oat sand, clockwise) */}
            <g className="launch-orbit-outer">
              <path
                d="M 48 14 A 34 34 0 0 1 80.3 37.5"
                stroke="#d9b88c"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeOpacity="0.92"
              />
              <path
                d="M 48 82 A 34 34 0 0 1 20.5 68"
                stroke="#d9b88c"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeOpacity="0.35"
              />
              <circle cx="80.3" cy="37.5" r="2.7" fill="#f0dec6" />
            </g>

            {/* Inner soothing counter-rotating arc + sage spark (eucalyptus, counter-clockwise) */}
            <g className="launch-orbit-inner">
              <path
                d="M 48 24 A 24 24 0 0 1 71.2 54.2"
                stroke="#9db394"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeOpacity="0.88"
              />
              <path
                d="M 48 72 A 24 24 0 0 1 24.8 41.8"
                stroke="#9db394"
                strokeWidth="1.25"
                strokeLinecap="round"
                strokeOpacity="0.32"
              />
              <circle cx="48" cy="24" r="2.3" fill="#c7dac0" />
            </g>

            {/* Calm breathing center presence */}
            <g className="launch-core-dot">
              <circle
                cx="48"
                cy="48"
                r="10"
                fill="currentColor"
                fillOpacity="0.09"
                className="text-zinc-200"
              />
              <circle
                cx="48"
                cy="48"
                r="4.4"
                fill="currentColor"
                className="text-zinc-100"
              />
            </g>
          </svg>
        </div>

        <span className="font-serif-soft text-lg tracking-tight text-zinc-200/90">
          {isOurselves ? "LoveOurselves" : "LoveMyself"}
        </span>
      </div>
    </div>
  );
}
