"use client";

/**
 * Shared motion tokens for LoveMyself & LoveOurselves.
 * Designed around "no rush", "good things take time", and "inner peace":
 * long, serene deceleration curves and critically damped springs (zero bounce)
 * tuned for 60/120fps GPU transforms.
 */
export const EASE_SILK = [0.22, 1, 0.36, 1] as const;
export const EASE_PEACE = [0.16, 1, 0.3, 1] as const;

export const SPRING_PILL = {
  type: "spring" as const,
  stiffness: 250,
  damping: 32,
  mass: 0.95,
};

export const SPRING_INDICATOR = {
  type: "spring" as const,
  stiffness: 270,
  damping: 34,
  mass: 0.9,
};

export const SPRING_GENTLE = {
  type: "spring" as const,
  stiffness: 205,
  damping: 30,
  mass: 1.0,
};

export const TRANSITION_PAGE = {
  duration: 0.44,
  ease: EASE_PEACE,
};

export const TRANSITION_TAB = {
  duration: 0.34,
  ease: EASE_SILK,
};

export const TRANSITION_POPOVER = {
  duration: 0.28,
  ease: EASE_SILK,
};

export const TRANSITION_MODAL = {
  duration: 0.36,
  ease: EASE_PEACE,
};

export const TRANSITION_BACKDROP = {
  duration: 0.32,
  ease: EASE_SILK,
};

export const TRANSITION_CARD = {
  duration: 0.38,
  ease: EASE_SILK,
};

export const TRANSITION_TOOLTIP = {
  duration: 0.22,
  ease: EASE_SILK,
};
