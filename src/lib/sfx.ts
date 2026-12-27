"use client";

/**
 * 100% Offline Procedural Web Audio API SFX Engine.
 * Provides whisper-quiet, intentional tactile audio cues without loading any external files.
 */
class MirrorSfxEngine {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === "undefined") return null;
    try {
      if (!this.ctx) {
        const Ctor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new Ctor();
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  /** Soft glass tick for sliders & subtle toggles */
  tick(pitch = 520) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.72, now + 0.032);
    gain.gain.setValueAtTime(0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  /** Warm somatic thump for body tension map nodes */
  pulse(intensity: 1 | 2 | 3 = 1) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const baseFreq = intensity === 3 ? 210 : intensity === 2 ? 175 : 145;
    osc.type = "triangle";
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.65, now + 0.11);
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  /** Serene harmonic chord for check-in completion & restraint wins */
  chime() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [392.0, 493.88, 587.33, 783.99]; // G major 7 airy triad
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.055;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.04, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.65);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.7);
    });
  }

  /** Clean double-tap for marker status elevation */
  statusShift(elevated = true) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = elevated ? [440, 587.33] : [440, 349.23];
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.06;
      osc.type = "sine";
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.035, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }

  /** Tactile, whisper-soft linen index card riffle shuffle */
  cardShuffle() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Create a short filtered noise buffer once for crisp, papery card flutters
    const sampleRate = ctx.sampleRate;
    const flutterLen = Math.floor(sampleRate * 0.032);
    const noiseBuf = ctx.createBuffer(1, flutterLen, sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < flutterLen; i++) {
      // Softly tapered white noise for linen-paper texture
      const env = Math.sin((i / flutterLen) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const delays = [0.0, 0.048, 0.092, 0.136, 0.182];
    delays.forEach((delay, idx) => {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;

      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1450 + idx * 140, now + delay);
      filter.Q.setValueAtTime(1.6, now + delay);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now + delay);
      gain.gain.linearRampToValueAtTime(0.028 - idx * 0.002, now + delay + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.032);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now + delay);
    });

    // Soft wooden-desk landing thump as the stack gathers neatly
    const osc = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    const settleAt = now + 0.27;
    osc.type = "sine";
    osc.frequency.setValueAtTime(170, settleAt);
    osc.frequency.exponentialRampToValueAtTime(92, settleAt + 0.09);
    thumpGain.gain.setValueAtTime(0.0001, settleAt);
    thumpGain.gain.linearRampToValueAtTime(0.036, settleAt + 0.012);
    thumpGain.gain.exponentialRampToValueAtTime(0.0001, settleAt + 0.11);
    osc.connect(thumpGain);
    thumpGain.connect(ctx.destination);
    osc.start(settleAt);
    osc.stop(settleAt + 0.12);
  }

  /** Warm harmonic bloom for transitioning between LoveMyself and LoveOurselves */
  spaceShift(to: "myself" | "ourselves") {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes =
      to === "ourselves"
        ? [
            { freq: 329.63, delay: 0.0, dur: 0.85, vol: 0.032 }, // E4
            { freq: 440.0, delay: 0.09, dur: 0.85, vol: 0.032 }, // A4
            { freq: 493.88, delay: 0.18, dur: 0.9, vol: 0.028 }, // B4
            { freq: 659.25, delay: 0.22, dur: 0.95, vol: 0.024 }, // E5 harmonic shimmer
          ]
        : [
            { freq: 493.88, delay: 0.0, dur: 0.72, vol: 0.028 }, // B4
            { freq: 392.0, delay: 0.1, dur: 0.8, vol: 0.03 }, // G4
            { freq: 329.63, delay: 0.2, dur: 0.92, vol: 0.034 }, // E4 grounded home
          ];

    notes.forEach(({ freq, delay, dur, vol }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + delay;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(vol, start + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.05);
    });
  }
}

export const sfx = new MirrorSfxEngine();
