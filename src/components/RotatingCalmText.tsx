"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { EASE_PEACE } from "@/lib/motion";

interface RotatingCalmTextProps {
  phrases: readonly string[];
  intervalMs?: number;
  loop?: boolean;
  className?: string;
}

/**
 * Unhurried, zero-jitter crossfading text for multi-second local AI / audio
 * waits. Cycles softly every ~3.2s, respects prefers-reduced-motion, and cleans
 * up its timer immediately on unmount.
 */
export function RotatingCalmText({
  phrases,
  intervalMs = 3200,
  loop = true,
  className = "",
}: RotatingCalmTextProps) {
  const prefersReducedMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  const phraseKey = phrases.join("\0");
  const phraseCount = phrases.length;

  useEffect(() => {
    setIndex(0);
    if (phraseCount <= 1) return;
    const id = window.setInterval(() => {
      setIndex((curr) => {
        if (curr + 1 >= phraseCount) {
          return loop ? 0 : curr;
        }
        return curr + 1;
      });
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [phraseKey, phraseCount, intervalMs, loop]);

  const text = phrases[index] ?? phrases[0] ?? "";

  return (
    <span aria-live="polite" className={`inline-block ${className}`}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={`${index}-${text}`}
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
          transition={{ duration: prefersReducedMotion ? 0.16 : 0.42, ease: EASE_PEACE }}
          className="inline-block"
        >
          {text}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
