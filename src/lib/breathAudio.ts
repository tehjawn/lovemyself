"use client";

/**
 * 100% Offline Procedural Web Audio Meditation Engine for "Take a Breath".
 * Synthesizes warm Tibetan singing bowls, breath-synced filtered air & harmonic swells,
 * and optional serene ambient soundbeds (Warm Drone, Soft Rain, Ocean Tide) with zero external files.
 */

export type MeditationBedId = "drone" | "rain" | "ocean" | "quiet";
export type BreathPhaseKind = "inhale" | "hold" | "exhale" | "rest";

class BreathMeditationAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bedGain: GainNode | null = null;
  private bedCleanup: (() => void) | null = null;
  private activeBed: MeditationBedId = "drone";
  private muted = false;
  private active = false;
  private noiseBuffer: AudioBuffer | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    try {
      if (!this.ctx) {
        const Ctor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        this.ctx = new Ctor();
      }
      if (this.ctx.state === "suspended") {
        void this.ctx.resume().catch(() => {});
      }
      if (!this.masterGain) {
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0.0001 : 1;
        this.masterGain.connect(this.ctx.destination);
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  /** Lazily synthesize a 4-second seamless pink-tinted noise buffer for breath air, rain, & ocean */
  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.055;
      b6 = white * 0.115926;
    }
    // Gentle crossfade at loop seam so looping is completely seamless
    const seam = Math.min(2048, Math.floor(length / 8));
    for (let i = 0; i < seam; i++) {
      const t = i / seam;
      data[length - seam + i] = data[length - seam + i] * (1 - t) + data[i] * t;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  startSession(bed: MeditationBedId = "drone", muted = false) {
    this.active = true;
    this.muted = muted;
    this.activeBed = bed;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(muted ? 0.0001 : 1, now, 0.12);
    this.startBed(bed);
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    const ctx = this.ctx;
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(muted ? 0.0001 : 1, now, 0.08);
  }

  setBed(bed: MeditationBedId) {
    this.activeBed = bed;
    if (!this.active) return;
    this.startBed(bed);
  }

  private stopBedImmediate(fadeSec = 0.25) {
    if (this.bedCleanup) {
      const cleanup = this.bedCleanup;
      this.bedCleanup = null;
      if (this.ctx && this.bedGain) {
        const now = this.ctx.currentTime;
        this.bedGain.gain.cancelScheduledValues(now);
        this.bedGain.gain.setTargetAtTime(0.0001, now, Math.max(0.04, fadeSec / 3));
        window.setTimeout(cleanup, Math.round(fadeSec * 1000) + 60);
      } else {
        cleanup();
      }
    }
  }

  private startBed(bed: MeditationBedId) {
    this.stopBedImmediate(0.22);
    if (bed === "quiet" || !this.active) return;

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const bedGain = ctx.createGain();
    bedGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    bedGain.connect(this.masterGain);
    this.bedGain = bedGain;

    const nodesToStop: AudioScheduledSourceNode[] = [];
    const nodesToDisconnect: AudioNode[] = [bedGain];

    if (bed === "drone") {
      // Warm grounded D-major-9 meditative harmonic bed (D3, A3, E4) with ultra-slow breathing LFO
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(520, ctx.currentTime);
      filter.connect(bedGain);
      nodesToDisconnect.push(filter);

      const freqs = [
        { f: 146.83, detune: -3, g: 0.24 }, // D3
        { f: 146.83, detune: 3, g: 0.22 }, // D3 gentle chorus
        { f: 220.0, detune: -2, g: 0.16 }, // A3 fifth
        { f: 329.63, detune: 2, g: 0.08 }, // E4 airy ninth
      ];
      for (const spec of freqs) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(spec.f, ctx.currentTime);
        osc.detune.setValueAtTime(spec.detune, ctx.currentTime);
        g.gain.setValueAtTime(spec.g, ctx.currentTime);
        osc.connect(g);
        g.connect(filter);
        osc.start();
        nodesToStop.push(osc);
        nodesToDisconnect.push(g);
      }

      // Gentle 11-second filter shimmer
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = "sine";
      lfo.frequency.setValueAtTime(0.09, ctx.currentTime);
      lfoGain.gain.setValueAtTime(110, ctx.currentTime);
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();
      nodesToStop.push(lfo);
      nodesToDisconnect.push(lfoGain);

      bedGain.gain.linearRampToValueAtTime(0.042, ctx.currentTime + 1.1);
    } else if (bed === "rain") {
      // Warm soft rain wash through dual gentle filters
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);
      src.loop = true;

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = "lowpass";
      lowpass.frequency.setValueAtTime(1250, ctx.currentTime);
      lowpass.Q.setValueAtTime(0.6, ctx.currentTime);

      const highpass = ctx.createBiquadFilter();
      highpass.type = "highpass";
      highpass.frequency.setValueAtTime(240, ctx.currentTime);

      src.connect(highpass);
      highpass.connect(lowpass);
      lowpass.connect(bedGain);
      src.start();
      nodesToStop.push(src);
      nodesToDisconnect.push(highpass, lowpass);

      bedGain.gain.linearRampToValueAtTime(0.11, ctx.currentTime + 1.0);
    } else if (bed === "ocean") {
      // Slow 9.5-second tidal swells
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(420, ctx.currentTime);
      filter.Q.setValueAtTime(0.8, ctx.currentTime);

      const swellGain = ctx.createGain();
      swellGain.gain.setValueAtTime(0.1, ctx.currentTime);

      const lfo = ctx.createOscillator();
      const lfoAmp = ctx.createGain();
      const lfoFilter = ctx.createGain();
      lfo.type = "sine";
      lfo.frequency.setValueAtTime(0.105, ctx.currentTime);
      lfoAmp.gain.setValueAtTime(0.055, ctx.currentTime);
      lfoFilter.gain.setValueAtTime(210, ctx.currentTime);

      lfo.connect(lfoAmp);
      lfoAmp.connect(swellGain.gain);
      lfo.connect(lfoFilter);
      lfoFilter.connect(filter.frequency);

      src.connect(filter);
      filter.connect(swellGain);
      swellGain.connect(bedGain);
      src.start();
      lfo.start();
      nodesToStop.push(src, lfo);
      nodesToDisconnect.push(filter, swellGain, lfoAmp, lfoFilter);

      bedGain.gain.linearRampToValueAtTime(0.85, ctx.currentTime + 1.2);
    }

    this.bedCleanup = () => {
      for (const node of nodesToStop) {
        try {
          node.stop();
        } catch {
          // ignore
        }
      }
      for (const node of nodesToDisconnect) {
        try {
          node.disconnect();
        } catch {
          // ignore
        }
      }
    };
  }

  /**
   * Authentic procedural Tibetan singing bowl (warm bronze harmonic partials + gentle acoustic beating).
   */
  playBowl(variant: "open" | "cycle" | "complete" = "open") {
    if (this.muted || !this.active) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const base = variant === "complete" ? 293.66 : variant === "open" ? 261.63 : 329.63; // D4 / C4 / E4
    const dur = variant === "complete" ? 3.8 : variant === "open" ? 3.0 : 2.1;
    const volScale = variant === "cycle" ? 0.55 : 1.0;

    // Singing bowl partials: fundamental + detuned twin for warm shimmer + ~2.76x bell partial
    const partials = [
      { freq: base, amp: 0.045 * volScale, decay: dur },
      { freq: base + 0.65, amp: 0.032 * volScale, decay: dur * 0.94 },
      { freq: base * 2.0, amp: 0.015 * volScale, decay: dur * 0.65 },
      { freq: base * 2.756, amp: 0.012 * volScale, decay: dur * 0.52 },
    ];

    for (const p of partials) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(p.freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(p.amp, now + 0.045);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + p.decay);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + p.decay + 0.06);
    }

    // Complete variant adds a gentle rising fifth bloom 280ms later
    if (variant === "complete") {
      const bloomStart = now + 0.28;
      const fifthOsc = ctx.createOscillator();
      const fifthGain = ctx.createGain();
      fifthOsc.type = "sine";
      fifthOsc.frequency.setValueAtTime(440.0, bloomStart); // A4
      fifthGain.gain.setValueAtTime(0.0001, bloomStart);
      fifthGain.gain.linearRampToValueAtTime(0.028, bloomStart + 0.08);
      fifthGain.gain.exponentialRampToValueAtTime(0.0001, bloomStart + 3.1);
      fifthOsc.connect(fifthGain);
      fifthGain.connect(this.masterGain);
      fifthOsc.start(bloomStart);
      fifthOsc.stop(bloomStart + 3.2);
    }
  }

  /**
   * Breath-synchronized organic air & warm harmonic cue matched to the exact phase duration.
   */
  playBreathPhase(kind: BreathPhaseKind, durationSec: number) {
    if (this.muted || !this.active) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const dur = Math.max(1.2, durationSec);

    if (kind === "inhale") {
      // Soft rising filtered breeze + warm ascending tone
      const air = ctx.createBufferSource();
      air.buffer = this.getNoiseBuffer(ctx);
      air.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.Q.setValueAtTime(1.4, now);
      filter.frequency.setValueAtTime(220, now);
      filter.frequency.exponentialRampToValueAtTime(520, now + dur * 0.88);

      const airGain = ctx.createGain();
      airGain.gain.setValueAtTime(0.0001, now);
      airGain.gain.linearRampToValueAtTime(0.048, now + dur * 0.55);
      airGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      air.connect(filter);
      filter.connect(airGain);
      airGain.connect(this.masterGain);
      air.start(now);
      air.stop(now + dur + 0.05);

      const tone = ctx.createOscillator();
      const toneGain = ctx.createGain();
      tone.type = "sine";
      tone.frequency.setValueAtTime(220.0, now); // A3 -> D4 gentle rise
      tone.frequency.exponentialRampToValueAtTime(293.66, now + dur * 0.92);
      toneGain.gain.setValueAtTime(0.0001, now);
      toneGain.gain.linearRampToValueAtTime(0.018, now + dur * 0.45);
      toneGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      tone.connect(toneGain);
      toneGain.connect(this.masterGain);
      tone.start(now);
      tone.stop(now + dur + 0.05);
    } else if (kind === "hold") {
      // Weightless, serene crystal shimmer at peak stillness
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(440.0, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.014, now + 0.25);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + Math.min(dur, 2.4));
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + Math.min(dur, 2.5));
    } else if (kind === "exhale") {
      // Long, releasing downward breeze + grounding descent
      const air = ctx.createBufferSource();
      air.buffer = this.getNoiseBuffer(ctx);
      air.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.Q.setValueAtTime(1.2, now);
      filter.frequency.setValueAtTime(460, now);
      filter.frequency.exponentialRampToValueAtTime(165, now + dur * 0.92);

      const airGain = ctx.createGain();
      airGain.gain.setValueAtTime(0.0001, now);
      airGain.gain.linearRampToValueAtTime(0.052, now + 0.45);
      airGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      air.connect(filter);
      filter.connect(airGain);
      airGain.connect(this.masterGain);
      air.start(now);
      air.stop(now + dur + 0.05);

      const tone = ctx.createOscillator();
      const toneGain = ctx.createGain();
      tone.type = "sine";
      tone.frequency.setValueAtTime(293.66, now); // D4 -> A3 soft release
      tone.frequency.exponentialRampToValueAtTime(196.0, now + dur * 0.92);
      toneGain.gain.setValueAtTime(0.0001, now);
      toneGain.gain.linearRampToValueAtTime(0.017, now + 0.35);
      toneGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      tone.connect(toneGain);
      toneGain.connect(this.masterGain);
      tone.start(now);
      tone.stop(now + dur + 0.05);
    } else {
      // Rest phase (empty hold): whisper-soft low grounded tap
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(196.0, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.012, now + 0.18);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.3);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 1.4);
    }
  }

  stopSession() {
    this.active = false;
    this.stopBedImmediate(0.28);
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.0001, now, 0.08);
    }
  }

  getActiveBed(): MeditationBedId {
    return this.activeBed;
  }
}

export const breathAudio = new BreathMeditationAudioEngine();
