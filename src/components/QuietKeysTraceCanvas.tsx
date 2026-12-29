"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, RotateCcw } from "lucide-react";
import { sfx } from "@/lib/sfx";

interface QuietKeysTraceCanvasProps {
  word: string;
  promptId: string;
  flowLevel: 1 | 2 | 3 | 4;
  soundOn: boolean;
  reducedMotion: boolean;
  onComplete: () => void;
  onSkip: () => void;
  onStrokePulse?: () => void;
}

interface TextLayout {
  lines: string[];
  fontSize: number;
  lineHeight: number;
  startY: number;
  fontString: string;
}

interface Point {
  x: number;
  y: number;
  pressure: number;
  t: number;
}

const MASK_SCALE = 0.5;
const COMPLETE_ON_LIFT = 0.5;
const COMPLETE_MID_STROKE = 0.64;

function readThemePalette() {
  if (typeof window === "undefined") {
    return {
      isLight: false,
      ink: "#efe8dc",
      accent: "#99a78d",
      guide: "rgba(239, 232, 220, 0.22)",
      guideLit: "rgba(239, 232, 220, 0.88)",
      rule: "rgba(239, 232, 220, 0.08)",
      glow: "rgba(196, 208, 192, 0.28)",
      fontFamily: '"New York", "Iowan Old Style", "Baskerville", Georgia, serif',
    };
  }
  const root = document.documentElement;
  const styles = getComputedStyle(root);
  const isLight = styles.colorScheme.includes("light");
  const primary = styles.getPropertyValue("--text-primary").trim() || (isLight ? "#332c26" : "#efe8dc");
  const accent = styles.getPropertyValue("--theme-accent").trim() || (isLight ? "#6c8064" : "#99a78d");
  const fontFamily =
    styles.getPropertyValue("--font-serif").trim() ||
    '"New York", "Iowan Old Style", "Baskerville", Georgia, serif';

  return {
    isLight,
    ink: primary,
    accent,
    guide: isLight ? "rgba(51, 44, 38, 0.2)" : "rgba(239, 232, 220, 0.2)",
    guideLit: primary,
    rule: isLight ? "rgba(51, 44, 38, 0.08)" : "rgba(239, 232, 220, 0.07)",
    glow: isLight ? "rgba(108, 128, 100, 0.16)" : "rgba(210, 198, 178, 0.24)",
    fontFamily,
  };
}

function splitWordIntoTwoLines(word: string): [string, string] | null {
  const breakIndices: number[] = [];
  for (let i = 0; i < word.length; i++) {
    if (word[i] === " " || word[i] === "-") {
      breakIndices.push(i);
    }
  }
  if (breakIndices.length === 0) return null;

  const mid = word.length / 2;
  let best = breakIndices[0];
  let bestDist = Math.abs(best - mid);
  for (const idx of breakIndices) {
    const dist = Math.abs(idx - mid);
    if (dist < bestDist) {
      best = idx;
      bestDist = dist;
    }
  }

  const isHyphen = word[best] === "-";
  const first = word.slice(0, isHyphen ? best + 1 : best).trim();
  const second = word.slice(best + 1).trim();
  if (!first || !second) return null;
  return [first, second];
}

function computeTextLayout(
  ctx: CanvasRenderingContext2D,
  word: string,
  width: number,
  height: number,
  fontFamily: string
): TextLayout {
  const maxWidth = Math.max(120, width - 36);
  const baseSize = Math.max(30, Math.min(60, Math.round(width * 0.092)));

  ctx.font = `400 ${baseSize}px ${fontFamily}`;
  const singleWidth = ctx.measureText(word).width;

  if (singleWidth <= maxWidth) {
    return {
      lines: [word],
      fontSize: baseSize,
      lineHeight: baseSize * 1.24,
      startY: height / 2,
      fontString: `400 ${baseSize}px ${fontFamily}`,
    };
  }

  // Try scaling down gently while staying comfortable for finger tracing
  const scaledSingle = Math.floor((baseSize * maxWidth) / Math.max(1, singleWidth));
  const split = splitWordIntoTwoLines(word);

  if (split && scaledSingle < 32) {
    let twoLineSize = Math.max(28, Math.min(44, Math.round(height * 0.27)));
    ctx.font = `400 ${twoLineSize}px ${fontFamily}`;
    const widest = Math.max(
      ctx.measureText(split[0]).width,
      ctx.measureText(split[1]).width
    );
    if (widest > maxWidth) {
      twoLineSize = Math.max(
        22,
        Math.floor((twoLineSize * maxWidth) / Math.max(1, widest))
      );
    }
    const lineHeight = twoLineSize * 1.24;
    return {
      lines: split,
      fontSize: twoLineSize,
      lineHeight,
      startY: height / 2 - lineHeight * 0.5,
      fontString: `400 ${twoLineSize}px ${fontFamily}`,
    };
  }

  const finalSize = Math.max(22, scaledSingle);
  return {
    lines: [word],
    fontSize: finalSize,
    lineHeight: finalSize * 1.24,
    startY: height / 2,
    fontString: `400 ${finalSize}px ${fontFamily}`,
  };
}

export function QuietKeysTraceCanvas({
  word,
  promptId,
  flowLevel,
  soundOn,
  reducedMotion,
  onComplete,
  onSkip,
  onStrokePulse,
}: QuietKeysTraceCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const guideCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const inkCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const sizeRef = useRef({ width: 320, height: 156, dpr: 1 });
  const layoutRef = useRef<TextLayout | null>(null);
  const paletteRef = useRef(readThemePalette());

  // Offscreen pixel mask for forgiving, stroke-order-independent glyph coverage
  const maskRef = useRef<{
    w: number;
    h: number;
    target: Uint8Array;
    covered: Uint8Array;
    total: number;
    coveredCount: number;
  }>({
    w: 0,
    h: 0,
    target: new Uint8Array(0),
    covered: new Uint8Array(0),
    total: 0,
    coveredCount: 0,
  });

  const drawingRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);
  const lastPointRef = useRef<Point | null>(null);
  const lastMidRef = useRef<{ x: number; y: number } | null>(null);
  const lastWidthRef = useRef(4.2);
  const pulseTickRef = useRef(0);
  const completedRef = useRef(false);
  const resolveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [coverage, setCoverage] = useState(0);
  const [hasInk, setHasInk] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [themeRevision, setThemeRevision] = useState(0);

  // Sync palette if user switches theme
  useEffect(() => {
    const observer = new MutationObserver(() => {
      paletteRef.current = readThemePalette();
      setThemeRevision((n) => n + 1);
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "class"],
    });
    return () => observer.disconnect();
  }, []);

  const drawGuide = useCallback(
    (lit = false) => {
      const guideCanvas = guideCanvasRef.current;
      if (!guideCanvas) return;
      const { width, height, dpr } = sizeRef.current;
      if (width <= 0 || height <= 0) return;

      const ctx = guideCanvas.getContext("2d");
      if (!ctx) return;

      const palette = readThemePalette();
      paletteRef.current = palette;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const layout = computeTextLayout(ctx, word, width, height, palette.fontFamily);
      layoutRef.current = layout;

      ctx.font = layout.fontString;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      // Subtle calligraphic notebook baseline beneath each line
      ctx.strokeStyle = palette.rule;
      ctx.lineWidth = 1;
      for (let i = 0; i < layout.lines.length; i++) {
        const line = layout.lines[i];
        const y = layout.startY + i * layout.lineHeight;
        const measured = ctx.measureText(line).width;
        const ruleHalf = Math.min(width * 0.44, measured * 0.54 + 14);
        const baselineY = Math.round(y + layout.fontSize * 0.36) + 0.5;
        ctx.beginPath();
        ctx.moveTo(width / 2 - ruleHalf, baselineY);
        ctx.lineTo(width / 2 + ruleHalf, baselineY);
        ctx.stroke();
      }

      // Guide letterforms
      if (lit) {
        ctx.shadowColor = palette.glow;
        ctx.shadowBlur = reducedMotion ? 0 : 18;
        ctx.fillStyle = palette.guideLit;
      } else {
        ctx.shadowBlur = 0;
        ctx.fillStyle = palette.guide;
      }

      for (let i = 0; i < layout.lines.length; i++) {
        const y = layout.startY + i * layout.lineHeight;
        ctx.fillText(layout.lines[i], width / 2, y);
      }
      ctx.restore();
    },
    [reducedMotion, word]
  );

  const buildHitMask = useCallback(() => {
    const { width, height } = sizeRef.current;
    const layout = layoutRef.current;
    if (!layout || width <= 0 || height <= 0) return;

    const mw = Math.max(1, Math.round(width * MASK_SCALE));
    const mh = Math.max(1, Math.round(height * MASK_SCALE));

    const offscreen = document.createElement("canvas");
    offscreen.width = mw;
    offscreen.height = mh;
    const ctx = offscreen.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;

    ctx.scale(MASK_SCALE, MASK_SCALE);
    ctx.font = layout.fontString;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#ffffff";
    for (let i = 0; i < layout.lines.length; i++) {
      ctx.fillText(layout.lines[i], width / 2, layout.startY + i * layout.lineHeight);
    }

    const img = ctx.getImageData(0, 0, mw, mh).data;
    const target = new Uint8Array(mw * mh);
    let total = 0;
    for (let i = 0; i < target.length; i++) {
      if (img[i * 4 + 3] > 72) {
        target[i] = 1;
        total++;
      }
    }

    maskRef.current = {
      w: mw,
      h: mh,
      target,
      covered: new Uint8Array(mw * mh),
      total,
      coveredCount: 0,
    };
  }, []);

  const clearInk = useCallback(() => {
    const inkCanvas = inkCanvasRef.current;
    if (inkCanvas) {
      const ctx = inkCanvas.getContext("2d");
      if (ctx) {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, inkCanvas.width, inkCanvas.height);
        ctx.restore();
      }
    }
    maskRef.current.covered.fill(0);
    maskRef.current.coveredCount = 0;
    drawingRef.current = false;
    activePointerIdRef.current = null;
    lastPointRef.current = null;
    lastMidRef.current = null;
    setCoverage(0);
    setHasInk(false);
  }, []);

  const setupCanvases = useCallback(() => {
    const container = containerRef.current;
    const guideCanvas = guideCanvasRef.current;
    const inkCanvas = inkCanvasRef.current;
    if (!container || !guideCanvas || !inkCanvas) return;

    const rect = container.getBoundingClientRect();
    const width = Math.max(240, Math.round(rect.width));
    const height = Math.max(136, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    sizeRef.current = { width, height, dpr };

    for (const canvas of [guideCanvas, inkCanvas]) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    }

    drawGuide(false);
    buildHitMask();
  }, [buildHitMask, drawGuide]);

  // Reset cleanly on every new prompt
  useEffect(() => {
    if (resolveTimerRef.current) {
      clearTimeout(resolveTimerRef.current);
      resolveTimerRef.current = null;
    }
    completedRef.current = false;
    setResolving(false);
    clearInk();
    setupCanvases();

    return () => {
      if (resolveTimerRef.current) {
        clearTimeout(resolveTimerRef.current);
        resolveTimerRef.current = null;
      }
    };
  }, [promptId, word, themeRevision, clearInk, setupCanvases]);

  // ResizeObserver keeps DPR & guide crisp on orientation/window changes
  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;
    let raf = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        if (!completedRef.current) {
          setupCanvases();
        }
      });
    });
    observer.observe(container);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [setupCanvases]);

  const triggerResolve = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    drawingRef.current = false;
    activePointerIdRef.current = null;
    setResolving(true);
    setCoverage(1);
    drawGuide(true);

    resolveTimerRef.current = setTimeout(() => {
      resolveTimerRef.current = null;
      onComplete();
    }, reducedMotion ? 80 : 210);
  }, [drawGuide, onComplete, reducedMotion]);

  const stampMaskSegment = useCallback(
    (x0: number, y0: number, x1: number, y1: number) => {
      const mask = maskRef.current;
      const layout = layoutRef.current;
      if (mask.total === 0 || !layout) return 0;

      const mx0 = x0 * MASK_SCALE;
      const my0 = y0 * MASK_SCALE;
      const mx1 = x1 * MASK_SCALE;
      const my1 = y1 * MASK_SCALE;

      const dist = Math.hypot(mx1 - mx0, my1 - my0);
      const steps = Math.max(1, Math.ceil(dist / 2.2));
      const radius = Math.max(6, Math.round(layout.fontSize * 0.25 * MASK_SCALE));
      const r2 = radius * radius;
      const { w, h, target, covered } = mask;

      for (let s = 0; s <= steps; s++) {
        const t = steps === 0 ? 1 : s / steps;
        const cx = Math.round(mx0 + (mx1 - mx0) * t);
        const cy = Math.round(my0 + (my1 - my0) * t);

        const minY = Math.max(0, cy - radius);
        const maxY = Math.min(h - 1, cy + radius);
        const minX = Math.max(0, cx - radius);
        const maxX = Math.min(w - 1, cx + radius);

        for (let py = minY; py <= maxY; py++) {
          const dy = py - cy;
          const dy2 = dy * dy;
          const row = py * w;
          for (let px = minX; px <= maxX; px++) {
            const dx = px - cx;
            if (dx * dx + dy2 > r2) continue;
            const idx = row + px;
            if (target[idx] === 1 && covered[idx] === 0) {
              covered[idx] = 1;
              mask.coveredCount++;
            }
          }
        }
      }

      return Math.min(1, mask.coveredCount / mask.total);
    },
    []
  );

  const drawSegment = useCallback(
    (pt: Point, isStylus: boolean) => {
      const inkCanvas = inkCanvasRef.current;
      const prev = lastPointRef.current;
      const layout = layoutRef.current;
      if (!inkCanvas || !prev || !layout) return;

      const ctx = inkCanvas.getContext("2d");
      if (!ctx) return;

      const { dpr } = sizeRef.current;
      const palette = paletteRef.current;
      const dx = pt.x - prev.x;
      const dy = pt.y - prev.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.8) return;

      const dt = Math.max(4, pt.t - prev.t);
      const speed = dist / dt; // px per ms (typically 0.1 - 1.8)
      const baseWidth = Math.max(3.1, Math.min(5.4, layout.fontSize * 0.088));

      // Gentle pressure (Apple Pencil) or velocity-based fountain-pen taper
      const targetWidth = isStylus
        ? baseWidth * (0.55 + Math.min(1, Math.max(0.1, pt.pressure)) * 0.85)
        : baseWidth * Math.max(0.66, Math.min(1.16, 1.12 - speed * 0.24));
      const strokeWidth = lastWidthRef.current * 0.65 + targetWidth * 0.35;
      lastWidthRef.current = strokeWidth;

      const midX = (prev.x + pt.x) * 0.5;
      const midY = (prev.y + pt.y) * 0.5;
      const prevMid = lastMidRef.current ?? { x: prev.x, y: prev.y };

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.lineWidth = strokeWidth;
      ctx.strokeStyle = flowLevel >= 3 ? palette.ink : palette.ink;
      ctx.globalAlpha = palette.isLight ? 0.88 : 0.92;
      if (!reducedMotion && !palette.isLight) {
        ctx.shadowColor = palette.glow;
        ctx.shadowBlur = 7;
      }

      ctx.beginPath();
      ctx.moveTo(prevMid.x, prevMid.y);
      ctx.quadraticCurveTo(prev.x, prev.y, midX, midY);
      ctx.stroke();
      ctx.restore();

      lastMidRef.current = { x: midX, y: midY };
      lastPointRef.current = pt;

      if (soundOn) {
        sfx.traceStroke(Math.min(1, speed * 0.85));
      }

      const now = pt.t;
      if (onStrokePulse && now - pulseTickRef.current > 240) {
        pulseTickRef.current = now;
        onStrokePulse();
      }

      const nextCov = stampMaskSegment(prev.x, prev.y, pt.x, pt.y);
      setCoverage(nextCov);
      if (nextCov >= COMPLETE_MID_STROKE) {
        triggerResolve();
      }
    },
    [flowLevel, onStrokePulse, reducedMotion, soundOn, stampMaskSegment, triggerResolve]
  );

  const getLocalPoint = (
    e: PointerEvent | React.PointerEvent<HTMLCanvasElement>
  ): Point => {
    const rect = inkCanvasRef.current!.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      pressure: e.pressure || 0.5,
      t: performance.now(),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (completedRef.current) return;
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.stopPropagation();

    if (soundOn) sfx.warmUp();

    const canvas = inkCanvasRef.current;
    if (!canvas) return;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unsupported
    }

    drawingRef.current = true;
    activePointerIdRef.current = e.pointerId;
    const pt = getLocalPoint(e);
    lastPointRef.current = pt;
    lastMidRef.current = { x: pt.x, y: pt.y };
    lastWidthRef.current = Math.max(
      3.1,
      Math.min(5.2, (layoutRef.current?.fontSize ?? 42) * 0.085)
    );

    if (!hasInk) setHasInk(true);

    // Draw initial gentle ink dot so short taps/dots on "i" feel tactile
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const { dpr } = sizeRef.current;
      const palette = paletteRef.current;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = palette.ink;
      ctx.globalAlpha = palette.isLight ? 0.88 : 0.92;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, lastWidthRef.current * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const nextCov = stampMaskSegment(pt.x, pt.y, pt.x, pt.y);
    setCoverage(nextCov);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || activePointerIdRef.current !== e.pointerId) return;
    if (completedRef.current) return;
    e.stopPropagation();

    const isStylus = e.pointerType === "pen";
    const native = e.nativeEvent;
    const coalesced =
      typeof native.getCoalescedEvents === "function"
        ? native.getCoalescedEvents()
        : null;

    if (coalesced && coalesced.length > 0) {
      for (const ce of coalesced) {
        drawSegment(getLocalPoint(ce), isStylus);
        if (completedRef.current) break;
      }
    } else {
      drawSegment(getLocalPoint(e), isStylus);
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || activePointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();

    drawingRef.current = false;
    activePointerIdRef.current = null;
    lastPointRef.current = null;
    lastMidRef.current = null;

    if (completedRef.current) return;

    const currentCov =
      maskRef.current.total > 0
        ? maskRef.current.coveredCount / maskRef.current.total
        : 0;
    if (currentCov >= COMPLETE_ON_LIFT) {
      triggerResolve();
    }
  };

  const visualProgress = Math.min(1, coverage / COMPLETE_ON_LIFT);

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex flex-col items-center w-full max-w-3xl"
    >
      {/* Generous, touch-safe handwriting trace pad */}
      <div
        ref={containerRef}
        className={`relative w-full h-[144px] sm:h-[184px] select-none touch-none transition-opacity duration-300 ${
          resolving ? "opacity-85" : "opacity-100"
        }`}
      >
        <canvas
          ref={guideCanvasRef}
          aria-hidden
          className="pointer-events-none absolute inset-0 h-full w-full"
        />
        <canvas
          ref={inkCanvasRef}
          role="img"
          aria-label={`Trace the letters for ${word}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          className={`absolute inset-0 h-full w-full touch-none cursor-crosshair transition-opacity duration-200 ${
            resolving ? "opacity-45" : "opacity-100"
          }`}
        />
      </div>

      {/* Whisper-thin hairline coverage progress filament */}
      <div
        aria-hidden
        className="w-[180px] sm:w-[240px] pt-1 flex flex-col items-center"
      >
        <div className="relative h-[2px] w-full overflow-hidden rounded-full bg-white/[0.06]">
          <div
            style={{
              transform: `scaleX(${Math.max(0, Math.min(1, visualProgress))})`,
            }}
            className="h-full w-full origin-center rounded-full bg-[var(--theme-accent)]/60 transition-transform duration-150 ease-out"
          />
        </div>
      </div>

      {/* Quiet, single-row controls (no extra chrome or clutter) */}
      <div className="h-7 mt-2.5 flex items-center justify-center gap-4 text-[11.5px]">
        {hasInk ? (
          <>
            <button
              type="button"
              onClick={() => {
                if (soundOn) sfx.tick(460);
                clearInk();
              }}
              className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Clear</span>
            </button>
            <span className="h-2.5 w-px bg-[var(--border-subtle)]" aria-hidden />
            <button
              type="button"
              onClick={() => {
                triggerResolve();
              }}
              className="inline-flex items-center gap-1.5 text-zinc-200 hover:text-zinc-50 font-medium transition cursor-pointer"
            >
              <span>Done</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          </>
        ) : (
          <div className="inline-flex items-center gap-3 text-zinc-500">
            <span className="text-xs">Trace softly over the letters</span>
            <span className="h-2.5 w-px bg-[var(--border-subtle)]" aria-hidden />
            <button
              type="button"
              onClick={() => {
                if (soundOn) sfx.tick(500);
                onSkip();
              }}
              className="inline-flex items-center gap-1 text-zinc-400 hover:text-zinc-200 transition cursor-pointer"
            >
              <span>Next</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
