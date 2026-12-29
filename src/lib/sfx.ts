"use client";

/**
 * 100% Offline Procedural Web Audio API SFX Engine.
 * Provides whisper-quiet, intentional tactile audio cues without loading any external files.
 */
class MirrorSfxEngine {
  private ctx: AudioContext | null = null;
  private keyBufSampleRate = 0;
  private keyDownBuffers: AudioBuffer[] = [];
  private spaceDownBuffers: AudioBuffer[] = [];
  private keyUpBuffer: AudioBuffer | null = null;
  private keyMissBuffer: AudioBuffer | null = null;
  private keyVariantCursor = 0;
  public enabled = true;

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === "undefined") return null;
    try {
      if (!this.ctx) {
        const Ctor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        try {
          this.ctx = new Ctor({ latencyHint: "interactive" });
        } catch {
          this.ctx = new Ctor();
        }
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  /** Pre-warm AudioContext and bake keystroke PCM buffers before the first key is pressed */
  warmUp() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.ensureKeyBuffers(ctx);
  }

  /** Pre-bake zero-latency Everglide Oreo keystroke PCM buffers (runs once, <1ms, zero filter lag) */
  private ensureKeyBuffers(ctx: AudioContext) {
    const sr = ctx.sampleRate;
    if (this.keyBufSampleRate === sr && this.keyDownBuffers.length > 0) return;
    this.keyBufSampleRate = sr;

    const bakeKey = (spacebar: boolean, jitter: number): AudioBuffer => {
      const dur = spacebar ? 0.068 : 0.05;
      const len = Math.floor(sr * dur);
      const buf = ctx.createBuffer(1, len, sr);
      const ch = buf.getChannelData(0);

      const f0 = (spacebar ? 132 : 184) * jitter;
      const f1 = (spacebar ? 44 : 58) * jitter;
      const popFreq = (spacebar ? 620 : 920) * jitter;
      const capFreq = (spacebar ? 1750 : 2250) * jitter;
      const attackSamples = Math.max(8, Math.floor(sr * 0.00035)); // ~0.35ms crisp tactile onset

      let bodyPhase = 0;
      let popPhase = 0;
      let capPhase = 0;
      let lpNoise = 0;

      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const attack = i < attackSamples ? i / attackSamples : 1;

        // 1. Creamy deskmat / nylon housing pitch-drop body
        const bodyHz = f1 + (f0 - f1) * Math.exp(-t * (spacebar ? 52 : 68));
        bodyPhase += (2 * Math.PI * bodyHz) / sr;
        const bodyEnv = Math.exp(-t * (spacebar ? 42 : 58));
        const body = Math.sin(bodyPhase) * bodyEnv * 0.62;

        // 2. Rounded marbly POM-stem tactile bump pop
        popPhase += (2 * Math.PI * popFreq) / sr;
        const white = Math.random() * 2 - 1;
        lpNoise = lpNoise * 0.68 + white * 0.32;
        const popEnv = Math.exp(-t * (spacebar ? 115 : 155));
        const pop = (Math.sin(popPhase) * 0.65 + lpNoise * 0.55) * popEnv * 0.28;

        // 3. Soft thick-PBT keycap micro-transient
        capPhase += (2 * Math.PI * capFreq) / sr;
        const capEnv = Math.exp(-t * 360);
        const cap = (Math.sin(capPhase) * 0.5 + white * 0.5) * capEnv * 0.09;

        const tailFade = i > len - 64 ? (len - i) / 64 : 1;
        ch[i] = Math.tanh((body + pop + cap) * 1.15) * attack * tailFade;
      }
      return buf;
    };

    const jitters = [0.95, 0.98, 1.0, 1.02, 1.05, 0.97];
    this.keyDownBuffers = jitters.map((j) => bakeKey(false, j));
    this.spaceDownBuffers = [bakeKey(true, 0.97), bakeKey(true, 1.03)];

    // Ultra-soft nylon switch top-out buffer
    const upLen = Math.floor(sr * 0.018);
    const upBuf = ctx.createBuffer(1, upLen, sr);
    const upCh = upBuf.getChannelData(0);
    let upPhase = 0;
    for (let i = 0; i < upLen; i++) {
      const t = i / sr;
      const attack = i < 10 ? i / 10 : 1;
      upPhase += (2 * Math.PI * 1620) / sr;
      const white = Math.random() * 2 - 1;
      upCh[i] =
        (Math.sin(upPhase) * 0.55 + white * 0.35) *
        Math.exp(-t * 250) *
        attack *
        0.5;
    }
    this.keyUpBuffer = upBuf;

    // Soft felt-damped wooden knock for mistypes
    const missLen = Math.floor(sr * 0.068);
    const missBuf = ctx.createBuffer(1, missLen, sr);
    const missCh = missBuf.getChannelData(0);
    let missPhase = 0;
    for (let i = 0; i < missLen; i++) {
      const t = i / sr;
      const attack = i < 24 ? i / 24 : 1;
      const hz = 52 + 56 * Math.exp(-t * 48);
      missPhase += (2 * Math.PI * hz) / sr;
      missCh[i] = Math.sin(missPhase) * Math.exp(-t * 38) * attack;
    }
    this.keyMissBuffer = missBuf;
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

  /** Soft warm hearth-like paper-burn rustle with a stop() handle for instant Undo */
  startEmberBurn(durationSec = 5.5): () => void {
    const ctx = this.ensureContext();
    if (!ctx) return () => {};
    const now = ctx.currentTime;

    const sampleRate = ctx.sampleRate;
    const totalSamples = Math.floor(sampleRate * (durationSec + 0.4));
    const noiseBuf = ctx.createBuffer(1, totalSamples, sampleRate);
    const data = noiseBuf.getChannelData(0);

    // Warm filtered paper crackle + soft ember bed
    let last = 0;
    for (let i = 0; i < totalSamples; i++) {
      const white = Math.random() * 2 - 1;
      // Low-pass brownian rustle
      last = (last + 0.04 * white) / 1.04;
      // Occasional tiny crisp paper spark
      const spark = Math.random() > 0.9988 ? (Math.random() * 2 - 1) * 0.45 : 0;
      data[i] = last * 2.2 + spark;
    }

    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(620, now);
    filter.frequency.linearRampToValueAtTime(920, now + durationSec);
    filter.Q.setValueAtTime(0.85, now);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.gain.linearRampToValueAtTime(0.042, now + 0.55);
    masterGain.gain.setValueAtTime(0.042, now + Math.max(0.6, durationSec - 0.5));
    masterGain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec + 0.15);

    // Subtle warm low hearth tone underneath
    const hum = ctx.createOscillator();
    const humGain = ctx.createGain();
    hum.type = "sine";
    hum.frequency.setValueAtTime(118, now);
    hum.frequency.exponentialRampToValueAtTime(84, now + durationSec);
    humGain.gain.setValueAtTime(0.0001, now);
    humGain.gain.linearRampToValueAtTime(0.014, now + 0.5);
    humGain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec + 0.1);

    src.connect(filter);
    filter.connect(masterGain);
    masterGain.connect(ctx.destination);

    hum.connect(humGain);
    humGain.connect(ctx.destination);

    src.start(now);
    src.stop(now + durationSec + 0.25);
    hum.start(now);
    hum.stop(now + durationSec + 0.2);

    let stopped = false;
    return () => {
      if (stopped) return;
      stopped = true;
      try {
        const t = ctx.currentTime;
        masterGain.gain.cancelScheduledValues(t);
        masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), t);
        masterGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
        humGain.gain.cancelScheduledValues(t);
        humGain.gain.setValueAtTime(Math.max(0.0001, humGain.gain.value), t);
        humGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
        src.stop(t + 0.16);
        hum.stop(t + 0.16);
      } catch {
        // already stopped
      }
    };
  }

  /** Tactile soft wooden latch + descending hush when Privacy Lock closes */
  lockLatch() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Gentle wooden latch click
    const clickOsc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    clickOsc.type = "triangle";
    clickOsc.frequency.setValueAtTime(240, now);
    clickOsc.frequency.exponentialRampToValueAtTime(110, now + 0.06);
    clickGain.gain.setValueAtTime(0.045, now);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    clickOsc.connect(clickGain);
    clickGain.connect(ctx.destination);
    clickOsc.start(now);
    clickOsc.stop(now + 0.085);

    // Warm grounding fifth settling down
    [392.0, 293.66].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + 0.04 + i * 0.075;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.026, t + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.46);
    });
  }

  /** Tactile unlatch + luminous ascending bloom as the sanctuary unlocks */
  unlockBloom() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Tiny crisp unlatch pop
    const popOsc = ctx.createOscillator();
    const popGain = ctx.createGain();
    popOsc.type = "sine";
    popOsc.frequency.setValueAtTime(310, now);
    popOsc.frequency.exponentialRampToValueAtTime(520, now + 0.045);
    popGain.gain.setValueAtTime(0.03, now);
    popGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    popOsc.connect(popGain);
    popGain.connect(ctx.destination);
    popOsc.start(now);
    popOsc.stop(now + 0.065);

    // Luminous airy ascending chord
    const notes = [
      { freq: 392.0, delay: 0.04, dur: 0.65, vol: 0.032 }, // G4
      { freq: 493.88, delay: 0.095, dur: 0.72, vol: 0.03 }, // B4
      { freq: 587.33, delay: 0.15, dur: 0.78, vol: 0.028 }, // D5
      { freq: 783.99, delay: 0.21, dur: 0.88, vol: 0.022 }, // G5
    ];
    notes.forEach(({ freq, delay, dur, vol }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + delay;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(vol, start + 0.035);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.05);
    });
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

  /**
   * Instant-response, whisper-quiet Everglide Oreo tactile switch downstroke:
   * Plays a pre-baked physical PCM buffer (1 AudioBufferSourceNode, ~0.35ms onset,
   * zero filter group delay, calibrated to calm low volume).
   */
  keyThock(opts?: {
    spacebar?: boolean;
    streakIndex?: number;
    onBeat?: boolean;
    intensity?: number;
    flowLevel?: 1 | 2 | 3 | 4;
  }) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.ensureKeyBuffers(ctx);

    const now = ctx.currentTime;
    const spacebar = Boolean(opts?.spacebar);
    const onBeat = Boolean(opts?.onBeat);
    const intensity = opts?.intensity ?? 1;
    const flowLevel = opts?.flowLevel ?? 1;

    const pool = spacebar ? this.spaceDownBuffers : this.keyDownBuffers;
    const buf = pool[this.keyVariantCursor++ % pool.length];
    if (buf) {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      // Subtle playback-rate micro-variation keeps fast typing feeling physically organic
      src.playbackRate.value = 0.98 + Math.random() * 0.04;

      const gain = ctx.createGain();
      gain.gain.value = (spacebar ? 0.05 : 0.04) * intensity;

      src.connect(gain);
      gain.connect(ctx.destination);
      src.start(now);
    }

    // Optional whisper-quiet pentatonic kalimba resonance (crisp 2ms onset, soft tail)
    if (opts?.streakIndex !== undefined && opts.streakIndex >= 0) {
      const pentatonic = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];
      const baseNote = pentatonic[opts.streakIndex % pentatonic.length];
      const freq = onBeat ? baseNote * 1.5 : baseNote;
      const flowBoost = 1 + (flowLevel - 1) * 0.1;
      const toneOsc = ctx.createOscillator();
      const toneGain = ctx.createGain();
      toneOsc.type = "sine";
      toneOsc.frequency.setValueAtTime(freq, now);
      toneGain.gain.setValueAtTime(0.0001, now);
      toneGain.gain.linearRampToValueAtTime(
        (onBeat ? 0.01 : 0.0062) * intensity * flowBoost,
        now + 0.0025
      );
      toneGain.gain.exponentialRampToValueAtTime(0.0001, now + (onBeat ? 0.2 : 0.13));
      toneOsc.connect(toneGain);
      toneGain.connect(ctx.destination);
      toneOsc.start(now);
      toneOsc.stop(now + 0.22);

      // At Luminous Tier 4, add an ultra-soft airy octave shimmer on every 3rd keystroke
      if (flowLevel >= 4 && opts.streakIndex % 3 === 2) {
        const airOsc = ctx.createOscillator();
        const airGain = ctx.createGain();
        airOsc.type = "sine";
        airOsc.frequency.setValueAtTime(baseNote * 2, now + 0.006);
        airGain.gain.setValueAtTime(0.0001, now + 0.006);
        airGain.gain.linearRampToValueAtTime(0.0038 * intensity, now + 0.016);
        airGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
        airOsc.connect(airGain);
        airGain.connect(ctx.destination);
        airOsc.start(now + 0.006);
        airOsc.stop(now + 0.24);
      }
    }
  }

  /** Ultra-subtle nylon-housing switch top-out on keyup */
  keyUp() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.ensureKeyBuffers(ctx);
    if (!this.keyUpBuffer) return;

    const src = ctx.createBufferSource();
    src.buffer = this.keyUpBuffer;
    src.playbackRate.value = 0.96 + Math.random() * 0.08;
    const gain = ctx.createGain();
    gain.gain.value = 0.008;
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(ctx.currentTime);
  }

  /** Soft felt-damped wooden knock for a mistyped letter or missed cadence */
  keyMiss() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.ensureKeyBuffers(ctx);
    if (!this.keyMissBuffer) return;

    const src = ctx.createBufferSource();
    src.buffer = this.keyMissBuffer;
    const gain = ctx.createGain();
    gain.gain.value = 0.028;
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(ctx.currentTime);
  }

  /** Soft settle + warm wood-marimba bloom when completing a concept word */
  wordBloom(flowLevel = 1) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Gentle low settle
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = "triangle";
    sub.frequency.setValueAtTime(124, now);
    sub.frequency.exponentialRampToValueAtTime(52, now + 0.08);
    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(0.032, now + 0.003);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.11);

    // Warm resonant triad that subtly brightens as flow climbs (1 -> 4)
    const chords: number[][] = [
      [392.0, 493.88, 587.33], // G major
      [440.0, 523.25, 659.25], // A minor 7 warmth
      [493.88, 587.33, 739.99], // B minor / D6 lift
      [523.25, 659.25, 783.99, 987.77], // Cmaj7 luminous bloom
    ];
    const notes = chords[Math.min(chords.length - 1, Math.max(0, flowLevel - 1))];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + idx * 0.032;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.015, t + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.46);
    });
  }

  /** Warm, pillowy ascending singing-bowl shimmer when reaching a new calm flow tier */
  tierLift(tier: 2 | 3 | 4) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const intervals: Record<2 | 3 | 4, number[]> = {
      2: [392.0, 587.33], // G4 -> D5 open fifth
      3: [440.0, 587.33, 659.25], // A4 -> D5 -> E5 warm sus
      4: [523.25, 659.25, 783.99, 987.77], // Cmaj7 luminous cap
    };
    const notes = intervals[tier];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + 0.08 + i * 0.075;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.018, start + 0.045);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.72);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.76);
    });
  }

  /** Whisper-quiet firefly wind-chime glint for WPM milestones and Luminous blooms */
  wispSpark() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [1046.5, 1318.51, 1567.98]; // C6, E6, G6 airy chime glint
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.055;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.009, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.48);
    });
  }

  /** Peaceful warm descending resolution when a Tempo session gently concludes */
  tempoResolve() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [392.0, 329.63, 261.63]; // G4 -> E4 -> C4 restful cadence
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.11;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.022, t + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.7);
    });
  }

  /** Ultra-soft, low-energy warm sine swell for optional Tempo pulse (off by default) */
  cadenceBeat(accent = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(accent ? 96 : 82, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.09);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(accent ? 0.011 : 0.007, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  /** Whisper-soft muted glass arrival tap for incoming scenario messages */
  messageArrive() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const notes = [440, 554.37]; // A4 -> C#5 gentle warm interval
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.042;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq * 0.96, t);
      osc.frequency.exponentialRampToValueAtTime(freq, t + 0.035);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(i === 0 ? 0.014 : 0.017, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }

  /** Satisfying, calm tactile upward release when sending a grounded message */
  messageSend() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Subtle soft low thump release
    const body = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    body.type = "triangle";
    body.frequency.setValueAtTime(165, now);
    body.frequency.exponentialRampToValueAtTime(240, now + 0.055);
    bodyGain.gain.setValueAtTime(0.0001, now);
    bodyGain.gain.linearRampToValueAtTime(0.026, now + 0.01);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    body.connect(bodyGain);
    bodyGain.connect(ctx.destination);
    body.start(now);
    body.stop(now + 0.1);

    // Warm airy open fifth lift (G4 -> D5)
    [392.0, 587.33].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + 0.02 + i * 0.055;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.02, t + 0.022);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.42);
    });
  }
}

export const sfx = new MirrorSfxEngine();
