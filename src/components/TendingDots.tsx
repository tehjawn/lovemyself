"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { Sprout } from "lucide-react";

export const QUIET_DAYS_THRESHOLD = 14;

export interface TendingSummary {
  filledDots: number; // 0..5
  isDeeplyLived: boolean;
  isQuietLately: boolean;
  isUntended: boolean;
  label: string;
}

function daysSince(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return null;
  return Math.max(0, Math.floor((Date.now() - ts) / (24 * 60 * 60 * 1000)));
}

function formatRecencyPhrase(iso: string | null | undefined): string {
  const days = daysSince(iso);
  if (days === null) return "";
  if (days === 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  if (days < 14) return "last week";
  if (days < 30) return "a few weeks ago";
  return "a while back";
}

/**
 * Translates raw tending counts and timestamps into calm, numberless human states.
 * Never shows harsh scores or streak warnings.
 */
export function describeTending(
  count: number,
  lastTendedAt: string | null | undefined,
  createdAt?: string | null
): TendingSummary {
  const safeCount = Math.max(0, count || 0);
  const filledDots = Math.min(5, safeCount);
  const isDeeplyLived = safeCount >= 5;
  const isUntended = safeCount === 0;

  const daysTended = daysSince(lastTendedAt);
  const daysCreated = daysSince(createdAt);
  const isQuietLately = isUntended
    ? daysCreated === null || daysCreated >= 0
    : daysTended !== null && daysTended >= QUIET_DAYS_THRESHOLD;

  const recency = formatRecencyPhrase(lastTendedAt);
  let label: string;
  if (safeCount === 0) {
    label =
      daysCreated !== null && daysCreated >= QUIET_DAYS_THRESHOLD
        ? "Sitting quietly - ready for a little love"
        : "Not tended yet - tap when you live this";
  } else if (safeCount === 1) {
    label = recency ? `Tended once · ${recency}` : "Tended once";
  } else if (safeCount <= 3) {
    label = recency ? `Returning to this · ${recency}` : "Returning to this";
  } else if (safeCount === 4) {
    label = recency ? `Taking root · ${recency}` : "Taking root";
  } else {
    label = recency ? `Deeply lived · ${recency}` : "Deeply lived";
  }

  return {
    filledDots,
    isDeeplyLived,
    isQuietLately,
    isUntended,
    label,
  };
}

/**
 * Minimal, numberless 5-dot tending indicator with an optional 1-tap sprout button.
 */
export const TendingDots = React.memo(function TendingDots({
  count,
  lastTendedAt,
  createdAt,
  onTend,
  tendLabel = "Lived this",
  compact = false,
}: {
  count: number;
  lastTendedAt?: string | null;
  createdAt?: string | null;
  onTend?: () => void;
  tendLabel?: string;
  compact?: boolean;
}) {
  const [justTended, setJustTended] = useState(false);
  const info = describeTending(count, lastTendedAt, createdAt);
  const daysTended = daysSince(lastTendedAt);
  const isRestingAfterUse =
    !info.isUntended && daysTended !== null && daysTended >= QUIET_DAYS_THRESHOLD;

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!onTend) return;
    setJustTended(true);
    onTend();
    setTimeout(() => setJustTended(false), 680);
  };

  return (
    <div
      className="inline-flex items-center gap-2"
      title={info.label}
      aria-label={info.label}
    >
      {/* 5 soft organic dots - zero concrete numbers */}
      <span
        className={`relative inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 ${
          info.isDeeplyLived ? "bg-emerald-500/[0.08]" : ""
        }`}
      >
        {[0, 1, 2, 3, 4].map((idx) => {
          const filled = idx < info.filledDots;
          const isNewestDot = justTended && idx === Math.min(4, Math.max(0, info.filledDots - 1));
          return (
            <motion.span
              key={idx}
              animate={
                isNewestDot
                  ? { scale: [1, 1.55, 1] }
                  : { scale: 1 }
              }
              transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
              className={`rounded-full transition-colors duration-300 ${
                compact ? "h-1.5 w-1.5" : "h-[6.5px] w-[6.5px]"
              } ${
                filled
                  ? isRestingAfterUse
                    ? "bg-amber-300/65"
                    : info.isDeeplyLived
                      ? "bg-emerald-300"
                      : "bg-emerald-300/80"
                  : "bg-[var(--border-strong)] opacity-45"
              }`}
            />
          );
        })}
      </span>

      {onTend && (
        <button
          type="button"
          onClick={handleClick}
          title={`${tendLabel} (${info.label})`}
          aria-label={tendLabel}
          className={`inline-flex items-center gap-1 rounded-full border transition cursor-pointer ${
            compact ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-[11px]"
          } ${
            justTended
              ? "border-emerald-400/50 bg-emerald-500/18 text-emerald-200"
              : "border-transparent bg-white/[0.03] text-zinc-400 hover:border-emerald-400/30 hover:bg-emerald-500/[0.1] hover:text-emerald-200"
          }`}
        >
          <Sprout
            className={`h-3 w-3 transition-transform duration-300 ${
              justTended ? "scale-125 text-emerald-300" : ""
            }`}
          />
          {!compact && <span>{justTended ? "Tended" : tendLabel}</span>}
        </button>
      )}
    </div>
  );
});
