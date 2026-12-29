"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, SlidersHorizontal } from "lucide-react";
import {
  formatPairTitle,
  formatPartnerLabels,
  getActiveCouplesSpaceId,
  getCachedCouplesSpaces,
  isOurselvesHidden,
  setActiveSpace,
  subscribeActiveCouplesSpaceId,
  subscribeCouplesSpaces,
  subscribeOurselvesHidden,
  type AppSpace,
  type PersonalNames,
} from "@/lib/appSpace";
import { TRANSITION_POPOVER } from "@/lib/motion";
import { sfx } from "@/lib/sfx";
import type { CouplesSpaceSummary } from "@/modules/couples/types";

/** Single soft dot representing LoveMyself (subtly tinted by the active theme accent) */
export function MyselfLogoMark({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={`relative flex items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--theme-accent-soft)]/50 shrink-0 transition-colors duration-300 ${
        compact ? "h-6 w-6" : "h-8 w-8"
      }`}
    >
      <div
        className={`rounded-full bg-[var(--theme-accent)] opacity-90 transition-transform duration-300 group-hover:scale-110 ${
          compact ? "h-2 w-2" : "h-2.5 w-2.5"
        }`}
      />
    </div>
  );
}

/** Interdependent Venn-diagram pair of dots representing LoveOurselves */
export function OurselvesVennMark({ compact = false }: { compact?: boolean }) {
  const sizeClass = compact ? "h-6 w-8" : "h-8 w-10";
  return (
    <svg
      viewBox="0 0 40 30"
      fill="none"
      className={`${sizeClass} shrink-0`}
      aria-hidden
    >
      {/* Left circle - Partner A (warm oat sand) */}
      <circle
        cx="14.5"
        cy="15"
        r="9.5"
        fill="currentColor"
        fillOpacity="0.16"
        stroke="currentColor"
        strokeWidth="1.5"
        className="text-amber-300"
      />
      {/* Right circle - Partner B (eucalyptus sage) */}
      <circle
        cx="25.5"
        cy="15"
        r="9.5"
        fill="currentColor"
        fillOpacity="0.18"
        stroke="currentColor"
        strokeWidth="1.5"
        className="text-emerald-300"
      />
      {/* Two inner presence dots + quiet shared center */}
      <circle cx="13" cy="15" r="2.2" fill="currentColor" className="text-amber-200" />
      <circle cx="27" cy="15" r="2.2" fill="currentColor" className="text-emerald-200" />
    </svg>
  );
}

export function BrandSpaceSwitcher({
  space,
  names,
  compact = false,
  hideMark = false,
  onSelectComplete,
  onOpenChange,
}: {
  space: AppSpace;
  names: PersonalNames;
  compact?: boolean;
  hideMark?: boolean;
  onSelectComplete?: () => void;
  onOpenChange?: (open: boolean) => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const [hidden, setHidden] = useState(false);
  const [spaces, setSpaces] = useState<CouplesSpaceSummary[]>([]);
  const [activeCouplesId, setActiveCouplesId] = useState<string>("default");
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const labels = formatPartnerLabels(names);

  useEffect(() => {
    setHidden(isOurselvesHidden());
    setSpaces(getCachedCouplesSpaces());
    setActiveCouplesId(getActiveCouplesSpaceId());
    const unsubHidden = subscribeOurselvesHidden(setHidden);
    const unsubSpaces = subscribeCouplesSpaces(setSpaces);
    const unsubActiveId = subscribeActiveCouplesSpaceId(setActiveCouplesId);
    return () => {
      unsubHidden();
      unsubSpaces();
      unsubActiveId();
    };
  }, []);

  const activeCouplesSpaces = spaces.filter((s) => s.status === "active");
  const showMultipleCouples = !hidden && activeCouplesSpaces.length > 1;

  const updatePos = useCallback(() => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const width = 272;
    const margin = 12;
    const left = Math.max(margin, Math.min(window.innerWidth - width - margin, rect.left));
    setPos({ top: rect.bottom + 8, left });
  }, []);

  useEffect(() => {
    onOpenChange?.(open);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (!open) return;
    updatePos();
    // Warm up the other space route so switching behind the veil is instant
    if (!hidden) router.prefetch("/us");
    router.prefetch("/");
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", updatePos);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", updatePos);
    };
  }, [open, updatePos, hidden, router]);

  const switchTo = async (next: AppSpace, targetCouplesSpaceId?: string) => {
    setOpen(false);
    onSelectComplete?.();

    const switchingCouplesChapter =
      next === "ourselves" &&
      Boolean(targetCouplesSpaceId) &&
      targetCouplesSpaceId !== activeCouplesId;

    if (next === space && !switchingCouplesChapter) {
      sfx.tick(500);
      router.push(next === "ourselves" ? "/us" : "/");
      return;
    }

    if (next === "ourselves" && targetCouplesSpaceId && targetCouplesSpaceId !== activeCouplesId) {
      await import("@/lib/couplesStore").then((m) =>
        m.selectCouplesSpace(targetCouplesSpaceId)
      );
    }

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion || typeof window === "undefined") {
      setActiveSpace(next);
      sfx.spaceShift(next);
      router.push(next === "ourselves" ? "/us" : "/");
      return;
    }

    window.dispatchEvent(
      new CustomEvent("lovemyself:space-transition", {
        detail: { to: next, couplesSpaceId: targetCouplesSpaceId },
      })
    );
  };

  return (
    <div className="relative max-w-full">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          sfx.tick(540);
        }}
        aria-haspopup="menu"
        aria-expanded={open}
        title={hidden ? "Switch space or manage settings" : "Switch between LoveMyself and LoveOurselves"}
        className={`group flex max-w-full items-center rounded-xl transition cursor-pointer ${
          hideMark
            ? "gap-2 px-2.5 py-1.5 hover:bg-white/[0.04]"
            : compact
              ? "gap-1.5 px-1 py-1 hover:bg-white/[0.04]"
              : "gap-2 px-2 py-1.5 w-full hover:bg-white/[0.04]"
        }`}
      >
        {!hideMark &&
          (space === "ourselves" ? (
            <OurselvesVennMark compact={compact} />
          ) : (
            <MyselfLogoMark compact={compact} />
          ))}

        <div className="flex items-center gap-1 min-w-0">
          <span
            className={`font-medium tracking-tight text-zinc-100 truncate ${
              compact ? "text-sm" : "text-base"
            }`}
          >
            {space === "ourselves" ? "LoveOurselves" : "LoveMyself"}
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 text-zinc-500 transition-all duration-200 ${
              open
                ? "rotate-180 opacity-100 text-zinc-200"
                : "opacity-55 group-hover:opacity-90"
            }`}
          />
        </div>
      </button>

      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && pos && (
              <motion.div
                ref={menuRef}
                role="menu"
                aria-label="Switch space"
                initial={{ opacity: 0, y: -6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.97 }}
                transition={TRANSITION_POPOVER}
                style={{ position: "fixed", top: pos.top, left: pos.left }}
                className="z-[98] w-[272px] rounded-2xl border border-[var(--tooltip-border)] bg-[var(--tooltip-bg)] p-2 shadow-2xl space-y-1"
              >
                <div className="px-2.5 pt-1 pb-1.5 text-[10px] uppercase tracking-[0.08em] text-zinc-500">
                  Choose space
                </div>

                {/* Option 1: LoveMyself */}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void switchTo("myself")}
                  className={`w-full flex items-center justify-between gap-3 rounded-xl px-2.5 py-2.5 text-left transition cursor-pointer ${
                    space === "myself"
                      ? "bg-white/[0.08] text-zinc-50"
                      : "text-zinc-300 hover:bg-white/[0.04]"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <MyselfLogoMark compact />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-zinc-100">LoveMyself</div>
                      <div className="text-[11px] text-zinc-400 truncate">
                        {names.myName ? `Personal · ${names.myName}` : "Personal space"}
                      </div>
                    </div>
                  </div>
                  {space === "myself" && (
                    <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  )}
                </button>

                {/* Option 2: LoveOurselves (hidden cleanly when paused / single mode) */}
                {!hidden &&
                  (showMultipleCouples ? (
                    <div className="space-y-1 pt-1">
                      <div className="px-2.5 pt-1 pb-0.5 text-[10px] uppercase tracking-[0.08em] text-zinc-500">
                        LoveOurselves
                      </div>
                      {activeCouplesSpaces.map((sp) => {
                        const isSelected = space === "ourselves" && activeCouplesId === sp.id;
                        const pairLabel = formatPairTitle(names.myName, sp.partnerName);
                        return (
                          <button
                            key={sp.id}
                            type="button"
                            role="menuitem"
                            onClick={() => void switchTo("ourselves", sp.id)}
                            className={`w-full flex items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-left transition cursor-pointer ${
                              isSelected
                                ? "bg-white/[0.08] text-zinc-50"
                                : "text-zinc-300 hover:bg-white/[0.04]"
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <OurselvesVennMark compact />
                              <div className="min-w-0">
                                <div className="text-xs font-medium text-zinc-100 truncate">
                                  {pairLabel}
                                </div>
                                {sp.label && (
                                  <div className="text-[11px] text-zinc-400 truncate">
                                    {sp.label}
                                  </div>
                                )}
                              </div>
                            </div>
                            {isSelected && (
                              <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() =>
                        void switchTo("ourselves", activeCouplesSpaces[0]?.id)
                      }
                      className={`w-full flex items-center justify-between gap-3 rounded-xl px-2.5 py-2.5 text-left transition cursor-pointer ${
                        space === "ourselves"
                          ? "bg-white/[0.08] text-zinc-50"
                          : "text-zinc-300 hover:bg-white/[0.04]"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <OurselvesVennMark compact />
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-zinc-100">LoveOurselves</div>
                          <div className="text-[11px] text-zinc-400 truncate">
                            {labels.pairTitle}
                          </div>
                        </div>
                      </div>
                      {space === "ourselves" && (
                        <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                      )}
                    </button>
                  ))}

                <div className="border-t border-[var(--border-subtle)] pt-1.5 mt-1">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpen(false);
                      sfx.tick(500);
                      onSelectComplete?.();
                      router.push("/vault#spaces");
                    }}
                    className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-[11px] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04] transition cursor-pointer"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    <span>
                      {hidden ? "Manage spaces & names..." : "Manage spaces & names..."}
                    </span>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
