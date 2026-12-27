"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getConceptById } from "@/modules/appendix/appendixData";

interface Props {
  children: React.ReactNode;
  definition: string;
  title?: string;
  cue?: string;
  className?: string;
}

/**
 * Whisper-subtle dotted underline with a portaled, viewport-clamped floating tooltip
 * on hover, keyboard focus, or touch tap - immune to overflow-hidden drawer/card clipping.
 */
export function TermTooltip({
  children,
  definition,
  title,
  cue,
  className = "",
}: Props) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top?: number; bottom?: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const openedByTouchRef = useRef(false);

  const updatePos = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const tooltipWidth = Math.min(264, window.innerWidth - 24);
    const margin = 12;
    const centerLeft = rect.left + rect.width / 2 - tooltipWidth / 2;
    const left = Math.max(
      margin,
      Math.min(window.innerWidth - tooltipWidth - margin, centerLeft)
    );

    // Flip downward when close to top of viewport
    if (rect.top < 150) {
      setPos({ top: rect.bottom + 8, left });
    } else {
      setPos({ bottom: window.innerHeight - rect.top + 8, left });
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    updatePos();

    const onPointerDownOutside = (ev: PointerEvent) => {
      if (triggerRef.current && !triggerRef.current.contains(ev.target as Node)) {
        setOpen(false);
        openedByTouchRef.current = false;
      }
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        setOpen(false);
        openedByTouchRef.current = false;
      }
    };

    window.addEventListener("scroll", updatePos, true);
    window.addEventListener("resize", updatePos);
    window.addEventListener("pointerdown", onPointerDownOutside, true);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("scroll", updatePos, true);
      window.removeEventListener("resize", updatePos);
      window.removeEventListener("pointerdown", onPointerDownOutside, true);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, updatePos]);

  return (
    <span
      ref={triggerRef}
      tabIndex={0}
      onMouseEnter={() => {
        if (!openedByTouchRef.current) setOpen(true);
      }}
      onMouseLeave={() => {
        if (!openedByTouchRef.current) setOpen(false);
      }}
      onFocus={() => setOpen(true)}
      onBlur={() => {
        setOpen(false);
        openedByTouchRef.current = false;
      }}
      onClick={(e) => {
        // Support gentle tap-to-toggle on mobile & desktop without triggering parent links/cards
        e.stopPropagation();
        openedByTouchRef.current = true;
        setOpen((v) => !v);
      }}
      className={`underline decoration-dotted underline-offset-[4px] decoration-zinc-500/70 hover:decoration-zinc-300 cursor-help transition-colors focus:outline-none ${className}`}
    >
      {children}

      {open &&
        pos &&
        typeof document !== "undefined" &&
        createPortal(
          <span
            role="tooltip"
            style={{
              position: "fixed",
              left: pos.left,
              top: pos.top,
              bottom: pos.bottom,
              maxWidth: "min(264px, calc(100vw - 24px))",
            }}
            className="pointer-events-none z-[85] w-[264px] rounded-xl border border-[var(--tooltip-border)] bg-[var(--tooltip-bg)] px-3.5 py-2.5 text-left shadow-xl"
          >
            {title && (
              <span className="block text-[11px] font-medium text-[var(--text-primary)] mb-1">
                {title}
              </span>
            )}
            <span className="block text-[11px] leading-relaxed text-[var(--text-secondary)] font-normal">
              {definition}
            </span>
            {cue && (
              <span className="block text-[10.5px] leading-relaxed text-[var(--text-muted)] font-normal mt-1.5 pt-1.5 border-t border-[var(--border-subtle)]/75">
                {cue}
              </span>
            )}
          </span>,
          document.body
        )}
    </span>
  );
}

/**
 * Convenience wrapper backed by the Appendix dictionary so emotional-maturity terms
 * stay consistent, calm, and educational everywhere in the app.
 */
export function GlossaryTerm({
  id,
  children,
  className = "",
}: {
  id: string;
  children?: React.ReactNode;
  className?: string;
}) {
  const concept = getConceptById(id);
  if (!concept) return <>{children ?? id}</>;
  return (
    <TermTooltip
      title={concept.term}
      definition={concept.summary}
      cue={concept.cue}
      className={className}
    >
      {children ?? concept.term}
    </TermTooltip>
  );
}
