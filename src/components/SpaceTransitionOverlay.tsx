"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  formatPartnerLabels,
  type AppSpace,
  type PersonalNames,
} from "@/lib/appSpace";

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
          {/* Ambient atmospheric glow blooms */}
          <motion.div
            aria-hidden
            initial={{ scale: 0.82, opacity: 0 }}
            animate={{ scale: 1.08, opacity: 1 }}
            exit={{ scale: 1.18, opacity: 0 }}
            transition={{ duration: 0.82, ease: EASE_SILK }}
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
          >
            <div
              style={{
                background:
                  transition.to === "ourselves"
                    ? theme === "dark"
                      ? "radial-gradient(circle, rgba(207,163,151,0.16) 0%, rgba(207,163,151,0.06) 42%, rgba(207,163,151,0) 72%)"
                      : "radial-gradient(circle, rgba(207,163,151,0.32) 0%, rgba(207,163,151,0.12) 42%, rgba(207,163,151,0) 72%)"
                    : theme === "dark"
                      ? "radial-gradient(circle, rgba(223,201,174,0.13) 0%, rgba(223,201,174,0.05) 42%, rgba(223,201,174,0) 72%)"
                      : "radial-gradient(circle, rgba(223,201,174,0.28) 0%, rgba(223,201,174,0.10) 42%, rgba(223,201,174,0) 72%)",
              }}
              className="h-[620px] w-[620px] sm:h-[760px] sm:w-[760px] rounded-full"
            />
          </motion.div>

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
                viewBox="0 0 140 84"
                fill="none"
                className="h-full w-full overflow-visible"
                aria-hidden
              >
                {transition.to === "ourselves" ? (
                  <>
                    {/* Expanding quiet aura behind the overlap */}
                    <motion.circle
                      cx={70}
                      cy={42}
                      r={24}
                      fill="#dfc9ae"
                      initial={{ opacity: 0.22, scale: 0.8 }}
                      animate={{ opacity: 0.08, scale: 1.5 }}
                      transition={{ duration: 0.72, ease: EASE_SILK }}
                      style={{ transformOrigin: "70px 42px" }}
                    />

                    {/* Left circle (warm oat amber) gliding outward from center */}
                    <motion.circle
                      cy={42}
                      r={24}
                      fill="#d9b88c"
                      stroke="#d9b88c"
                      strokeWidth={1.6}
                      initial={{ cx: 70, fillOpacity: 0.14, strokeOpacity: 0.5 }}
                      animate={{ cx: 52, fillOpacity: 0.18, strokeOpacity: 0.9 }}
                      transition={{ duration: 0.62, delay: 0.08, ease: EASE_SILK }}
                    />

                    {/* Right circle (eucalyptus sage) gliding outward from center */}
                    <motion.circle
                      cy={42}
                      r={24}
                      fill="#9db394"
                      stroke="#9db394"
                      strokeWidth={1.6}
                      initial={{ cx: 70, fillOpacity: 0.14, strokeOpacity: 0.5 }}
                      animate={{ cx: 88, fillOpacity: 0.2, strokeOpacity: 0.92 }}
                      transition={{ duration: 0.62, delay: 0.08, ease: EASE_SILK }}
                    />

                    {/* Left & right presence dots parting cleanly */}
                    <motion.circle
                      cy={42}
                      r={4.2}
                      fill="#edd9be"
                      initial={{ cx: 70, opacity: 0.9 }}
                      animate={{ cx: 48, opacity: 0.95 }}
                      transition={{ duration: 0.62, delay: 0.08, ease: EASE_SILK }}
                    />
                    <motion.circle
                      cy={42}
                      r={4.2}
                      fill="#c4d6bc"
                      initial={{ cx: 70, opacity: 0.9 }}
                      animate={{ cx: 92, opacity: 0.95 }}
                      transition={{ duration: 0.62, delay: 0.08, ease: EASE_SILK }}
                    />
                  </>
                ) : (
                  <>
                    {/* Soft ripple halo as the two circles merge back into one grounded center */}
                    <motion.circle
                      cx={70}
                      cy={42}
                      r={24}
                      stroke="currentColor"
                      strokeWidth={1.2}
                      className="text-zinc-300"
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: [0, 0.35, 0], scale: [0.95, 1.48] }}
                      transition={{ duration: 0.68, delay: 0.28, ease: "easeOut" }}
                      style={{ transformOrigin: "70px 42px" }}
                    />

                    {/* Left circle gliding home to center */}
                    <motion.circle
                      cy={42}
                      r={24}
                      fill="#d9b88c"
                      stroke="#d9b88c"
                      strokeWidth={1.5}
                      initial={{ cx: 52, fillOpacity: 0.16, strokeOpacity: 0.85 }}
                      animate={{ cx: 70, fillOpacity: 0.06, strokeOpacity: 0.25 }}
                      transition={{ duration: 0.58, delay: 0.06, ease: EASE_SILK }}
                    />

                    {/* Right circle gliding home to center */}
                    <motion.circle
                      cy={42}
                      r={24}
                      fill="#9db394"
                      stroke="#9db394"
                      strokeWidth={1.5}
                      initial={{ cx: 88, fillOpacity: 0.16, strokeOpacity: 0.85 }}
                      animate={{ cx: 70, fillOpacity: 0.06, strokeOpacity: 0.25 }}
                      transition={{ duration: 0.58, delay: 0.06, ease: EASE_SILK }}
                    />

                    {/* Unified quiet center ring & presence dot */}
                    <motion.circle
                      cx={70}
                      cy={42}
                      r={24}
                      fill="currentColor"
                      fillOpacity={0.05}
                      stroke="currentColor"
                      strokeWidth={1.6}
                      className="text-zinc-200"
                      initial={{ opacity: 0, scale: 0.92 }}
                      animate={{ opacity: 0.85, scale: 1 }}
                      transition={{ duration: 0.45, delay: 0.26, ease: EASE_SILK }}
                      style={{ transformOrigin: "70px 42px" }}
                    />
                    <motion.circle
                      cy={42}
                      r={5}
                      fill="currentColor"
                      className="text-zinc-100"
                      initial={{ cx: 52, opacity: 0.7 }}
                      animate={{ cx: 70, opacity: 0.95 }}
                      transition={{ duration: 0.56, delay: 0.06, ease: EASE_SILK }}
                    />
                    <motion.circle
                      cy={42}
                      r={5}
                      fill="currentColor"
                      className="text-zinc-100"
                      initial={{ cx: 88, opacity: 0.7 }}
                      animate={{ cx: 70, opacity: 0 }}
                      transition={{ duration: 0.52, delay: 0.06, ease: EASE_SILK }}
                    />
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
