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
  [162, 198, 168], // 0: soft sage
  [236, 206, 152], // 1: warm candlelight gold
  [245, 238, 224], // 2: luminous ivory
  [226, 178, 166], // 3: soft rose-gold
];

const LIGHT_PALETTE_RGB: [number, number, number][] = [
  [92, 134, 102], // 0: botanical sage
  [184, 136, 68], // 1: warm sunlit ochre
  [146, 126, 98], // 2: warm linen gold
  [178, 114, 104], // 3: dusty terracotta
];

const MAX_AMBIENT = 44;
const MAX_BURST = 72;
const MAX_WISPS = 9;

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
          const cx = w * 0.5 + (Math.random() - 0.5) * Math.min(280, w * 0.48);
          const cy = h * 0.46 + (Math.random() - 0.5) * 34;
          const palette: 0 | 1 | 2 | 3 =
            tier >= 4
              ? Math.random() > 0.35
                ? 1
                : 2
              : tier === 3
                ? Math.random() > 0.5
                  ? 1
                  : 0
                : 0;
          pool.push({
            x: cx,
            y: cy,
            prevX: cx,
            prevY: cy,
            vx: (Math.random() - 0.5) * 20,
            vy: -(16 + Math.random() * 24),
            life: 0,
            maxLife: 0.75 + Math.random() * 0.45,
            radius: 7 + Math.random() * 6,
            palette,
            isWisp: false,
          });
        }

        // Subtle buoyant lift on nearby ambient fireflies
        for (const f of ambientPoolRef.current) {
          if (f.alpha > 0.05) {
            f.vy = Math.max(-28, f.vy - (1.8 + tier * 0.6));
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
        const cy = h * 0.46;
        const count = tier === 1 ? 8 : tier === 2 ? 13 : tier === 3 ? 18 : 24;
        const pool = burstPoolRef.current;

        for (let i = 0; i < count; i++) {
          if (pool.length >= MAX_BURST) pool.shift();
          const angle =
            (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
          const speed = 34 + Math.random() * (46 + tier * 16);
          const startX = cx + (Math.random() - 0.5) * Math.min(140, w * 0.25);
          const startY = cy + (Math.random() - 0.5) * 20;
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
            vy: Math.sin(angle) * speed * 0.72 - (14 + tier * 4),
            life: 0,
            maxLife: 1.05 + Math.random() * 0.65,
            radius: 9 + Math.random() * (6 + tier * 2),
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
        const count = tier === 4 ? 20 : 14;

        for (let i = 0; i < count; i++) {
          if (pool.length >= MAX_BURST) pool.shift();
          const sx = w * (0.12 + (i / count) * 0.76);
          const sy = h * (0.62 + Math.random() * 0.24);
          pool.push({
            x: sx,
            y: sy,
            prevX: sx,
            prevY: sy,
            vx: (Math.random() - 0.5) * 26,
            vy: -(28 + Math.random() * 34),
            life: 0,
            maxLife: 1.45 + Math.random() * 0.65,
            radius: 12 + Math.random() * 10,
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
        pool.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * 10,
          vy: -(4 + Math.random() * 9),
          baseRadius: 7 + Math.random() * 11,
          phase: Math.random() * Math.PI * 2,
          phaseSpeed: 0.7 + Math.random() * 0.9,
          driftPhase: Math.random() * Math.PI * 2,
          driftAmp: 6 + Math.random() * 14,
          palette,
          tierRequired,
          alpha: tierRequired === 1 ? 0.45 : 0,
        });
      }
      ambientPoolRef.current = pool;
    }

    // Seed soft flanking silk wisps (appear gently at Tier 3 and Tier 4)
    if (wispPoolRef.current.length === 0) {
      const wisps: RisingWisp[] = [];
      for (let i = 0; i < MAX_WISPS; i++) {
        wisps.push({
          side: i % 2 === 0 ? -1 : 1,
          offsetFrac: 0.05 + (i % 4) * 0.048,
          yFrac: Math.random(),
          speed: 0.032 + Math.random() * 0.025,
          phase: Math.random() * Math.PI * 2,
          length: 54 + Math.random() * 48,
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

      // 1. Soft flanking silk wisps (Tier 3 & Tier 4 calm Star Power ambiance)
      for (const wisp of wispPoolRef.current) {
        const shouldShow = tier >= wisp.tierRequired;
        const targetA = shouldShow ? (tier >= 4 ? 0.22 : 0.14) : 0;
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
        const targetA = unlocked ? 0.34 + energy * 0.42 : 0;
        f.alpha += (targetA - f.alpha) * Math.min(1, dt * 1.5);
        if (f.alpha < 0.008) continue;

        f.phase += f.phaseSpeed * dt;
        f.driftPhase += 0.42 * dt;
        // Gently ease vy back toward calm floating speed
        const desiredVy = -(4 + energy * 10);
        f.vy += (desiredVy - f.vy) * Math.min(1, dt * 1.4);

        f.x += (f.vx + Math.sin(f.driftPhase) * f.driftAmp) * dt;
        f.y += f.vy * dt;

        // Soft wrap around viewport edges
        if (f.y < -28) {
          f.y = height + 24;
          f.x = Math.random() * width;
        }
        if (f.x < -28) f.x = width + 24;
        if (f.x > width + 28) f.x = -24;

        // Organic slow bioluminescent swell (never abrupt)
        const breath = 0.48 + 0.52 * (0.5 + 0.5 * Math.sin(f.phase));
        // Softly dim fireflies right behind the central word band so typography stays crystal clear
        const dxCenter = Math.abs(f.x - width * 0.5) / Math.max(1, width * 0.28);
        const dyCenter = Math.abs(f.y - height * 0.46) / Math.max(1, height * 0.14);
        const centerClearance =
          dxCenter < 1 && dyCenter < 1 ? 0.35 + 0.65 * Math.max(dxCenter, dyCenter) : 1;

        const drawAlpha = f.alpha * breath * centerClearance;
        const radius = f.baseRadius * (0.85 + breath * 0.32 + energy * 0.18);
        const sprite = sprites[f.palette];

        ctx.globalAlpha = drawAlpha;
        ctx.drawImage(sprite, f.x - radius, f.y - radius, radius * 2, radius * 2);
      }

      // 3. Celebratory burst fireflies & rising word-completion wisps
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

        // Gentle air drag + soft upward buoyancy like lantern sparks
        m.vx *= Math.pow(0.28, dt);
        m.vy = m.vy * Math.pow(0.36, dt) - 14 * dt;
        m.x += m.vx * dt;
        m.y += m.vy * dt;

        const p = m.life / m.maxLife;
        // Smooth bell curve: quick soft fade-in, long silky dissolve
        const fade = p < 0.14 ? p / 0.14 : Math.pow(1 - (p - 0.14) / 0.86, 1.5);
        const radius = m.radius * (0.65 + (1 - p) * 0.5);

        if (m.isWisp) {
          const [r, g, b] = activePalette[m.palette];
          ctx.globalAlpha = fade * 0.42;
          ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.85)`;
          ctx.lineWidth = 1.6;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(m.prevX, m.prevY);
          ctx.lineTo(m.x, m.y);
          ctx.stroke();
        }

        ctx.globalAlpha = fade * 0.82;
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
