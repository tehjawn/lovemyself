"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  formatPartnerLabels,
  type AppSpace,
  type PersonalNames,
} from "@/lib/appSpace";
import { radialGlow } from "@/lib/glow";

export interface SpaceTransitionState {
  id: number;
  to: AppSpace;
}

const EASE_SILK = [0.22, 1, 0.36, 1] as const;

/**
 * Full-screen atmospheric space transition between LoveMyself (single centered dot)
 * and LoveOurselves (two overlapping interdependent Venn circles).
 * - LoveMyself -> LoveOurselves: one calm orb splits gently into two overlapping circles
 * - LoveOurselves -> LoveMyself: two overlapping circles glide inward and settle into one
 */
export function SpaceTransitionOverlay({
  transition,
  names,
  theme,
}: {
  transition: SpaceTransitionState | null;
  names: PersonalNames;
  theme: "dark" | "light";
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return null;

  const labels = formatPartnerLabels(names);

  return createPortal(
    <AnimatePresence>
      {transition && (
        <motion.div
          key={transition.id}
          aria-live="polite"
          role="status"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3, ease: EASE_SILK }}
          className="fixed inset-0 z-[120] flex items-center justify-center overflow-hidden bg-[var(--bg-obsidian)]/92 backdrop-blur-2xl"
        >
          {/* Full-bleed atmospheric glow bloom (closest-side so edges never clip) */}
          <motion.div
            aria-hidden
            initial={{ scale: 0.88, opacity: 0 }}
            animate={{ scale: 1.04, opacity: 1 }}
            exit={{ scale: 1.1, opacity: 0 }}
            transition={{ duration: 0.82, ease: EASE_SILK }}
            style={{
              background:
                transition.to === "ourselves"
                  ? radialGlow("207,163,151", theme === "dark" ? 0.16 : 0.30)
                  : radialGlow("223,201,174", theme === "dark" ? 0.14 : 0.26),
            }}
            className="pointer-events-none absolute inset-0"
          />

          {/* Centered Morphing Emblem + Soft Serif Nameplate */}
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 1.04, y: -4 }}
            transition={{ duration: 0.36, ease: EASE_SILK }}
            className="relative z-10 flex flex-col items-center text-center space-y-5 px-6"
          >
            <div className="relative flex h-28 w-44 items-center justify-center">
              <svg
                viewBox="0 0 76 64"
                fill="none"
                className="h-full w-full overflow-visible"
                aria-hidden
              >
                <defs>
                  <clipPath id="space-morph-lt">
                    <path d="M 4 34 C 14 34 18 12.5 27.5 12.5 C 37 12.5 41 34 51 34 Z" />
                  </clipPath>
                  <clipPath id="space-morph-lb">
                    <path d="M 4 37 C 14 37 18 53 27.5 53 C 37 53 41 37 51 37 Z" />
                  </clipPath>
                  <mask id="space-morph-stream">
                    <rect x="0" y="0" width="76" height="64" fill="white" />
                    <path
                      d="M 2 42.6 Q 20 39.4 38 42.6 T 74 42.6"
                      stroke="black"
                      strokeWidth="3.1"
                      strokeLinecap="round"
                      fill="none"
                    />
                  </mask>
                </defs>

                {transition.to === "ourselves" ? (
                  <>
                    {/* Left wavelength (warm oat sand) gliding gently outward from center */}
                    <motion.g
                      initial={{ x: 10.5, opacity: 0.7 }}
                      animate={{ x: 0, opacity: 1 }}
                      transition={{ duration: 0.64, delay: 0.06, ease: EASE_SILK }}
                    >
                      <path
                        d="M 4 34 C 14 34 18 12.5 27.5 12.5 C 37 12.5 41 34 51 34 Z"
                        fill="var(--brand-sand, #ddbb88)"
                        fillOpacity="0.92"
                      />
                      <path
                        d="M 4 37 C 14 37 18 53 27.5 53 C 37 53 41 37 51 37 Z"
                        fill="var(--brand-sand-mirror, #8a7252)"
                        mask="url(#space-morph-stream)"
                      />
                    </motion.g>

                    {/* Right wavelength (eucalyptus sage) gliding gently outward from center */}
                    <motion.g
                      initial={{ x: -10.5, opacity: 0.9 }}
                      animate={{ x: 0, opacity: 1 }}
                      transition={{ duration: 0.64, delay: 0.06, ease: EASE_SILK }}
                    >
                      <path
                        d="M 25 34 C 35 34 39 12.5 48.5 12.5 C 58 12.5 62 34 72 34 Z"
                        fill="var(--brand-sage, #9db8a0)"
                        fillOpacity="0.92"
                      />
                      <path
                        d="M 25 37 C 35 37 39 53 48.5 53 C 58 53 62 37 72 37 Z"
                        fill="var(--brand-sage-mirror, #586c5c)"
                        mask="url(#space-morph-stream)"
                      />
                    </motion.g>

                    {/* Radiant shared Venn overlap blooming cleanly in the center */}
                    <motion.g
                      initial={{ opacity: 0, scale: 0.92 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.45, delay: 0.24, ease: EASE_SILK }}
                      style={{ transformOrigin: "38px 34px" }}
                    >
                      <path
                        clipPath="url(#space-morph-lt)"
                        d="M 25 34 C 35 34 39 12.5 48.5 12.5 C 58 12.5 62 34 72 34 Z"
                        fill="var(--brand-lens, #f3eadb)"
                      />
                      <path
                        clipPath="url(#space-morph-lb)"
                        d="M 25 37 C 35 37 39 53 48.5 53 C 58 53 62 37 72 37 Z"
                        fill="var(--brand-lens-mirror, #b2a899)"
                        mask="url(#space-morph-stream)"
                      />
                    </motion.g>
                  </>
                ) : (
                  <>
                    {/* Left wave gliding home to center and softening into the unified sage wave */}
                    <motion.g
                      initial={{ x: 0, opacity: 0.9 }}
                      animate={{ x: 10.5, opacity: 0 }}
                      transition={{ duration: 0.56, delay: 0.05, ease: EASE_SILK }}
                    >
                      <path
                        d="M 4 34 C 14 34 18 12.5 27.5 12.5 C 37 12.5 41 34 51 34 Z"
                        fill="var(--brand-sand, #ddbb88)"
                      />
                      <path
                        d="M 4 37 C 14 37 18 53 27.5 53 C 37 53 41 37 51 37 Z"
                        fill="var(--brand-sand-mirror, #8a7252)"
                        mask="url(#space-morph-stream)"
                      />
                    </motion.g>

                    {/* Right sage wave gliding smoothly into the centered solo Gentle Stream Cut */}
                    <motion.g
                      initial={{ x: 0, opacity: 0.92 }}
                      animate={{ x: -10.5, opacity: 1 }}
                      transition={{ duration: 0.58, delay: 0.05, ease: EASE_SILK }}
                    >
                      <path
                        d="M 25 34 C 35 34 39 12.5 48.5 12.5 C 58 12.5 62 34 72 34 Z"
                        fill="var(--brand-sage, #9db8a0)"
                      />
                      <path
                        d="M 25 37 C 35 37 39 53 48.5 53 C 58 53 62 37 72 37 Z"
                        fill="var(--brand-sage-mirror, #586c5c)"
                        mask="url(#space-morph-stream)"
                      />
                    </motion.g>
                  </>
                )}
              </svg>
            </div>

            <div className="space-y-1.5">
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.42, delay: 0.16, ease: EASE_SILK }}
                className="font-serif-soft text-3xl sm:text-4xl text-zinc-50 tracking-tight"
              >
                {transition.to === "ourselves" ? "LoveOurselves" : "LoveMyself"}
              </motion.div>
              <motion.div
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.42, delay: 0.24, ease: EASE_SILK }}
                className="text-xs text-zinc-400"
              >
                {transition.to === "ourselves"
                  ? labels.pairTitle
                  : names.myName
                    ? `${names.myName}'s quiet space`
                    : "Your quiet space"}
              </motion.div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
