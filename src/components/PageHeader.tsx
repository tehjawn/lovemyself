"use client";

import React from "react";

/**
 * Shared header interactable styles so buttons, segmented switchers,
 * and icon utilities across every standard room share a consistent
 * 36px (h-9) rhythm and bottom baseline.
 */
export const HEADER_PRIMARY_ACTION_CLASS =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white px-4 text-xs font-medium transition cursor-pointer shrink-0 whitespace-nowrap";

export const HEADER_SECONDARY_ACTION_CLASS =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/[0.03] hover:bg-white/[0.07] text-zinc-200 px-3.5 text-xs font-medium transition cursor-pointer shrink-0 whitespace-nowrap";

export const HEADER_SUBTLE_ACTION_CLASS =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.06] hover:border-[var(--border-strong)] text-zinc-400 hover:text-zinc-100 px-3.5 text-xs transition cursor-pointer shrink-0 whitespace-nowrap";

export const HEADER_ICON_ACTION_CLASS =
  "inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.06] hover:border-[var(--border-strong)] text-zinc-400 hover:text-zinc-100 transition cursor-pointer shrink-0";

export const HEADER_SEGMENTED_GROUP_CLASS =
  "inline-flex h-9 items-center gap-0.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] p-1 text-xs shrink-0";

export const HEADER_SEGMENTED_TAB_BASE_CLASS =
  "relative inline-flex h-7 items-center justify-center rounded-full px-3 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer";

export interface PageHeaderProps {
  /** Small uppercase room label above the H1 (e.g. "Practice", "Notes", "Journey"). */
  eyebrow?: React.ReactNode;
  /** Primary page title rendered in the editorial serif scale. */
  title: React.ReactNode;
  /** Quiet one-line description below the title. */
  subtitle?: React.ReactNode;
  /** Right-aligned header actions (CTAs, segmented switchers, search, or toggles). */
  actions?: React.ReactNode;
  /**
   * Optional compact left-side element rendered on mobile (< sm) when
   * `hideTitleOnMobile` is true (because the sticky mobile bar already displays the room title).
   */
  mobileSummary?: React.ReactNode;
  /**
   * Hide the desktop eyebrow/title/subtitle block on mobile (< sm) so the mobile
   * sticky header is not duplicated. Defaults to false.
   */
  hideTitleOnMobile?: boolean;
  /**
   * Stack actions onto their own row on mobile (good for segmented switchers or search inputs).
   * Defaults to false (single compact row when paired with `mobileSummary`).
   */
  stackActionsOnMobile?: boolean;
  /** Hide the entire header below sm (used when mobile renders a custom inline toolbar). */
  desktopOnly?: boolean;
  /** Show the quiet bottom hairline divider. Defaults to true. */
  divider?: boolean;
  /** Optional quiet status pill above the eyebrow (e.g. DraftRestoredPill). */
  topSlot?: React.ReactNode;
  /** Optional quiet strip below the subtitle (e.g. journey milestone summary). */
  bottomSlot?: React.ReactNode;
  className?: string;
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
  mobileSummary,
  hideTitleOnMobile = false,
  stackActionsOnMobile = false,
  desktopOnly: desktopOnlyProp = false,
  divider = true,
  topSlot,
  bottomSlot,
  className = "",
}: PageHeaderProps) {
  const desktopOnly = desktopOnlyProp || (hideTitleOnMobile && !mobileSummary && !actions);

  const layoutClass = desktopOnly
    ? "hidden sm:flex sm:items-end justify-between gap-4 sm:gap-6"
    : stackActionsOnMobile
      ? "flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-6"
      : "flex items-center sm:items-end justify-between gap-3 sm:gap-6";

  const dividerClass = divider
    ? hideTitleOnMobile
      ? "sm:border-b sm:border-[var(--border-subtle)] sm:pb-6"
      : "border-b border-[var(--border-subtle)] pb-4 sm:pb-6"
    : "";

  return (
    <header className={`${layoutClass} ${dividerClass} ${className}`.trim()}>
      <div className="min-w-0 flex-1">
        {hideTitleOnMobile && mobileSummary && (
          <div className="sm:hidden min-w-0">{mobileSummary}</div>
        )}

        <div className={`${hideTitleOnMobile ? "hidden sm:block" : "block"} space-y-1.5 min-w-0`}>
          {topSlot}
          {eyebrow && (
            <div className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.16em] text-zinc-500">
              {eyebrow}
            </div>
          )}
          <h1 className="font-serif-soft font-medium text-[1.875rem] sm:text-[2.375rem] tracking-[-0.015em] text-zinc-50 leading-[1.12]">
            {title}
          </h1>
          {subtitle && (
            <p className="text-[14.5px] sm:text-[15px] text-zinc-400 leading-[1.55] max-w-xl">
              {subtitle}
            </p>
          )}
          {bottomSlot}
        </div>
      </div>

      {actions && (
        <div
          className={`flex items-center gap-2 shrink-0 ${
            stackActionsOnMobile ? "w-full sm:w-auto" : ""
          }`}
        >
          {actions}
        </div>
      )}
    </header>
  );
}
