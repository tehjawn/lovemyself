"use client";

import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";

export interface FireflyCanvasHandle {
  setEnergy: (tier: 1 | 2 | 3 | 4, wpm: number) => void;
  pulseKeystroke: (tier: 1 | 2 | 3 | 4) => void;
  burstWord: (tier: 1 | 2 | 3 | 4) => void;
  tierWave: (tier: 2 | 3 | 4) => void;
}

interface AmbientFirefly {
  x: number;
  y: number;
  vx: number;
  vy: number;
  baseRadius: number;
  phase: number;
  phaseSpeed: number;
  driftPhase: number;
  driftAmp: number;
  palette: 0 | 1 | 2 | 3; // 0: sage, 1: warm gold, 2: ivory, 3: rose-gold
  tierRequired: 1 | 2 | 3 | 4;
  alpha: number;
}

interface BurstMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  radius: number;
  palette: 0 | 1 | 2 | 3;
  prevX: number;
  prevY: number;
  isWisp: boolean;
}

interface RisingWisp {
  side: -1 | 1;
  offsetFrac: number; // distance from screen edge (0.04..0.24)
  yFrac: number; // 1.1 -> -0.15
  speed: number;
  phase: number;
  length: number;
  palette: 0 | 1 | 2 | 3;
  tierRequired: 3 | 4;
  alpha: number;
}

const DARK_PALETTE_RGB: [number, number, number][] = [
  [154, 172, 156], // 0: muted sage mist
  [202, 188, 162], // 1: pale parchment gold
  [216, 211, 202], // 2: soft linen ivory
  [192, 166, 160], // 3: dusty clay
];

const LIGHT_PALETTE_RGB: [number, number, number][] = [
  [104, 132, 110], // 0: soft sage
  [164, 134, 88], // 1: muted ochre
  [142, 130, 112], // 2: warm stone
  [162, 120, 112], // 3: soft terracotta
];

const MAX_AMBIENT = 38;
const MAX_BURST = 56;
const MAX_WISPS = 8;

function pickEdgeWeightedPosition(width: number, height: number): { x: number; y: number } {
  // 85% of ambient fireflies spawn along the outer margins, keeping the center serene and clear
  const zone = Math.random();
  if (zone < 0.36) {
    // Left flank
    return { x: width * (0.02 + Math.random() * 0.22), y: Math.random() * height };
  }
  if (zone < 0.72) {
    // Right flank
    return { x: width * (0.76 + Math.random() * 0.22), y: Math.random() * height };
  }
  if (zone < 0.86) {
    // Top margin
    return { x: Math.random() * width, y: height * (0.03 + Math.random() * 0.18) };
  }
  // Bottom margin
  return { x: Math.random() * width, y: height * (0.76 + Math.random() * 0.22) };
}

function buildGlowSprites(palette: [number, number, number][]): HTMLCanvasElement[] {
  return palette.map(([r, g, b]) => {
    const size = 48;
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const gctx = c.getContext("2d");
    if (gctx) {
      const half = size / 2;
      const grad = gctx.createRadialGradient(half, half, 0, half, half, half);
      grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.95)`);
      grad.addColorStop(0.24, `rgba(${r}, ${g}, ${b}, 0.55)`);
      grad.addColorStop(0.58, `rgba(${r}, ${g}, ${b}, 0.14)`);
      grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
      gctx.fillStyle = grad;
      gctx.fillRect(0, 0, size, size);
    }
    return c;
  });
}

export const FireflySanctuaryCanvas = forwardRef<
  FireflyCanvasHandle,
  { active: boolean; reducedMotion: boolean }
>(function FireflySanctuaryCanvas({ active, reducedMotion }, ref) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const targetEnergyRef = useRef(0.16);
  const currentEnergyRef = useRef(0.16);
  const currentTierRef = useRef<1 | 2 | 3 | 4>(1);
  const burstPoolRef = useRef<BurstMote[]>([]);
  const ambientPoolRef = useRef<AmbientFirefly[]>([]);
  const wispPoolRef = useRef<RisingWisp[]>([]);

  useImperativeHandle(
    ref,
    () => ({
      setEnergy(tier, wpm) {
        currentTierRef.current = tier;
        const tierBase =
          tier === 1 ? 0.16 : tier === 2 ? 0.44 : tier === 3 ? 0.74 : 1.0;
        const wpmBonus = Math.min(0.18, Math.max(0, (wpm - 35) / 280));
        targetEnergyRef.current = Math.min(1, tierBase + wpmBonus);
      },

      pulseKeystroke(tier) {
        if (reducedMotion || tier < 2) return;
        const canvas = canvasRef.current;
        if (!canvas) return;
        const w = canvas.clientWidth || window.innerWidth;
        const h = canvas.clientHeight || window.innerHeight;
        const count = tier >= 4 ? 2 : 1;
        const pool = burstPoolRef.current;

        for (let i = 0; i < count; i++) {
          if (pool.length >= MAX_BURST) pool.shift();
          // Emit gently along the left & right outer margins rather than behind the text
          const side = Math.random() < 0.5 ? -1 : 1;
          const sx =
            side === -1
              ? w * (0.04 + Math.random() * 0.18)
              : w * (0.78 + Math.random() * 0.18);
          const sy = h * (0.34 + Math.random() * 0.36);
          const palette: 0 | 1 | 2 | 3 =
            tier >= 4
              ? Math.random() > 0.4
                ? 1
                : 2
              : tier === 3
                ? Math.random() > 0.5
                  ? 1
                  : 0
                : 0;
          pool.push({
            x: sx,
            y: sy,
            prevX: sx,
            prevY: sy,
            vx: side * (4 + Math.random() * 10),
            vy: -(10 + Math.random() * 16),
            life: 0,
            maxLife: 0.9 + Math.random() * 0.45,
            radius: 6 + Math.random() * 5,
            palette,
            isWisp: false,
          });
        }

        // Subtle buoyant lift on ambient edge fireflies
        for (const f of ambientPoolRef.current) {
          if (f.alpha > 0.04) {
            f.vy = Math.max(-20, f.vy - (1.1 + tier * 0.4));
          }
        }
      },

      burstWord(tier) {
        if (reducedMotion) return;
        const canvas = canvasRef.current;
        if (!canvas) return;
        const w = canvas.clientWidth || window.innerWidth;
        const h = canvas.clientHeight || window.innerHeight;
        const cx = w * 0.5;
        const cy = h * 0.48;
        const count = tier === 1 ? 6 : tier === 2 ? 10 : tier === 3 ? 14 : 18;
        const pool = burstPoolRef.current;
        // Start particles along a wide perimeter outside the text, gliding outward toward the edges
        const rx = Math.min(w * 0.36, 290);
        const ry = Math.min(h * 0.24, 150);

        for (let i = 0; i < count; i++) {
          if (pool.length >= MAX_BURST) pool.shift();
          const angle =
            (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.32;
          const speed = 22 + Math.random() * (32 + tier * 10);
          const startX = cx + Math.cos(angle) * rx;
          const startY = cy + Math.sin(angle) * ry;
          const palette: 0 | 1 | 2 | 3 =
            tier >= 4
              ? ((i % 4) as 0 | 1 | 2 | 3)
              : tier === 3
                ? i % 3 === 0
                  ? 2
                  : i % 2 === 0
                    ? 1
                    : 0
                : i % 3 === 0
                  ? 1
                  : 0;
          pool.push({
            x: startX,
            y: startY,
            prevX: startX,
            prevY: startY,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed * 0.65 - (10 + tier * 3),
            life: 0,
            maxLife: 1.15 + Math.random() * 0.65,
            radius: 7 + Math.random() * (5 + tier * 1.5),
            palette,
            isWisp: tier >= 2 && i % 3 === 0,
          });
        }
      },

      tierWave(tier) {
        if (reducedMotion) return;
        const canvas = canvasRef.current;
        if (!canvas) return;
        const w = canvas.clientWidth || window.innerWidth;
        const h = canvas.clientHeight || window.innerHeight;
        const pool = burstPoolRef.current;
        const count = tier === 4 ? 16 : 12;

        for (let i = 0; i < count; i++) {
          if (pool.length >= MAX_BURST) pool.shift();
          // Sweep softly up the outer left & right flanks
          const isLeft = i % 2 === 0;
          const sx = isLeft
            ? w * (0.03 + Math.random() * 0.18)
            : w * (0.79 + Math.random() * 0.18);
          const sy = h * (0.52 + Math.random() * 0.36);
          pool.push({
            x: sx,
            y: sy,
            prevX: sx,
            prevY: sy,
            vx: (isLeft ? 1 : -1) * (4 + Math.random() * 10),
            vy: -(22 + Math.random() * 24),
            life: 0,
            maxLife: 1.5 + Math.random() * 0.65,
            radius: 9 + Math.random() * 8,
            palette: tier >= 4 ? (i % 2 === 0 ? 1 : 2) : 1,
            isWisp: true,
          });
        }
      },
    }),
    [reducedMotion]
  );

  useEffect(() => {
    if (!active || reducedMotion) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const isLight =
      typeof document !== "undefined" &&
      document.documentElement.getAttribute("data-theme") === "light";
    const activePalette = isLight ? LIGHT_PALETTE_RGB : DARK_PALETTE_RGB;
    const sprites = buildGlowSprites(activePalette);
    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    // Seed ambient firefly pool once
    if (ambientPoolRef.current.length === 0) {
      const pool: AmbientFirefly[] = [];
      for (let i = 0; i < MAX_AMBIENT; i++) {
        const tierRequired: 1 | 2 | 3 | 4 =
          i < 8 ? 1 : i < 18 ? 2 : i < 31 ? 3 : 4;
        const palette: 0 | 1 | 2 | 3 =
          tierRequired === 1
            ? 0
            : tierRequired === 2
              ? i % 3 === 0
                ? 1
                : 0
              : tierRequired === 3
                ? i % 2 === 0
                  ? 1
                  : 2
                : ((i % 4) as 0 | 1 | 2 | 3);
        const pos = pickEdgeWeightedPosition(width, height);
        pool.push({
          x: pos.x,
          y: pos.y,
          vx: (Math.random() - 0.5) * 7,
          vy: -(3 + Math.random() * 7),
          baseRadius: 6 + Math.random() * 9,
          phase: Math.random() * Math.PI * 2,
          phaseSpeed: 0.6 + Math.random() * 0.75,
          driftPhase: Math.random() * Math.PI * 2,
          driftAmp: 5 + Math.random() * 10,
          palette,
          tierRequired,
          alpha: tierRequired === 1 ? 0.3 : 0,
        });
      }
      ambientPoolRef.current = pool;
    }

    // Seed soft flanking silk wisps near the outer edges (Tier 3 and Tier 4)
    if (wispPoolRef.current.length === 0) {
      const wisps: RisingWisp[] = [];
      for (let i = 0; i < MAX_WISPS; i++) {
        wisps.push({
          side: i % 2 === 0 ? -1 : 1,
          offsetFrac: 0.03 + (i % 4) * 0.038,
          yFrac: Math.random(),
          speed: 0.026 + Math.random() * 0.02,
          phase: Math.random() * Math.PI * 2,
          length: 52 + Math.random() * 44,
          palette: i % 3 === 0 ? 0 : i % 2 === 0 ? 1 : 2,
          tierRequired: i < 4 ? 3 : 4,
          alpha: 0,
        });
      }
      wispPoolRef.current = wisps;
    }

    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      // Smoothly ease energy toward target
      currentEnergyRef.current +=
        (targetEnergyRef.current - currentEnergyRef.current) *
        Math.min(1, dt * 1.8);
      const energy = currentEnergyRef.current;
      const tier = currentTierRef.current;

      ctx.clearRect(0, 0, width, height);

      // 1. Soft flanking silk wisps near viewport edges (Tier 3 & Tier 4)
      for (const wisp of wispPoolRef.current) {
        const shouldShow = tier >= wisp.tierRequired;
        const targetA = shouldShow ? (tier >= 4 ? 0.14 : 0.09) : 0;
        wisp.alpha += (targetA - wisp.alpha) * Math.min(1, dt * 1.4);
        if (wisp.alpha < 0.004) continue;

        wisp.yFrac -= wisp.speed * (0.85 + energy * 0.5) * dt;
        if (wisp.yFrac < -0.18) {
          wisp.yFrac = 1.15;
          wisp.phase = Math.random() * Math.PI * 2;
        }
        wisp.phase += dt * 0.9;

        const baseX =
          wisp.side === -1
            ? width * wisp.offsetFrac
            : width * (1 - wisp.offsetFrac);
        const headY = height * wisp.yFrac;
        const tailY = headY + wisp.length;
        const sway1 = Math.sin(wisp.phase) * 16;
        const sway2 = Math.cos(wisp.phase * 0.8) * 18;
        const [r, g, b] = activePalette[wisp.palette];

        const grad = ctx.createLinearGradient(baseX, headY, baseX, tailY);
        grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0)`);
        grad.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, ${wisp.alpha.toFixed(3)})`);
        grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);

        ctx.save();
        ctx.strokeStyle = grad;
        ctx.lineWidth = tier >= 4 ? 2.1 : 1.5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(baseX + sway1 * 0.4, headY);
        ctx.bezierCurveTo(
          baseX + sway1,
          headY + wisp.length * 0.35,
          baseX - sway2,
          headY + wisp.length * 0.7,
          baseX + sway2 * 0.3,
          tailY
        );
        ctx.stroke();
        ctx.restore();
      }

      // 2. Ambient meadow fireflies (pre-baked sprite drawImage for silky 60fps)
      ctx.save();
      ctx.globalCompositeOperation = isLight ? "source-over" : "lighter";

      for (const f of ambientPoolRef.current) {
        const unlocked = tier >= f.tierRequired;
        const targetA = unlocked ? 0.2 + energy * 0.28 : 0;
        f.alpha += (targetA - f.alpha) * Math.min(1, dt * 1.5);
        if (f.alpha < 0.008) continue;

        f.phase += f.phaseSpeed * dt;
        f.driftPhase += 0.36 * dt;
        // Gently ease vy back toward calm floating speed
        const desiredVy = -(3 + energy * 7);
        f.vy += (desiredVy - f.vy) * Math.min(1, dt * 1.4);

        f.x += (f.vx + Math.sin(f.driftPhase) * f.driftAmp) * dt;
        f.y += f.vy * dt;

        // Soft wrap back into edge-weighted margins
        if (f.y < -28) {
          const nextPos = pickEdgeWeightedPosition(width, height);
          f.y = height + 20;
          f.x = nextPos.x;
        }
        if (f.x < -28) f.x = width + 24;
        if (f.x > width + 28) f.x = -24;

        // Organic slow bioluminescent swell (never abrupt)
        const breath = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(f.phase));
        // Wide quiet sanctuary in the middle: fireflies stay toward the edges & fade almost away if passing through center
        const nx = (f.x - width * 0.5) / Math.max(1, width * 0.32);
        const ny = (f.y - height * 0.48) / Math.max(1, height * 0.26);
        const radialDist = Math.hypot(nx, ny);
        const edgeMask =
          radialDist < 1
            ? 0.04 + 0.96 * Math.pow(radialDist, 2.4)
            : 1;

        const drawAlpha = f.alpha * breath * edgeMask;
        const radius = f.baseRadius * (0.85 + breath * 0.25 + energy * 0.14);
        const sprite = sprites[f.palette];

        ctx.globalAlpha = drawAlpha;
        ctx.drawImage(sprite, f.x - radius, f.y - radius, radius * 2, radius * 2);
      }

      // 3. Celebratory edge-drifting fireflies & subtle wisp trails
      const burstPool = burstPoolRef.current;
      for (let i = burstPool.length - 1; i >= 0; i--) {
        const m = burstPool[i];
        m.life += dt;
        if (m.life >= m.maxLife) {
          burstPool.splice(i, 1);
          continue;
        }
        m.prevX = m.x;
        m.prevY = m.y;

        // Gentle air drag + soft upward buoyancy
        m.vx *= Math.pow(0.32, dt);
        m.vy = m.vy * Math.pow(0.38, dt) - 10 * dt;
        m.x += m.vx * dt;
        m.y += m.vy * dt;

        const p = m.life / m.maxLife;
        const fade = p < 0.16 ? p / 0.16 : Math.pow(1 - (p - 0.16) / 0.84, 1.55);
        const radius = m.radius * (0.65 + (1 - p) * 0.45);

        if (m.isWisp) {
          const [r, g, b] = activePalette[m.palette];
          ctx.globalAlpha = fade * 0.26;
          ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.75)`;
          ctx.lineWidth = 1.3;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(m.prevX, m.prevY);
          ctx.lineTo(m.x, m.y);
          ctx.stroke();
        }

        ctx.globalAlpha = fade * 0.56;
        const sprite = sprites[m.palette];
        ctx.drawImage(sprite, m.x - radius, m.y - radius, radius * 2, radius * 2);
      }

      ctx.restore();
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [active, reducedMotion]);

  if (!active || reducedMotion) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="pointer-events-none fixed inset-0 z-[1]"
    />
  );
});
