"use client";

/**
 * Shared motion tokens for LoveMyself & LoveOurselves.
 * Calm, tactile deceleration curves (zero harsh bounce) tuned for 60/120fps GPU transforms.
 */
export const EASE_SILK = [0.22, 1, 0.36, 1] as const;

export const SPRING_PILL = {
  type: "spring" as const,
  stiffness: 410,
  damping: 34,
  mass: 0.72,
};

export const SPRING_INDICATOR = {
  type: "spring" as const,
  stiffness: 460,
  damping: 36,
  mass: 0.65,
};

export const TRANSITION_PAGE = {
  duration: 0.28,
  ease: EASE_SILK,
};

export const TRANSITION_TAB = {
  duration: 0.22,
  ease: EASE_SILK,
};

export const TRANSITION_POPOVER = {
  duration: 0.18,
  ease: EASE_SILK,
};
