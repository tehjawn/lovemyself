"use client";

import type { ProsodyMetrics } from "@/types/mirror";

/**
 * 100% Offline Web Audio API + Canvas Prosody & Visual Tension Tracker.
 * Extracts speech rate proxy, pause ratio, pitch F0 variance, energy variance,
 * and optional video frame stillness / facial-zone agitation (zero CDN calls).
 */
export class LocalProsodyTracker {
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private timeData: Float32Array<ArrayBuffer> | null = null;
  private rafId: number | null = null;
  private startMs = 0;

  private totalFrames = 0;
  private voicedFrames = 0;
  private syllablePeaks = 0;
  private inSyllable = false;
  private silentStreakFrames = 0;
  private longPauseCount = 0;
  private pitches: number[] = [];
  private energies: number[] = [];

  // Optional video frame motion/gaze stability sampling
  private videoEl: HTMLVideoElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private prevFrameLuma: Uint8Array | null = null;
  private motionSamples: number[] = [];

  private onLiveUpdate?: (live: {
    level: number;
    pitchHz: number;
    speechRateWpm: number;
    stressCorrelate: number;
  }) => void;

  start(
    stream: MediaStream,
    options?: {
      videoEl?: HTMLVideoElement | null;
      onLiveUpdate?: LocalProsodyTracker["onLiveUpdate"];
    }
  ) {
    this.reset();
    this.startMs = performance.now();
    this.onLiveUpdate = options?.onLiveUpdate;
    this.videoEl = options?.videoEl || null;

    if (this.videoEl && stream.getVideoTracks().length > 0) {
      this.canvas = document.createElement("canvas");
      this.canvas.width = 64;
      this.canvas.height = 48;
    }

    const AudioContextCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.audioCtx = new AudioContextCtor();
    const source = this.audioCtx.createMediaStreamSource(stream);
    this.analyser = this.audioCtx.createAnalyser();
    this.analyser.fftSize = 2048;
    source.connect(this.analyser);
    this.timeData = new Float32Array(new ArrayBuffer(this.analyser.fftSize * 4));

    const tick = () => {
      this.sampleFrame();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private estimatePitch(buf: Float32Array, sampleRate: number): number {
    // Simple autocorrelation pitch estimator for human speech (75Hz - 340Hz)
    let rms = 0;
    for (let i = 0; i < buf.length; i++) rms += buf[i] * buf[i];
    rms = Math.sqrt(rms / buf.length);
    if (rms < 0.015) return 0;

    const minLag = Math.floor(sampleRate / 340);
    const maxLag = Math.floor(sampleRate / 75);
    let bestLag = -1;
    let bestCorr = 0;

    for (let lag = minLag; lag <= maxLag; lag++) {
      let corr = 0;
      for (let i = 0; i < buf.length - lag; i += 2) {
        corr += buf[i] * buf[i + lag];
      }
      if (corr > bestCorr) {
        bestCorr = corr;
        bestLag = lag;
      }
    }
    if (bestLag <= 0) return 0;
    return sampleRate / bestLag;
  }

  private sampleVideoMotion() {
    if (!this.videoEl || !this.canvas || this.videoEl.readyState < 2) return;
    const ctx = this.canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;

    ctx.drawImage(this.videoEl, 0, 0, 64, 48);
    const frame = ctx.getImageData(0, 0, 64, 48).data;
    const luma = new Uint8Array(64 * 48);
    for (let i = 0, p = 0; i < frame.length; i += 4, p++) {
      luma[p] = (frame[i] * 0.299 + frame[i + 1] * 0.587 + frame[i + 2] * 0.114) | 0;
    }

    if (this.prevFrameLuma) {
      let diff = 0;
      // Focus on center facial region (rows 8..40, cols 14..50)
      for (let y = 8; y < 40; y++) {
        for (let x = 14; x < 50; x++) {
          const idx = y * 64 + x;
          diff += Math.abs(luma[idx] - this.prevFrameLuma[idx]);
        }
      }
      const avgDiff = diff / (32 * 36);
      this.motionSamples.push(avgDiff);
    }
    this.prevFrameLuma = luma;
  }

  private sampleFrame() {
    if (!this.analyser || !this.timeData || !this.audioCtx) return;
    this.analyser.getFloatTimeDomainData(this.timeData);

    let sumSq = 0;
    for (let i = 0; i < this.timeData.length; i++) {
      sumSq += this.timeData[i] * this.timeData[i];
    }
    const rms = Math.sqrt(sumSq / this.timeData.length);
    this.totalFrames++;
    this.energies.push(rms);

    const voiced = rms > 0.018;
    if (voiced) {
      this.voicedFrames++;
      if (this.silentStreakFrames > 42) {
        // ~700ms pause at 60fps
        this.longPauseCount++;
      }
      this.silentStreakFrames = 0;

      if (!this.inSyllable && rms > 0.032) {
        this.inSyllable = true;
        this.syllablePeaks++;
      }
    } else {
      this.silentStreakFrames++;
      this.inSyllable = false;
    }

    let pitch = 0;
    if (voiced && this.totalFrames % 3 === 0) {
      pitch = this.estimatePitch(this.timeData, this.audioCtx.sampleRate);
      if (pitch >= 75 && pitch <= 340) {
        this.pitches.push(pitch);
      }
    }

    if (this.totalFrames % 6 === 0) {
      this.sampleVideoMotion();
    }

    if (this.onLiveUpdate && this.totalFrames % 4 === 0) {
      const elapsedMin = Math.max(0.05, (performance.now() - this.startMs) / 60000);
      const estWpm = Math.min(240, Math.round((this.syllablePeaks / 1.55) / elapsedMin));
      const level = Math.min(1, rms * 6.5);
      const stressCorrelate = Math.min(
        100,
        Math.max(12, Math.round(estWpm * 0.28 + level * 35))
      );
      this.onLiveUpdate({
        level,
        pitchHz: Math.round(pitch),
        speechRateWpm: estWpm,
        stressCorrelate,
      });
    }
  }

  stop(): ProsodyMetrics {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
    }

    const durationSec = Math.max(1, Number(((performance.now() - this.startMs) / 1000).toFixed(1)));
    const elapsedMin = Math.max(0.05, durationSec / 60);
    const speechRateWpm = Math.min(230, Math.round((this.syllablePeaks / 1.55) / elapsedMin));
    const pauseRatio =
      this.totalFrames > 0
        ? Number((1 - this.voicedFrames / this.totalFrames).toFixed(2))
        : 0.25;

    const pitchMeanHz = this.pitches.length
      ? Math.round(this.pitches.reduce((a, b) => a + b, 0) / this.pitches.length)
      : 0;

    const pitchVarianceHz = this.pitches.length > 2
      ? Number(
          Math.sqrt(
            this.pitches.reduce((s, p) => s + (p - pitchMeanHz) ** 2, 0) /
              this.pitches.length
          ).toFixed(1)
        )
      : 0;

    const energyMean = this.energies.length
      ? this.energies.reduce((a, b) => a + b, 0) / this.energies.length
      : 0;
    const energyVariance = this.energies.length > 2
      ? Number(
          Math.sqrt(
            this.energies.reduce((s, e) => s + (e - energyMean) ** 2, 0) /
              this.energies.length
          ).toFixed(3)
        )
      : 0;

    let facialTensionIndex: number | undefined;
    let gazeStabilityIndex: number | undefined;
    if (this.motionSamples.length > 4) {
      const avgMotion =
        this.motionSamples.reduce((a, b) => a + b, 0) / this.motionSamples.length;
      facialTensionIndex = Math.min(100, Math.max(10, Math.round(avgMotion * 5.2)));
      gazeStabilityIndex = Math.min(100, Math.max(15, Math.round(100 - avgMotion * 3.8)));
    }

    // Correlative stress indicator (purely observational, never diagnostic)
    const speedFactor = Math.max(0, (speechRateWpm - 115) * 0.45);
    const pitchFactor = Math.min(30, pitchVarianceHz * 0.65);
    const pausePenalty = pauseRatio < 0.14 ? 14 : 0;
    const visualFactor = facialTensionIndex ? facialTensionIndex * 0.2 : 8;
    const stressCorrelateScore = Math.min(
      98,
      Math.max(10, Math.round(20 + speedFactor + pitchFactor + pausePenalty + visualFactor))
    );

    return {
      speechRateWpm,
      pauseRatio,
      longPauseCount: this.longPauseCount,
      pitchMeanHz,
      pitchVarianceHz,
      energyVariance,
      facialTensionIndex,
      gazeStabilityIndex,
      stressCorrelateScore,
      durationSec,
    };
  }

  private reset() {
    this.totalFrames = 0;
    this.voicedFrames = 0;
    this.syllablePeaks = 0;
    this.inSyllable = false;
    this.silentStreakFrames = 0;
    this.longPauseCount = 0;
    this.pitches = [];
    this.energies = [];
    this.motionSamples = [];
    this.prevFrameLuma = null;
  }
}
