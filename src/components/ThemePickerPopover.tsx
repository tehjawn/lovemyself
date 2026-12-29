"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Moon, Palette, Sun, Sunrise, Sunset } from "lucide-react";
import { EASE_PEACE, TRANSITION_POPOVER } from "@/lib/motion";
import { sfx } from "@/lib/sfx";
import {
  THEME_GROUPS,
  THEME_OPTIONS,
  getThemeMeta,
  type ThemeId,
  type ThemeMeta,
} from "@/lib/theme";

function ThemeTriggerIcon({
  themeMeta,
  className = "h-4 w-4",
}: {
  themeMeta: ThemeMeta;
  className?: string;
}) {
  if (themeMeta.mood === "horizon") {
    return themeMeta.polarity === "light" ? (
      <Sunrise className={className} />
    ) : (
      <Sunset className={className} />
    );
  }
  return themeMeta.polarity === "light" ? (
    <Sun className={className} />
  ) : (
    <Moon className={className} />
  );
}

function ThemeMiniSwatch({ meta, size = "md" }: { meta: ThemeMeta; size?: "sm" | "md" }) {
  return (
    <span
      aria-hidden
      style={{ backgroundColor: meta.themeColor }}
      className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-black/15 shadow-inner ${
        size === "sm" ? "h-5 w-5" : "h-6 w-6"
      }`}
    >
      <span
        style={{ backgroundColor: meta.swatchSidebar }}
        className={`absolute inset-y-0 left-0 ${size === "sm" ? "w-1.5" : "w-2"}`}
      />
      <span
        style={{ backgroundColor: meta.swatchAccent }}
        className={`relative z-10 rounded-full ${
          size === "sm" ? "ml-0.5 h-1.5 w-1.5" : "ml-1 h-2 w-2"
        }`}
      />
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

  useEffect(() => {
    setMounted(true);
  }, []);

  const updatePosition = useCallback(() => {
    const btn = buttonRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const panelWidth = Math.min(340, window.innerWidth - 24);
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
    const openUpward = spaceAbove > 310;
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

    // Move keyboard focus directly into the portaled menu for WAI-ARIA navigation
    const focusTimer = window.setTimeout(() => {
      const items = panelRef.current?.querySelectorAll<HTMLButtonElement>(
        '[role="menuitemradio"]'
      );
      if (!items || items.length === 0) return;
      const checked = Array.from(items).find(
        (el) => el.getAttribute("aria-checked") === "true"
      );
      (checked ?? items[0]).focus();
    }, 30);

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
        return;
      }
      const items = panelRef.current?.querySelectorAll<HTMLButtonElement>(
        '[role="menuitemradio"]'
      );
      if (!items || items.length === 0) return;
      const list = Array.from(items);
      const curIdx = list.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === "ArrowDown" || e.key === "ArrowRight") {
        e.preventDefault();
        list[(curIdx + 1 + list.length) % list.length].focus();
      } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
        e.preventDefault();
        list[(curIdx - 1 + list.length) % list.length].focus();
      } else if (e.key === "Home") {
        e.preventDefault();
        list[0].focus();
      } else if (e.key === "End") {
        e.preventDefault();
        list[list.length - 1].focus();
      }
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, updatePosition]);

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          sfx.tick(520);
        }}
        aria-haspopup="menu"
        aria-expanded={open}
        title={`Theme: ${currentMeta.name}`}
        aria-label={`Choose theme (currently ${currentMeta.name})`}
        className={`group flex h-8 w-8 items-center justify-center rounded-xl transition cursor-pointer ${
          open
            ? "bg-white/[0.09] text-zinc-100"
            : "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06]"
        }`}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={currentMeta.id}
            initial={{ opacity: 0, rotate: -24, scale: 0.8 }}
            animate={{ opacity: 1, rotate: 0, scale: 1 }}
            exit={{ opacity: 0, rotate: 24, scale: 0.8 }}
            transition={{ duration: 0.28, ease: EASE_PEACE }}
            className="flex items-center justify-center"
          >
            <ThemeTriggerIcon themeMeta={currentMeta} className="h-4 w-4" />
          </motion.span>
        </AnimatePresence>
      </button>

      {mounted &&
        createPortal(
          <AnimatePresence>
            {open && pos && (
              <motion.div
                ref={panelRef}
                role="menu"
                aria-label="Choose theme"
                initial={{ opacity: 0, y: pos.bottom ? 6 : -6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: pos.bottom ? 4 : -4, scale: 0.98 }}
                transition={TRANSITION_POPOVER}
                style={{
                  position: "fixed",
                  left: pos.left,
                  top: pos.top,
                  bottom: pos.bottom,
                  width: "min(340px, calc(100vw - 24px))",
                }}
                className="z-[130] rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-3.5 shadow-2xl space-y-3"
              >
                <div className="flex items-center justify-between px-1">
                  <span className="text-[11px] uppercase tracking-[0.14em] text-zinc-500">
                    Theme
                  </span>
                  <span className="text-[11px] text-zinc-400">
                    {currentMeta.name}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {THEME_GROUPS.map((group) => (
                    <div key={group.mood} className="space-y-1">
                      <div className="px-1 text-[10px] uppercase tracking-[0.12em] text-zinc-500">
                        {group.label}
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {[group.light, group.dark].map((opt) => {
                          const active = opt.id === themeId;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              role="menuitemradio"
                              aria-checked={active}
                              onClick={() => {
                                onSelectTheme(opt.id);
                                setOpen(false);
                              }}
                              className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                                active
                                  ? "border-[var(--border-strong)] bg-white/[0.09] text-zinc-50 font-medium"
                                  : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-300 hover:bg-white/[0.06] hover:text-zinc-100"
                              }`}
                            >
                              <ThemeMiniSwatch meta={opt} size="sm" />
                              <div className="min-w-0 flex-1">
                                <div className="text-[11px] leading-tight whitespace-nowrap">
                                  {opt.shortName}
                                </div>
                                <div className="text-[10px] text-zinc-500 leading-tight mt-0.5">
                                  {opt.polarity === "light" ? "Light" : "Dark"}
                                </div>
                              </div>
                              {active && (
                                <Check className="h-3 w-3 shrink-0 text-[var(--theme-accent)]" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}

                  {/* WCAG AAA High Contrast Accessibility Theme */}
                  {(() => {
                    const hc = THEME_OPTIONS.find((t) => t.id === "high-contrast");
                    if (!hc) return null;
                    const active = hc.id === themeId;
                    return (
                      <div className="pt-1 border-t border-[var(--border-subtle)] space-y-1">
                        <div className="px-1 text-[10px] uppercase tracking-[0.12em] text-zinc-500">
                          Accessibility
                        </div>
                        <button
                          type="button"
                          role="menuitemradio"
                          aria-checked={active}
                          onClick={() => {
                            onSelectTheme(hc.id);
                            setOpen(false);
                          }}
                          className={`w-full flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                            active
                              ? "border-[var(--border-strong)] bg-white/[0.09] text-zinc-50 font-medium"
                              : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-300 hover:bg-white/[0.06] hover:text-zinc-100"
                          }`}
                        >
                          <ThemeMiniSwatch meta={hc} size="sm" />
                          <div className="min-w-0 flex-1">
                            <div className="text-[11px] leading-tight">
                              High Contrast (WCAG AAA)
                            </div>
                            <div className="text-[10px] text-zinc-500 leading-tight mt-0.5">
                              Maximum readability &amp; focus rings
                            </div>
                          </div>
                          {active && (
                            <Check className="h-3 w-3 shrink-0 text-[var(--theme-accent)]" />
                          )}
                        </button>
                      </div>
                    );
                  })()}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}

/** Full-width Settings theme gallery (3 moods x Light/Dark) */
export function ThemeSettingsCard({
  themeId,
  onSelectTheme,
}: {
  themeId: ThemeId;
  onSelectTheme: (nextId: ThemeId) => void;
}) {
  return (
    <section
      id="appearance"
      className="mirror-card rounded-3xl p-6 space-y-5 scroll-mt-8"
    >
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-300 shrink-0">
          <Palette className="h-5 w-5" />
        </div>
        <div>
          <h2 className="font-serif-soft text-lg text-zinc-100">
            Theme &amp; Atmosphere
          </h2>
          <p className="text-xs text-zinc-400">
            Choose the mood that feels calmest right now - Paper, Horizon, or Minimal.
          </p>
        </div>
      </div>

      <div className="space-y-4">
        {THEME_GROUPS.map((group) => (
          <div key={group.mood} className="space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs font-medium text-zinc-200">
                {group.label}
              </span>
              <span className="text-[11px] text-zinc-500">
                {group.description}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {[group.light, group.dark].map((opt) => {
                const active = opt.id === themeId;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSelectTheme(opt.id)}
                    className={`rounded-2xl border px-3.5 py-3 text-left transition cursor-pointer flex items-center gap-3 ${
                      active
                        ? "border-emerald-400/50 bg-emerald-500/10 text-zinc-50"
                        : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-300 hover:bg-white/[0.05] hover:border-[var(--border-strong)]"
                    }`}
                  >
                    <ThemeMiniSwatch meta={opt} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-zinc-100">
                          {opt.name}
                        </span>
                        <span className="text-[10px] text-zinc-500">
                          {opt.polarity === "light" ? "Light" : "Dark"}
                        </span>
                      </div>
                      <div className="text-[11px] text-zinc-400 mt-0.5 line-clamp-1">
                        {opt.tagline}
                      </div>
                    </div>
                    {active && (
                      <Check className="h-4 w-4 shrink-0 text-[var(--theme-accent)]" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        {/* WCAG AAA High Contrast Accessibility Theme */}
        {(() => {
          const hc = THEME_OPTIONS.find((t) => t.id === "high-contrast");
          if (!hc) return null;
          const active = hc.id === themeId;
          return (
            <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-medium text-zinc-200">
                  Accessibility
                </span>
                <span className="text-[11px] text-zinc-500">
                  WCAG AAA text contrast &amp; bold focus indicators
                </span>
              </div>
              <button
                type="button"
                aria-pressed={active}
                onClick={() => onSelectTheme(hc.id)}
                className={`w-full rounded-2xl border px-3.5 py-3 text-left transition cursor-pointer flex items-center gap-3 ${
                  active
                    ? "border-emerald-400/50 bg-emerald-500/10 text-zinc-50"
                    : "border-[var(--border-subtle)] bg-white/[0.02] text-zinc-300 hover:bg-white/[0.05] hover:border-[var(--border-strong)]"
                }`}
              >
                <ThemeMiniSwatch meta={hc} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-zinc-100">
                      High Contrast (WCAG AAA)
                    </span>
                    <span className="text-[10px] text-zinc-500">Dark</span>
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-0.5">
                    {hc.tagline}
                  </div>
                </div>
                {active && (
                  <Check className="h-4 w-4 shrink-0 text-[var(--theme-accent)]" />
                )}
              </button>
            </div>
          );
        })()}
      </div>
    </section>
  );
}
