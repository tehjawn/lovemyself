"use client";

/**
 * 100% Offline Procedural Web Audio Meditation Engine for "Take a Breath".
 * Synthesizes warm Tibetan singing bowls, breath-synced filtered air & harmonic swells,
 * and 6 serene ambient soundscapes (Looping Rain Drum Melody, Evening Forest, Soft Rain
 * with droplets, Ocean Tide, Warm Drone, and Bells Only) through a warm stereo reverb.
 */

export type MeditationBedId =
  | "rain_drum"
  | "forest"
  | "rain"
  | "ocean"
  | "drone"
  | "quiet";

export type BreathPhaseKind = "inhale" | "hold" | "exhale" | "rest";

// Meditative D-minor / Dorian pentatonic tongue-drum melody (Hz) - serene, looping, zero harshness
const RAIN_DRUM_MELODY: { freq: number; beatMs: number; pan: number; amp: number }[] = [
  { freq: 293.66, beatMs: 1850, pan: -0.22, amp: 0.085 }, // D4 (grounded root)
  { freq: 440.0, beatMs: 1550, pan: 0.18, amp: 0.072 }, // A4
  { freq: 392.0, beatMs: 2100, pan: -0.1, amp: 0.075 }, // G4
  { freq: 349.23, beatMs: 1650, pan: 0.25, amp: 0.07 }, // F4
  { freq: 523.25, beatMs: 2250, pan: -0.24, amp: 0.068 }, // C5 (gentle lift)
  { freq: 440.0, beatMs: 1700, pan: 0.14, amp: 0.072 }, // A4
  { freq: 392.0, beatMs: 1600, pan: -0.16, amp: 0.068 }, // G4
  { freq: 293.66, beatMs: 2650, pan: 0.05, amp: 0.082 }, // D4 (warm resolution)
];

const DROPLET_FREQS = [587.33, 659.25, 783.99, 880.0, 1046.5];

class BreathMeditationAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private voiceDuckGain: GainNode | null = null;
  private reverb: ConvolverNode | null = null;
  private reverbSend: GainNode | null = null;
  private bedGain: GainNode | null = null;
  private bedCleanup: (() => void) | null = null;
  private activeBed: MeditationBedId = "rain_drum";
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
      if (!this.voiceDuckGain) {
        this.voiceDuckGain = this.ctx.createGain();
        this.voiceDuckGain.gain.value = 1;
        this.voiceDuckGain.connect(this.masterGain);
      }
      if (!this.reverb || !this.reverbSend) {
        this.reverb = this.ctx.createConvolver();
        this.reverb.buffer = this.createStereoReverb(this.ctx, 3.6);
        this.reverbSend = this.ctx.createGain();
        this.reverbSend.gain.value = 0.52;

        const reverbTone = this.ctx.createBiquadFilter();
        reverbTone.type = "lowpass";
        reverbTone.frequency.value = 1900;

        this.reverbSend.connect(this.reverb);
        this.reverb.connect(reverbTone);
        reverbTone.connect(this.voiceDuckGain);
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private createStereoReverb(ctx: AudioContext, seconds = 3.6): AudioBuffer {
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const impulse = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const decay = Math.pow(1 - i / len, 2.8);
        data[i] = (Math.random() * 2 - 1) * decay * 0.42;
      }
    }
    return impulse;
  }

  /** Lazily synthesize a 4-second seamless pink-tinted noise buffer for breath air, rain, forest, & ocean */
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
    const seam = Math.min(2048, Math.floor(length / 8));
    for (let i = 0; i < seam; i++) {
      const t = i / seam;
      data[length - seam + i] = data[length - seam + i] * (1 - t) + data[i] * t;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  startSession(bed: MeditationBedId = "rain_drum", muted = false) {
    this.active = true;
    this.muted = muted;
    this.activeBed = bed;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(muted ? 0.0001 : 1, now, 0.14);
    this.setVoiceDuck(false);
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

  /** Gently lowers ambient/melody volume while soft TTS cues speak */
  setVoiceDuck(ducked: boolean) {
    if (!this.ctx || !this.voiceDuckGain) return;
    const now = this.ctx.currentTime;
    this.voiceDuckGain.gain.cancelScheduledValues(now);
    this.voiceDuckGain.gain.setTargetAtTime(ducked ? 0.42 : 1.0, now, 0.18);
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

  /** Synthesize one warm steel-tongue / rain-drum note through stereo reverb */
  private playRainDrumNote(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    pan: number,
    amp: number
  ) {
    const now = ctx.currentTime;
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(pan, now);
    panner.connect(dest);
    if (this.reverbSend) panner.connect(this.reverbSend);

    // Warm hollow fundamental + soft octave/overtone mallet ring
    const partials = [
      { mult: 1.0, gain: amp, decay: 2.9 },
      { mult: 2.0, gain: amp * 0.28, decay: 1.45 },
      { mult: 2.98, gain: amp * 0.08, decay: 0.65 },
    ];

    for (const p of partials) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq * p.mult, now);
      // Tiny warm downward pitch settle (characteristic of a steel tongue drum strike)
      osc.frequency.exponentialRampToValueAtTime(freq * p.mult * 0.997, now + 0.18);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(p.gain, now + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, now + p.decay);
      osc.connect(g);
      g.connect(panner);
      osc.start(now);
      osc.stop(now + p.decay + 0.06);
    }
  }

  /** Synthesize a single organic water droplet plink */
  private playRainDroplet(ctx: AudioContext, dest: AudioNode) {
    const now = ctx.currentTime;
    const base = DROPLET_FREQS[Math.floor(Math.random() * DROPLET_FREQS.length)];
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime((Math.random() * 2 - 1) * 0.72, now);

    osc.type = "sine";
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.42, now + 0.055);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.012 + Math.random() * 0.009, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    osc.connect(g);
    g.connect(panner);
    panner.connect(dest);
    if (this.reverbSend) panner.connect(this.reverbSend);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  /** Synthesize a distant, gentle twilight woodland bird/flute trill */
  private playWoodlandCall(ctx: AudioContext, dest: AudioNode) {
    const now = ctx.currentTime;
    const baseNotes = [1174.66, 1318.51, 1567.98]; // D6, E6, G6 (distant, quiet)
    const startFreq = baseNotes[Math.floor(Math.random() * baseNotes.length)];
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime((Math.random() * 2 - 1) * 0.65, now);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1900, now);
    panner.connect(filter);
    filter.connect(dest);
    if (this.reverbSend) filter.connect(this.reverbSend);

    // Soft two-note woodland call
    [0, 0.24].forEach((offset, idx) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      const f = idx === 0 ? startFreq : startFreq * 0.89;
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * (idx === 0 ? 1.06 : 0.96), t + 0.19);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.0085, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      osc.connect(g);
      g.connect(panner);
      osc.start(t);
      osc.stop(t + 0.32);
    });
  }

  private startBed(bed: MeditationBedId) {
    this.stopBedImmediate(0.24);
    if (bed === "quiet" || !this.active) return;

    const ctx = this.ensureContext();
    if (!ctx || !this.voiceDuckGain) return;

    const bedGain = ctx.createGain();
    bedGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    bedGain.connect(this.voiceDuckGain);
    this.bedGain = bedGain;

    let bedAlive = true;
    const nodesToStop: AudioScheduledSourceNode[] = [];
    const nodesToDisconnect: AudioNode[] = [bedGain];
    const timers: number[] = [];

    const scheduleTimer = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        if (bedAlive && this.active) fn();
      }, ms);
      timers.push(id);
    };

    const attachSoftRainLayer = (targetGain: number) => {
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);
      src.loop = true;

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = "lowpass";
      lowpass.frequency.setValueAtTime(1180, ctx.currentTime);
      lowpass.Q.setValueAtTime(0.55, ctx.currentTime);

      const highpass = ctx.createBiquadFilter();
      highpass.type = "highpass";
      highpass.frequency.setValueAtTime(240, ctx.currentTime);

      const layerGain = ctx.createGain();
      layerGain.gain.setValueAtTime(targetGain, ctx.currentTime);

      src.connect(highpass);
      highpass.connect(lowpass);
      lowpass.connect(layerGain);
      layerGain.connect(bedGain);
      src.start();
      nodesToStop.push(src);
      nodesToDisconnect.push(highpass, lowpass, layerGain);
    };

    if (bed === "rain_drum") {
      // Soft rain backdrop + looping meditative pentatonic rain-drum melody
      attachSoftRainLayer(0.085);

      let stepIdx = 0;
      const playNextDrum = () => {
        if (!bedAlive || !this.active) return;
        const step = RAIN_DRUM_MELODY[stepIdx % RAIN_DRUM_MELODY.length];
        stepIdx += 1;
        // Subtle organic variation on repeats so the loop feels alive and unhurried
        const freq =
          stepIdx > RAIN_DRUM_MELODY.length && Math.random() < 0.22
            ? step.freq * 1.5
            : step.freq;
        this.playRainDrumNote(ctx, bedGain, freq, step.pan, step.amp);
        const jitter = (Math.random() - 0.5) * 260;
        scheduleTimer(playNextDrum, Math.max(1200, step.beatMs + jitter));
      };
      scheduleTimer(playNextDrum, 650);

      bedGain.gain.linearRampToValueAtTime(1.0, ctx.currentTime + 1.1);
    } else if (bed === "forest") {
      // Swaying stereo pine canopy breeze + distant evening woodland ambience
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);
      src.loop = true;

      const breezeFilter = ctx.createBiquadFilter();
      breezeFilter.type = "bandpass";
      breezeFilter.frequency.setValueAtTime(480, ctx.currentTime);
      breezeFilter.Q.setValueAtTime(0.9, ctx.currentTime);

      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(0, ctx.currentTime);

      const breezeGain = ctx.createGain();
      breezeGain.gain.setValueAtTime(0.12, ctx.currentTime);

      // Slow 14-second canopy wind sway
      const windLfo = ctx.createOscillator();
      const windFreqDepth = ctx.createGain();
      const windPanDepth = ctx.createGain();
      windLfo.type = "sine";
      windLfo.frequency.setValueAtTime(0.072, ctx.currentTime);
      windFreqDepth.gain.setValueAtTime(210, ctx.currentTime);
      windPanDepth.gain.setValueAtTime(0.45, ctx.currentTime);

      windLfo.connect(windFreqDepth);
      windFreqDepth.connect(breezeFilter.frequency);
      windLfo.connect(windPanDepth);
      windPanDepth.connect(panner.pan);

      src.connect(breezeFilter);
      breezeFilter.connect(breezeGain);
      breezeGain.connect(panner);
      panner.connect(bedGain);

      // Subtle warm low woodland earth drone (A2)
      const earth = ctx.createOscillator();
      const earthGain = ctx.createGain();
      earth.type = "sine";
      earth.frequency.setValueAtTime(110.0, ctx.currentTime);
      earthGain.gain.setValueAtTime(0.012, ctx.currentTime);
      earth.connect(earthGain);
      earthGain.connect(bedGain);

      src.start();
      windLfo.start();
      earth.start();
      nodesToStop.push(src, windLfo, earth);
      nodesToDisconnect.push(
        breezeFilter,
        breezeGain,
        panner,
        windFreqDepth,
        windPanDepth,
        earthGain
      );

      // Occasional distant twilight bird/woodland call every 6.5 - 12s
      const scheduleBird = () => {
        if (!bedAlive || !this.active) return;
        this.playWoodlandCall(ctx, bedGain);
        scheduleTimer(scheduleBird, 6500 + Math.random() * 5500);
      };
      scheduleTimer(scheduleBird, 2400);

      bedGain.gain.linearRampToValueAtTime(1.0, ctx.currentTime + 1.2);
    } else if (bed === "rain") {
      attachSoftRainLayer(0.115);

      // Gentle random rain droplets every 1.1 - 2.9s
      const scheduleDrop = () => {
        if (!bedAlive || !this.active) return;
        this.playRainDroplet(ctx, bedGain);
        scheduleTimer(scheduleDrop, 1100 + Math.random() * 1800);
      };
      scheduleTimer(scheduleDrop, 1200);

      bedGain.gain.linearRampToValueAtTime(1.0, ctx.currentTime + 1.0);
    } else if (bed === "ocean") {
      // Slow 9.5-second rolling stereo surf
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(420, ctx.currentTime);
      filter.Q.setValueAtTime(0.8, ctx.currentTime);

      const swellGain = ctx.createGain();
      swellGain.gain.setValueAtTime(0.1, ctx.currentTime);

      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(0, ctx.currentTime);

      const lfo = ctx.createOscillator();
      const lfoAmp = ctx.createGain();
      const lfoFilter = ctx.createGain();
      const lfoPan = ctx.createGain();
      lfo.type = "sine";
      lfo.frequency.setValueAtTime(0.105, ctx.currentTime);
      lfoAmp.gain.setValueAtTime(0.058, ctx.currentTime);
      lfoFilter.gain.setValueAtTime(220, ctx.currentTime);
      lfoPan.gain.setValueAtTime(0.28, ctx.currentTime);

      lfo.connect(lfoAmp);
      lfoAmp.connect(swellGain.gain);
      lfo.connect(lfoFilter);
      lfoFilter.connect(filter.frequency);
      lfo.connect(lfoPan);
      lfoPan.connect(panner.pan);

      src.connect(filter);
      filter.connect(swellGain);
      swellGain.connect(panner);
      panner.connect(bedGain);
      src.start();
      lfo.start();
      nodesToStop.push(src, lfo);
      nodesToDisconnect.push(
        filter,
        swellGain,
        panner,
        lfoAmp,
        lfoFilter,
        lfoPan
      );

      bedGain.gain.linearRampToValueAtTime(0.85, ctx.currentTime + 1.2);
    } else if (bed === "drone") {
      // Warm grounded D-major-9 meditative harmonic bed (D3, A3, E4) with slow breathing LFO
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(520, ctx.currentTime);
      filter.connect(bedGain);
      nodesToDisconnect.push(filter);

      const freqs = [
        { f: 146.83, detune: -3, g: 0.24 },
        { f: 146.83, detune: 3, g: 0.22 },
        { f: 220.0, detune: -2, g: 0.16 },
        { f: 329.63, detune: 2, g: 0.08 },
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
    }

    this.bedCleanup = () => {
      bedAlive = false;
      for (const id of timers) window.clearTimeout(id);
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
    if (!ctx || !this.voiceDuckGain) return;
    const now = ctx.currentTime;

    const base =
      variant === "complete" ? 293.66 : variant === "open" ? 261.63 : 329.63;
    const dur = variant === "complete" ? 3.8 : variant === "open" ? 3.0 : 2.1;
    const volScale = variant === "cycle" ? 0.55 : 1.0;

    const partials = [
      { freq: base, amp: 0.036 * volScale, decay: dur },
      { freq: base + 0.65, amp: 0.025 * volScale, decay: dur * 0.94 },
      { freq: base * 2.0, amp: 0.011 * volScale, decay: dur * 0.65 },
      { freq: base * 2.756, amp: 0.008 * volScale, decay: dur * 0.52 },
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
      gain.connect(this.voiceDuckGain);
      if (this.reverbSend) gain.connect(this.reverbSend);
      osc.start(now);
      osc.stop(now + p.decay + 0.06);
    }

    if (variant === "complete") {
      const bloomStart = now + 0.28;
      const fifthOsc = ctx.createOscillator();
      const fifthGain = ctx.createGain();
      fifthOsc.type = "sine";
      fifthOsc.frequency.setValueAtTime(440.0, bloomStart);
      fifthGain.gain.setValueAtTime(0.0001, bloomStart);
      fifthGain.gain.linearRampToValueAtTime(0.028, bloomStart + 0.08);
      fifthGain.gain.exponentialRampToValueAtTime(0.0001, bloomStart + 3.1);
      fifthOsc.connect(fifthGain);
      fifthGain.connect(this.voiceDuckGain);
      if (this.reverbSend) fifthGain.connect(this.reverbSend);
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
    if (!ctx || !this.voiceDuckGain) return;
    const now = ctx.currentTime;
    const dur = Math.max(1.2, durationSec);

    if (kind === "inhale") {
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
      airGain.gain.linearRampToValueAtTime(0.044, now + dur * 0.55);
      airGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      air.connect(filter);
      filter.connect(airGain);
      airGain.connect(this.voiceDuckGain);
      air.start(now);
      air.stop(now + dur + 0.05);

      const tone = ctx.createOscillator();
      const toneGain = ctx.createGain();
      tone.type = "sine";
      tone.frequency.setValueAtTime(220.0, now);
      tone.frequency.exponentialRampToValueAtTime(293.66, now + dur * 0.92);
      toneGain.gain.setValueAtTime(0.0001, now);
      toneGain.gain.linearRampToValueAtTime(0.016, now + dur * 0.45);
      toneGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      tone.connect(toneGain);
      toneGain.connect(this.voiceDuckGain);
      tone.start(now);
      tone.stop(now + dur + 0.05);
    } else if (kind === "hold") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(440.0, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.013, now + 0.25);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + Math.min(dur, 2.4));
      osc.connect(gain);
      gain.connect(this.voiceDuckGain);
      osc.start(now);
      osc.stop(now + Math.min(dur, 2.5));
    } else if (kind === "exhale") {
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
      airGain.gain.linearRampToValueAtTime(0.048, now + 0.45);
      airGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      air.connect(filter);
      filter.connect(airGain);
      airGain.connect(this.voiceDuckGain);
      air.start(now);
      air.stop(now + dur + 0.05);

      const tone = ctx.createOscillator();
      const toneGain = ctx.createGain();
      tone.type = "sine";
      tone.frequency.setValueAtTime(293.66, now);
      tone.frequency.exponentialRampToValueAtTime(196.0, now + dur * 0.92);
      toneGain.gain.setValueAtTime(0.0001, now);
      toneGain.gain.linearRampToValueAtTime(0.016, now + 0.35);
      toneGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      tone.connect(toneGain);
      toneGain.connect(this.voiceDuckGain);
      tone.start(now);
      tone.stop(now + dur + 0.05);
    } else {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(196.0, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.011, now + 0.18);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.3);
      osc.connect(gain);
      gain.connect(this.voiceDuckGain);
      osc.start(now);
      osc.stop(now + 1.4);
    }
  }

  /**
   * Subdued, whisper-soft felt/wood per-second tick that gives eyes-closed users a calm,
   * steady sense of time without ever sounding like a harsh clock or metronome.
   */
  playSecondTick(kind: BreathPhaseKind | "countdown", beatIndex = 0) {
    if (this.muted || !this.active) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.voiceDuckGain) return;
    const now = ctx.currentTime;

    // Gentle D-major pentatonic contour matched to breath phase
    const inhaleNotes = [293.66, 329.63, 369.99, 440.0]; // D4 -> E4 -> F#4 -> A4
    const exhaleNotes = [392.0, 369.99, 329.63, 293.66, 261.63, 246.94, 220.0, 196.0];
    let freq = 293.66;
    let peakAmp = 0.0095;

    if (kind === "inhale") {
      freq = inhaleNotes[Math.min(inhaleNotes.length - 1, Math.max(0, beatIndex))];
      peakAmp = 0.0105;
    } else if (kind === "hold") {
      freq = 369.99; // warm quiet F#4 suspension
      peakAmp = 0.0075;
    } else if (kind === "exhale") {
      freq = exhaleNotes[Math.min(exhaleNotes.length - 1, Math.max(0, beatIndex))];
      peakAmp = 0.0095;
    } else if (kind === "rest") {
      freq = 220.0;
      peakAmp = 0.0068;
    } else {
      // Soft grounded countdown pulse (3..2..1)
      const countdownNotes = [293.66, 329.63, 369.99];
      freq = countdownNotes[Math.min(countdownNotes.length - 1, Math.max(0, beatIndex))];
      peakAmp = 0.0115;
    }

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(640, now);
    filter.Q.setValueAtTime(0.6, now);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);
    // Tiny warm felt drop so it feels organic rather than synthetic
    osc.frequency.exponentialRampToValueAtTime(freq * 0.992, now + 0.14);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakAmp, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.voiceDuckGain);
    if (this.reverbSend) gain.connect(this.reverbSend);

    osc.start(now);
    osc.stop(now + 0.22);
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
