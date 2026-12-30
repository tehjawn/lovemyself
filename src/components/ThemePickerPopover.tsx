"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Moon, Palette, Sun } from "lucide-react";
import { TRANSITION_POPOVER } from "@/lib/motion";
import { sfx } from "@/lib/sfx";
import {
  THEME_GROUPS,
  getThemeIdForMoodAndPolarity,
  getThemeMeta,
  type ThemeId,
  type ThemeMood,
  type ThemePolarity,
} from "@/lib/theme";

function OverlappingSwatches({
  swatches,
  size = "sm",
}: {
  swatches: [string, string, string];
  size?: "sm" | "md";
}) {
  const dim = size === "sm" ? "h-4 w-4" : "h-4.5 w-4.5";
  return (
    <span aria-hidden="true" className="flex shrink-0 items-center -space-x-1">
      {swatches.map((hex, i) => (
        <span
          key={`${hex}-${i}`}
          style={{ backgroundColor: hex }}
          className={`${dim} rounded-full border border-[var(--border-strong)] shadow-xs`}
        />
      ))}
    </span>
  );
}

export function ThemePickerPopover({
  themeId,
  onSelectTheme,
  align = "left",
}: {
  themeId: ThemeId;
  onSelectTheme: (nextId: ThemeId) => void;
  align?: "left" | "right";
}) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [pos, setPos] = useState<{
    top?: number;
    bottom?: number;
    left: number;
  } | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const currentMeta = getThemeMeta(themeId);
  const isDark = currentMeta.polarity === "dark";

  useEffect(() => {
    setMounted(true);
  }, []);

  const updatePosition = useCallback(() => {
    const btn = buttonRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const panelWidth = Math.min(272, window.innerWidth - 24);
    const margin = 12;
    const preferredLeft =
      window.innerWidth < 640
        ? Math.round((window.innerWidth - panelWidth) / 2)
        : align === "right"
          ? rect.right - panelWidth
          : rect.left;
    const left = Math.max(
      margin,
      Math.min(window.innerWidth - panelWidth - margin, preferredLeft)
    );
    const spaceAbove = rect.top;
    const openUpward = spaceAbove > 315;
    if (openUpward) {
      setPos({
        bottom: window.innerHeight - rect.top + 10,
        left,
      });
    } else {
      setPos({
        top: rect.bottom + 10,
        left,
      });
    }
  }, [align]);

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        buttonRef.current?.contains(target) ||
        panelRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, updatePosition]);

  const handleSetPolarity = (nextPolarity: ThemePolarity) => {
    if (nextPolarity === currentMeta.polarity) return;
    sfx.tick(nextPolarity === "light" ? 560 : 480);
    onSelectTheme(getThemeIdForMoodAndPolarity(currentMeta.mood, nextPolarity));
  };

  const handleSetElement = (nextMood: ThemeMood) => {
    const nextId = getThemeIdForMoodAndPolarity(nextMood, currentMeta.polarity);
    sfx.tick(540);
    if (nextId !== themeId) {
      onSelectTheme(nextId);
    }
  };

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          sfx.tick(520);
        }}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={`Theme: ${currentMeta.moodLabel} - ${currentMeta.name} (${isDark ? "Dark" : "Light"})`}
        aria-label={`Theme and element palette (currently ${currentMeta.moodLabel}, ${currentMeta.name})`}
        className={`group flex h-8 w-8 items-center justify-center rounded-xl transition cursor-pointer ${
          open
            ? "bg-white/[0.09] text-zinc-100"
            : "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06]"
        }`}
      >
        <Palette className="h-4 w-4" strokeWidth={1.75} />
      </button>

      {mounted &&
        createPortal(
          <AnimatePresence>
            {open && pos && (
              <motion.div
                ref={panelRef}
                role="dialog"
                aria-label="Choose light or dark mode and element palette"
                initial={{ opacity: 0, y: pos.bottom ? 6 : -6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: pos.bottom ? 4 : -4, scale: 0.98 }}
                transition={TRANSITION_POPOVER}
                style={{
                  position: "fixed",
                  left: pos.left,
                  top: pos.top,
                  bottom: pos.bottom,
                  width: "min(272px, calc(100vw - 24px))",
                }}
                className="z-[130] rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-3.5 shadow-2xl"
              >
                {/* Light / Dark Mode Switch */}
                <div
                  role="group"
                  aria-label="Appearance mode"
                  className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-obsidian)] p-1"
                >
                  <button
                    type="button"
                    aria-pressed={!isDark}
                    onClick={() => handleSetPolarity("light")}
                    className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      !isDark
                        ? "bg-[var(--bg-elevated)] text-zinc-50 shadow-xs border border-[var(--border-subtle)]"
                        : "text-zinc-400 hover:text-zinc-100"
                    }`}
                  >
                    <Sun className="h-3.5 w-3.5" />
                    <span>Light</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={isDark}
                    onClick={() => handleSetPolarity("dark")}
                    className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      isDark
                        ? "bg-[var(--bg-elevated)] text-zinc-50 shadow-xs border border-[var(--border-subtle)]"
                        : "text-zinc-400 hover:text-zinc-100"
                    }`}
                  >
                    <Moon className="h-3.5 w-3.5" />
                    <span>Dark</span>
                  </button>
                </div>

                {/* 4 Element Palettes */}
                <p className="mt-3.5 mb-2 px-1 text-[11px] font-medium uppercase tracking-[0.12em] text-zinc-500">
                  Element palette
                </p>

                <div role="radiogroup" aria-label="Element palette" className="space-y-1">
                  {THEME_GROUPS.map((group) => {
                    const selected = currentMeta.mood === group.mood;
                    const variant = isDark ? group.dark : group.light;
                    return (
                      <button
                        key={group.mood}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => handleSetElement(group.mood)}
                        className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer ${
                          selected
                            ? "bg-[var(--theme-accent-soft)] text-zinc-50"
                            : "text-zinc-300 hover:bg-white/[0.05] hover:text-zinc-100"
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <OverlappingSwatches swatches={variant.swatches} size="sm" />
                          <div className="min-w-0">
                            <p className="text-xs font-medium leading-tight text-zinc-100">
                              {group.label}
                              <span className="ml-1.5 font-normal text-zinc-400">
                                ({variant.name})
                              </span>
                            </p>
                            <p className="text-[10.5px] leading-tight text-zinc-500 mt-0.5">
                              {group.feel}
                            </p>
                          </div>
                        </div>

                        {selected ? (
                          <Check className="h-4 w-4 shrink-0 text-[var(--theme-accent)]" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}

/** Full-width Settings theme gallery (Light | Dark switch + 4 Elements) */
export function ThemeSettingsCard({
  themeId,
  onSelectTheme,
}: {
  themeId: ThemeId;
  onSelectTheme: (nextId: ThemeId) => void;
}) {
  const currentMeta = getThemeMeta(themeId);
  const isDark = currentMeta.polarity === "dark";

  return (
    <section
      id="appearance"
      className="mirror-card rounded-3xl p-6 space-y-5 scroll-mt-8"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-300 shrink-0">
            <Palette className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-serif-soft text-lg text-zinc-100">
              Theme &amp; Atmosphere
            </h2>
            <p className="text-xs text-zinc-400">
              Switch Light or Dark and choose your element - Fire, Water, Earth, or Air.
            </p>
          </div>
        </div>

        {/* Light / Dark Segmented Toggle */}
        <div
          role="group"
          aria-label="Appearance mode"
          className="inline-flex h-9 items-center gap-0.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.025] p-1 text-xs shrink-0 self-start sm:self-auto"
        >
          <button
            type="button"
            aria-pressed={!isDark}
            onClick={() => {
              sfx.tick(560);
              onSelectTheme(getThemeIdForMoodAndPolarity(currentMeta.mood, "light"));
            }}
            className={`inline-flex h-7 items-center gap-1.5 rounded-full px-3 font-medium transition-colors cursor-pointer ${
              !isDark
                ? "bg-zinc-100 text-zinc-950"
                : "text-zinc-400 hover:text-zinc-100"
            }`}
          >
            <Sun className="h-3.5 w-3.5" />
            <span>Light</span>
          </button>
          <button
            type="button"
            aria-pressed={isDark}
            onClick={() => {
              sfx.tick(480);
              onSelectTheme(getThemeIdForMoodAndPolarity(currentMeta.mood, "dark"));
            }}
            className={`inline-flex h-7 items-center gap-1.5 rounded-full px-3 font-medium transition-colors cursor-pointer ${
              isDark
                ? "bg-zinc-100 text-zinc-950"
                : "text-zinc-400 hover:text-zinc-100"
            }`}
          >
            <Moon className="h-3.5 w-3.5" />
            <span>Dark</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {THEME_GROUPS.map((group) => {
          const active = currentMeta.mood === group.mood;
          const variant = isDark ? group.dark : group.light;
          return (
            <button
              key={group.mood}
              type="button"
              aria-pressed={active}
              onClick={() => {
                sfx.tick(540);
                onSelectTheme(variant.id);
              }}
              className={`rounded-2xl border px-4 py-3.5 text-left transition cursor-pointer flex items-center gap-3.5 ${
                active
                  ? "border-[var(--border-strong)] bg-[var(--theme-accent-soft)] text-zinc-50"
                  : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-300 hover:bg-white/[0.05] hover:border-[var(--border-strong)]"
              }`}
            >
              <OverlappingSwatches swatches={variant.swatches} size="md" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-zinc-100">
                    {group.label} · {variant.name}
                  </span>
                  <span className="text-[10.5px] text-zinc-500 shrink-0">
                    {group.feel}
                  </span>
                </div>
                <div className="text-[11px] text-zinc-400 mt-0.5 line-clamp-1">
                  {variant.tagline}
                </div>
              </div>
              {active && (
                <Check className="h-4 w-4 shrink-0 text-[var(--theme-accent)]" />
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
