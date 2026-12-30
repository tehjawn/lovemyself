"use client";

/**
 * 100% Offline, Ultra-Low-Latency Procedural Web Audio API SFX Engine.
 *
 * Eliminates browser/macOS CoreAudio & Bluetooth spin-up lag by:
 * 1. Unlocking & warming AudioContext globally on pointerdown/keydown (80-150ms BEFORE click fires).
 * 2. Keeping a zero-gain silent keep-alive node running ONLY while actively interacting
 *    (auto-suspending after 45s idle or immediately when the tab hides -> 0% idle battery/CPU).
 * 3. Playing pre-baked PCM AudioBuffers for all high-frequency UI & typing cues (~0.2ms attack).
 */
const IDLE_SUSPEND_MS = 45_000;

class MirrorSfxEngine {
  private ctx: AudioContext | null = null;
  private keepAliveNode: AudioBufferSourceNode | null = null;
  private keepAliveGain: GainNode | null = null;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private gestureHooksInstalled = false;
  private externalAudioActive = false;

  private bufSampleRate = 0;
  private typingBufSampleRate = 0;
  private silentBuf: AudioBuffer | null = null;
  private tickBuf: AudioBuffer | null = null;
  private pulseBuf: AudioBuffer | null = null;
  private cardFlutterBuf: AudioBuffer | null = null;
  private keyDownBuffers: AudioBuffer[] = [];
  private spaceDownBuffers: AudioBuffer[] = [];
  private keyUpBuffer: AudioBuffer | null = null;
  private keyMissBuffer: AudioBuffer | null = null;
  private traceGrainBuf: AudioBuffer | null = null;
  private lastTraceAt = 0;
  private keyVariantCursor = 0;

  public enabled = true;

  constructor() {
    this.installGlobalGestureHooks();
  }

  private installGlobalGestureHooks() {
    if (typeof window === "undefined" || this.gestureHooksInstalled) return;
    this.gestureHooksInstalled = true;

    const onGesture = () => {
      if (!this.enabled) return;
      this.wakeForInteraction();
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        this.suspendQuietly();
      }
    };

    // Passive capture listeners wake CoreAudio on pointerdown/keydown BEFORE click fires
    window.addEventListener("pointerdown", onGesture, {
      passive: true,
      capture: true,
    });
    window.addEventListener("keydown", onGesture, {
      passive: true,
      capture: true,
    });
    window.addEventListener("touchstart", onGesture, {
      passive: true,
      capture: true,
    });
    document.addEventListener("visibilitychange", onVisibility);
  }

  private scheduleIdleSuspend() {
    if (typeof window === "undefined") return;
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => {
      this.idleTimer = null;
      this.suspendQuietly();
    }, IDLE_SUSPEND_MS);
  }

  private startKeepAlive(ctx: AudioContext) {
    if (this.keepAliveNode || !this.silentBuf) return;
    if (typeof document !== "undefined" && document.visibilityState === "hidden") {
      return;
    }
    try {
      const src = ctx.createBufferSource();
      src.buffer = this.silentBuf;
      src.loop = true;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(gain);
      gain.connect(ctx.destination);
      src.start();
      this.keepAliveNode = src;
      this.keepAliveGain = gain;
    } catch {
      // ignore
    }
  }

  private stopKeepAlive() {
    if (this.keepAliveNode) {
      try {
        this.keepAliveNode.stop();
        this.keepAliveNode.disconnect();
      } catch {
        // ignore
      }
      this.keepAliveNode = null;
    }
    if (this.keepAliveGain) {
      try {
        this.keepAliveGain.disconnect();
      } catch {
        // ignore
      }
      this.keepAliveGain = null;
    }
  }

  /** Coordinates with continuous ambient audio so CoreAudio isn't torn down every 45s while music plays */
  setExternalAudioActive(active: boolean) {
    this.externalAudioActive = active;
    if (!active && this.ctx && this.ctx.state === "running") {
      this.scheduleIdleSuspend();
    }
  }

  private suspendQuietly() {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    this.stopKeepAlive();
    if (this.externalAudioActive) {
      // Avoid macOS CoreAudio hardware teardown/re-init glitches while continuous ambient playback is running
      return;
    }
    if (this.ctx && this.ctx.state === "running") {
      this.ctx.suspend().catch(() => {});
    }
  }

  private wakeForInteraction() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.ensureCoreBuffers(ctx);
    this.startKeepAlive(ctx);
    this.scheduleIdleSuspend();
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === "undefined") return null;
    try {
      if (!this.ctx) {
        const Ctor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        try {
          this.ctx = new Ctor({ latencyHint: "interactive" });
        } catch {
          this.ctx = new Ctor();
        }
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      this.ensureCoreBuffers(this.ctx);
      this.startKeepAlive(this.ctx);
      this.scheduleIdleSuspend();
      return this.ctx;
    } catch {
      return null;
    }
  }

  /** Pre-warm AudioContext and bake all PCM buffers (including Quiet Keys) before typing */
  warmUp() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.ensureTypingBuffers(ctx);
  }

  /** Pre-bake tiny core UI PCM buffers once per sampleRate (<0.2ms, zero GC churn) */
  private ensureCoreBuffers(ctx: AudioContext) {
    const sr = ctx.sampleRate;
    if (this.bufSampleRate === sr && this.tickBuf) {
      return;
    }
    this.bufSampleRate = sr;

    // 0. Tiny silent buffer for keeping CoreAudio/Bluetooth warm during active use
    this.silentBuf = ctx.createBuffer(1, 256, sr);

    // 1. Crisp glass tick buffer (base 520Hz -> 374Hz, 0.25ms onset, pitch-shifted via playbackRate)
    {
      const dur = 0.034;
      const len = Math.floor(sr * dur);
      const buf = ctx.createBuffer(1, len, sr);
      const ch = buf.getChannelData(0);
      const attack = Math.max(6, Math.floor(sr * 0.00025));
      let phase = 0;
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const a = i < attack ? i / attack : 1;
        const hz = 520 * Math.pow(0.72, t / 0.032);
        phase += (2 * Math.PI * hz) / sr;
        const env = Math.exp(-t * 115);
        ch[i] = Math.sin(phase) * env * a;
      }
      this.tickBuf = buf;
    }

    // 2. Warm somatic pulse thump buffer (base 175Hz -> 114Hz, 0.35ms onset)
    {
      const dur = 0.115;
      const len = Math.floor(sr * dur);
      const buf = ctx.createBuffer(1, len, sr);
      const ch = buf.getChannelData(0);
      const attack = Math.max(10, Math.floor(sr * 0.00035));
      let phase = 0;
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const a = i < attack ? i / attack : 1;
        const hz = 175 * Math.pow(0.65, t / 0.11);
        phase += (2 * Math.PI * hz) / sr;
        // Soft triangle wave via harmonic blend
        const tri = Math.sin(phase) * 0.85 - Math.sin(phase * 3) * 0.12;
        const env = Math.exp(-t * 34);
        ch[i] = tri * env * a;
      }
      this.pulseBuf = buf;
    }

    // 3. Soft linen-paper card flutter buffer for cardShuffle
    {
      const flutterLen = Math.floor(sr * 0.032);
      const buf = ctx.createBuffer(1, flutterLen, sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < flutterLen; i++) {
        const env = Math.sin((i / flutterLen) * Math.PI);
        data[i] = (Math.random() * 2 - 1) * env;
      }
      this.cardFlutterBuf = buf;
    }
  }

  /** Lazily bake Quiet Keys / Trace tactile buffers only when typing or tracing starts */
  private ensureTypingBuffers(ctx: AudioContext) {
    const sr = ctx.sampleRate;
    if (this.typingBufSampleRate === sr && this.keyDownBuffers.length > 0) {
      return;
    }
    this.typingBufSampleRate = sr;

    // 4. Everglide Oreo tactile switch PCM buffers (6 key variations + 2 spacebars)
    const bakeKey = (spacebar: boolean, jitter: number): AudioBuffer => {
      const dur = spacebar ? 0.068 : 0.05;
      const len = Math.floor(sr * dur);
      const buf = ctx.createBuffer(1, len, sr);
      const ch = buf.getChannelData(0);

      const f0 = (spacebar ? 132 : 184) * jitter;
      const f1 = (spacebar ? 44 : 58) * jitter;
      const popFreq = (spacebar ? 620 : 920) * jitter;
      const capFreq = (spacebar ? 1750 : 2250) * jitter;
      const attackSamples = Math.max(8, Math.floor(sr * 0.0003));

      let bodyPhase = 0;
      let popPhase = 0;
      let capPhase = 0;
      let lpNoise = 0;

      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const attack = i < attackSamples ? i / attackSamples : 1;

        const bodyHz = f1 + (f0 - f1) * Math.exp(-t * (spacebar ? 52 : 68));
        bodyPhase += (2 * Math.PI * bodyHz) / sr;
        const bodyEnv = Math.exp(-t * (spacebar ? 42 : 58));
        const body = Math.sin(bodyPhase) * bodyEnv * 0.62;

        popPhase += (2 * Math.PI * popFreq) / sr;
        const white = Math.random() * 2 - 1;
        lpNoise = lpNoise * 0.68 + white * 0.32;
        const popEnv = Math.exp(-t * (spacebar ? 115 : 155));
        const pop =
          (Math.sin(popPhase) * 0.65 + lpNoise * 0.55) * popEnv * 0.28;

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

    // 5. Ultra-soft nylon switch top-out buffer
    {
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
    }

    // 6. Soft felt-damped wooden knock for mistypes
    {
      const missLen = Math.floor(sr * 0.068);
      const missBuf = ctx.createBuffer(1, missLen, sr);
      const missCh = missBuf.getChannelData(0);
      let missPhase = 0;
      for (let i = 0; i < missLen; i++) {
        const t = i / sr;
        const attack = i < 20 ? i / 20 : 1;
        const hz = 52 + 56 * Math.exp(-t * 48);
        missPhase += (2 * Math.PI * hz) / sr;
        missCh[i] = Math.sin(missPhase) * Math.exp(-t * 38) * attack;
      }
      this.keyMissBuffer = missBuf;
    }

    // 7. Whisper-soft linen paper & graphite glide grain for handwriting Trace mode
    {
      const grainLen = Math.floor(sr * 0.048);
      const grainBuf = ctx.createBuffer(1, grainLen, sr);
      const grainCh = grainBuf.getChannelData(0);
      let lp1 = 0;
      let lp2 = 0;
      let hpPrev = 0;
      for (let i = 0; i < grainLen; i++) {
        const w = Math.random() * 2 - 1;
        // Softly band-shaped pink/linen paper brush texture (~600-2200Hz warmth)
        lp1 = lp1 * 0.78 + w * 0.22;
        lp2 = lp2 * 0.62 + lp1 * 0.38;
        const hp = lp2 - hpPrev * 0.82;
        hpPrev = lp2;
        const env = Math.sin((i / grainLen) * Math.PI);
        grainCh[i] = hp * env * env * 1.45;
      }
      this.traceGrainBuf = grainBuf;
    }
  }

  /** Instant, soft glass tick for sliders, tabs, and subtle toggles (~0.25ms onset) */
  tick(pitch = 520) {
    const ctx = this.ensureContext();
    if (!ctx || !this.tickBuf) return;
    const src = ctx.createBufferSource();
    src.buffer = this.tickBuf;
    src.playbackRate.value = Math.max(0.5, Math.min(2.2, pitch / 520));
    const gain = ctx.createGain();
    gain.gain.value = 0.032;
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(ctx.currentTime);
  }

  /** Instant warm somatic thump for body tension map nodes */
  pulse(intensity: 1 | 2 | 3 = 1) {
    const ctx = this.ensureContext();
    if (!ctx || !this.pulseBuf) return;
    const src = ctx.createBufferSource();
    src.buffer = this.pulseBuf;
    src.playbackRate.value = intensity === 3 ? 1.2 : intensity === 2 ? 1.0 : 0.83;
    const gain = ctx.createGain();
    gain.gain.value = 0.048;
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(ctx.currentTime);
  }

  /** Serene harmonic chord for check-in completion & restraint wins (crisp 5ms onset) */
  chime() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [392.0, 493.88, 587.33, 783.99]; // G major 7 airy triad
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.045;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.036, start + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.58);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.62);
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
      const t = now + i * 0.05;
      osc.type = "sine";
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.032, t + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }

  /** Tactile, whisper-soft linen index card riffle shuffle (reuses cached buffer) */
  cardShuffle() {
    const ctx = this.ensureContext();
    if (!ctx || !this.cardFlutterBuf) return;
    const now = ctx.currentTime;

    const delays = [0.0, 0.044, 0.084, 0.124, 0.164];
    delays.forEach((delay, idx) => {
      const src = ctx.createBufferSource();
      src.buffer = this.cardFlutterBuf;

      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1450 + idx * 140, now + delay);
      filter.Q.setValueAtTime(1.6, now + delay);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now + delay);
      gain.gain.linearRampToValueAtTime(0.026 - idx * 0.002, now + delay + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.03);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now + delay);
    });

    // Soft wooden-desk landing thump as the stack gathers neatly
    const osc = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    const settleAt = now + 0.24;
    osc.type = "sine";
    osc.frequency.setValueAtTime(170, settleAt);
    osc.frequency.exponentialRampToValueAtTime(92, settleAt + 0.085);
    thumpGain.gain.setValueAtTime(0.0001, settleAt);
    thumpGain.gain.linearRampToValueAtTime(0.034, settleAt + 0.006);
    thumpGain.gain.exponentialRampToValueAtTime(0.0001, settleAt + 0.1);
    osc.connect(thumpGain);
    thumpGain.connect(ctx.destination);
    osc.start(settleAt);
    osc.stop(settleAt + 0.11);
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

    let last = 0;
    for (let i = 0; i < totalSamples; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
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
    masterGain.gain.linearRampToValueAtTime(0.042, now + 0.4);
    masterGain.gain.setValueAtTime(0.042, now + Math.max(0.5, durationSec - 0.5));
    masterGain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec + 0.15);

    const hum = ctx.createOscillator();
    const humGain = ctx.createGain();
    hum.type = "sine";
    hum.frequency.setValueAtTime(118, now);
    hum.frequency.exponentialRampToValueAtTime(84, now + durationSec);
    humGain.gain.setValueAtTime(0.0001, now);
    humGain.gain.linearRampToValueAtTime(0.014, now + 0.4);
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

    const clickOsc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    clickOsc.type = "triangle";
    clickOsc.frequency.setValueAtTime(240, now);
    clickOsc.frequency.exponentialRampToValueAtTime(110, now + 0.055);
    clickGain.gain.setValueAtTime(0.04, now);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
    clickOsc.connect(clickGain);
    clickGain.connect(ctx.destination);
    clickOsc.start(now);
    clickOsc.stop(now + 0.08);

    [392.0, 293.66].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + 0.02 + i * 0.065;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.024, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.42);
    });
  }

  /** Tactile unlatch + luminous ascending bloom as the sanctuary unlocks */
  unlockBloom() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const popOsc = ctx.createOscillator();
    const popGain = ctx.createGain();
    popOsc.type = "sine";
    popOsc.frequency.setValueAtTime(310, now);
    popOsc.frequency.exponentialRampToValueAtTime(520, now + 0.04);
    popGain.gain.setValueAtTime(0.028, now);
    popGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
    popOsc.connect(popGain);
    popGain.connect(ctx.destination);
    popOsc.start(now);
    popOsc.stop(now + 0.06);

    const notes = [
      { freq: 392.0, delay: 0.015, dur: 0.6, vol: 0.03 },
      { freq: 493.88, delay: 0.065, dur: 0.66, vol: 0.028 },
      { freq: 587.33, delay: 0.115, dur: 0.72, vol: 0.026 },
      { freq: 783.99, delay: 0.17, dur: 0.8, vol: 0.02 },
    ];
    notes.forEach(({ freq, delay, dur, vol }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + delay;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(vol, start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.04);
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
            { freq: 329.63, delay: 0.0, dur: 0.78, vol: 0.03 },
            { freq: 440.0, delay: 0.075, dur: 0.8, vol: 0.03 },
            { freq: 493.88, delay: 0.15, dur: 0.84, vol: 0.026 },
            { freq: 659.25, delay: 0.19, dur: 0.9, vol: 0.022 },
          ]
        : [
            { freq: 493.88, delay: 0.0, dur: 0.68, vol: 0.026 },
            { freq: 392.0, delay: 0.085, dur: 0.76, vol: 0.028 },
            { freq: 329.63, delay: 0.17, dur: 0.86, vol: 0.032 },
          ];

    notes.forEach(({ freq, delay, dur, vol }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + delay;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(vol, start + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.04);
    });
  }

  /**
   * Instant-response, whisper-quiet Everglide Oreo tactile switch downstroke:
   * Plays a pre-baked physical PCM buffer (1 AudioBufferSourceNode, ~0.3ms onset,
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
    this.ensureTypingBuffers(ctx);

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
      src.playbackRate.value = 0.98 + Math.random() * 0.04;

      const gain = ctx.createGain();
      gain.gain.value = (spacebar ? 0.05 : 0.04) * intensity;

      src.connect(gain);
      gain.connect(ctx.destination);
      src.start(now);
    }

    if (opts?.streakIndex !== undefined && opts.streakIndex >= 0) {
      const pentatonic = [
        261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25,
      ];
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
      toneGain.gain.exponentialRampToValueAtTime(
        0.0001,
        now + (onBeat ? 0.2 : 0.13)
      );
      toneOsc.connect(toneGain);
      toneGain.connect(ctx.destination);
      toneOsc.start(now);
      toneOsc.stop(now + 0.22);

      if (flowLevel >= 4 && opts.streakIndex % 3 === 2) {
        const airOsc = ctx.createOscillator();
        const airGain = ctx.createGain();
        airOsc.type = "sine";
        airOsc.frequency.setValueAtTime(baseNote * 2, now + 0.006);
        airGain.gain.setValueAtTime(0.0001, now + 0.006);
        airGain.gain.linearRampToValueAtTime(0.0038 * intensity, now + 0.014);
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
    this.ensureTypingBuffers(ctx);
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
    this.ensureTypingBuffers(ctx);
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

    const chords: number[][] = [
      [392.0, 493.88, 587.33],
      [440.0, 523.25, 659.25],
      [493.88, 587.33, 739.99],
      [523.25, 659.25, 783.99, 987.77],
    ];
    const notes =
      chords[Math.min(chords.length - 1, Math.max(0, flowLevel - 1))];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + idx * 0.028;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.015, t + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.44);
    });
  }

  /** Warm, pillowy ascending singing-bowl shimmer when reaching a new calm flow tier */
  tierLift(tier: 2 | 3 | 4) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const intervals: Record<2 | 3 | 4, number[]> = {
      2: [392.0, 587.33],
      3: [440.0, 587.33, 659.25],
      4: [523.25, 659.25, 783.99, 987.77],
    };
    const notes = intervals[tier];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + 0.04 + i * 0.065;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.018, start + 0.016);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.65);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.7);
    });
  }

  /** Whisper-quiet firefly wind-chime glint for WPM milestones and Luminous blooms */
  wispSpark() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [1046.5, 1318.51, 1567.98];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.048;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.009, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.46);
    });
  }

  /** Peaceful warm descending resolution when a Tempo session gently concludes */
  tempoResolve() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [392.0, 329.63, 261.63];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.09;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.022, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.65);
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
    gain.gain.linearRampToValueAtTime(accent ? 0.011 : 0.007, now + 0.01);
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

    const notes = [440, 554.37];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.036;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq * 0.96, t);
      osc.frequency.exponentialRampToValueAtTime(freq, t + 0.03);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(i === 0 ? 0.014 : 0.017, t + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  }

  /** Satisfying, calm tactile upward release when sending a grounded message */
  messageSend() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const body = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    body.type = "triangle";
    body.frequency.setValueAtTime(165, now);
    body.frequency.exponentialRampToValueAtTime(240, now + 0.05);
    bodyGain.gain.setValueAtTime(0.0001, now);
    bodyGain.gain.linearRampToValueAtTime(0.026, now + 0.003);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
    body.connect(bodyGain);
    bodyGain.connect(ctx.destination);
    body.start(now);
    body.stop(now + 0.095);

    [392.0, 587.33].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + 0.01 + i * 0.045;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.02, t + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  /** Whisper-soft graphite-on-cotton-paper glide for Calm Trace handwriting mode */
  traceStroke(velocity = 0.5) {
    const nowMs =
      typeof performance !== "undefined" ? performance.now() : Date.now();
    if (nowMs - this.lastTraceAt < 72) return;
    this.lastTraceAt = nowMs;

    const ctx = this.ensureContext();
    if (!ctx) return;
    this.ensureTypingBuffers(ctx);
    if (!this.traceGrainBuf) return;
    const now = ctx.currentTime;
    const v = Math.max(0.1, Math.min(1, velocity));

    const src = ctx.createBufferSource();
    src.buffer = this.traceGrainBuf;
    src.playbackRate.setValueAtTime(
      0.86 + v * 0.32 + (Math.random() - 0.5) * 0.06,
      now
    );

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.01 + v * 0.014, now);

    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  /**
   * Slow, soothing stereo-panned warm singing-bowl tone for bilateral grounding.
   * Uses native Web Audio StereoPannerNode (left -0.78 / right +0.78) - 100% offline.
   */
  bilateralTone(side: "left" | "right") {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Warm open interval (C4 left / D4 right) - calm, meditative, never jarring
    const baseFreq = side === "left" ? 261.63 : 293.66;
    const panVal = side === "left" ? -0.78 : 0.78;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(0.022, now + 0.055);
    master.gain.exponentialRampToValueAtTime(0.0001, now + 0.56);

    if (typeof ctx.createStereoPanner === "function") {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(panVal, now);
      master.connect(panner);
      panner.connect(ctx.destination);
    } else {
      master.connect(ctx.destination);
    }

    const osc1 = ctx.createOscillator();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(baseFreq, now);
    osc1.connect(master);

    // Subtle warm octave overtone for soft resonance
    const osc2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(baseFreq * 1.5, now);
    g2.gain.setValueAtTime(0.18, now);
    osc2.connect(g2);
    g2.connect(master);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.6);
    osc2.stop(now + 0.6);
  }

  /** Warm, quiet 2-note felt settling fifth when finishing a Yearbook chapter */
  chapterSettle() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [
      { freq: 293.66, delay: 0.0, dur: 0.48, vol: 0.022 }, // D4
      { freq: 440.0, delay: 0.085, dur: 0.56, vol: 0.024 }, // A4
    ];
    notes.forEach(({ freq, delay, dur, vol }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + delay;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(vol, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.04);
    });
  }

  /** Lush, unhurried 4-note D-major-9 keepsake chord when completing a full Yearbook */
  yearbookComplete() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [
      { freq: 293.66, delay: 0.0, dur: 0.95, vol: 0.024 }, // D4
      { freq: 369.99, delay: 0.095, dur: 1.0, vol: 0.024 }, // F#4
      { freq: 440.0, delay: 0.19, dur: 1.05, vol: 0.024 }, // A4
      { freq: 659.25, delay: 0.3, dur: 1.25, vol: 0.02 }, // E5
    ];
    notes.forEach(({ freq, delay, dur, vol }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + delay;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(vol, t + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.06);
    });
  }
}

export const sfx = new MirrorSfxEngine();
