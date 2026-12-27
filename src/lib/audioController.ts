"use client";

import { sfx } from "@/lib/sfx";
import { isWebMode } from "@/lib/webStore";

export type VoiceId = "af_bella" | "af_nicole" | "af_sky" | "bf_emma";

export const VOICE_SPEED_OPTIONS = [0.5, 1.0, 1.25, 1.5, 2.0] as const;
export type VoiceSpeedOption = (typeof VOICE_SPEED_OPTIONS)[number];
export const DEFAULT_VOICE_SPEED = 1.25;
/**
 * Minimum visual settle delay before automatic voice-guide narration begins,
 * ensuring new words have finished animating in and the user's eyes have time
 * to adjust before audio plays. Manual "Listen" clicks bypass this delay.
 */
export const DEFAULT_AUTO_SPEAK_DELAY_MS = 680;

export function normalizeVoiceSpeed(input?: number): number {
  if (typeof input !== "number" || !Number.isFinite(input)) {
    return DEFAULT_VOICE_SPEED;
  }
  const clamped = Math.min(2.0, Math.max(0.5, input));
  return Math.round(clamped * 100) / 100;
}

export function formatVoiceSpeed(speed: number): string {
  const s = normalizeVoiceSpeed(speed);
  if (Number.isInteger(s)) return `${s}x`;
  return `${Number(s.toFixed(2))}x`;
}

export interface AudioSanctuaryPrefs {
  ambientOn: boolean;
  ambientVolume: number; // 0.05 - 0.6
  voiceGuideOn: boolean;
  voiceId: VoiceId;
  voiceSpeed: number; // 0.5 - 2.0 (default 1.25)
  sfxOn: boolean;
}

const PREFS_KEY = "mirror_audio_sanctuary_v2";

export const DEFAULT_AUDIO_PREFS: AudioSanctuaryPrefs = {
  ambientOn: true,
  ambientVolume: 0.24,
  voiceGuideOn: !isWebMode(),
  voiceId: "af_nicole",
  voiceSpeed: DEFAULT_VOICE_SPEED,
  sfxOn: true,
};

// Warm open D Major 9 pentatonic palette (Hz) - weightless, lully, zero tension
const LULLY_NOTES_HZ = [
  146.83, // D3
  220.0, // A3
  293.66, // D4
  329.63, // E4
  369.99, // F#4
  440.0, // A4
  554.37, // C#5
  587.33, // D5
  659.25, // E5
];

type Listener = (prefs: AudioSanctuaryPrefs, speaking: boolean) => void;

export type SpeechPhase = "idle" | "loading" | "playing" | "error";

export interface SpeechStatus {
  phase: SpeechPhase;
  activeKey: string | null;
  error: string | null;
}

type SpeechListener = (status: SpeechStatus) => void;

export function makeSpeechKey(text: string): string {
  return text.replace(/\s+/g, " ").trim().slice(0, 140);
}

/**
 * Unified 100% Offline Audio Sanctuary Controller:
 * 1. Generative Meditative Felt-Piano / Music-Box Ambient Soundscape (pure Web Audio API)
 *    with procedural stereo shimmer reverb & sparse lingering notes (3-5.5s spacing, 7-9s tails).
 * 2. Local Neural Voice Guide (Kokoro-82M via /api/tts) with smooth automatic ambient ducking.
 * 3. Automatic clean mute during microphone recording so sound never bleeds into whisper.cpp.
 */
class MirrorAudioController {
  private prefs: AudioSanctuaryPrefs = { ...DEFAULT_AUDIO_PREFS };
  private listeners = new Set<Listener>();
  private speechListeners = new Set<SpeechListener>();
  private speechStatus: SpeechStatus = { phase: "idle", activeKey: null, error: null };
  private errorResetTimer: ReturnType<typeof setTimeout> | null = null;

  // Ambient Web Audio nodes
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private duckGain: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private droneOscs: OscillatorNode[] = [];
  private noteTimer: ReturnType<typeof setTimeout> | null = null;
  private lastNoteIdx = 2;
  private ambientRunning = false;
  private micMuted = false;
  private ambientSuspended = false;

  // Voice Guide playback + client LRU cache + pipelined sentence queue
  private currentAudio: HTMLAudioElement | null = null;
  private currentAudioBaseSpeed = DEFAULT_VOICE_SPEED;
  private currentObjectUrl: string | null = null;
  private abortController: AbortController | null = null;
  private speaking = false;
  private warmedUp = false;
  private clipCache = new Map<string, Blob>();
  private clipInFlight = new Map<string, Promise<Blob | null>>();
  private speakRunId = 0;
  private streamQueue: { text: string; voice: VoiceId; speed: number; runId: number }[] = [];
  private streamDraining = false;
  private streamHeldRunId: number | null = null;
  private pendingDelayCancels = new Set<() => void>();

  constructor() {
    if (typeof window !== "undefined") {
      try {
        const raw = window.localStorage.getItem(PREFS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          this.prefs = {
            ...DEFAULT_AUDIO_PREFS,
            ...parsed,
            voiceSpeed: normalizeVoiceSpeed(parsed?.voiceSpeed),
          };
          sfx.enabled = this.prefs.sfxOn;
        }
      } catch {
        // ignore
      }

      if (this.prefs.ambientOn) {
        this.armAmbientAutoStart();
      }

      // Quietly pre-warm Kokoro-82M in RAM in local Mac mode
      if (!isWebMode()) {
        setTimeout(() => this.warmup(), 1200);
      }
    }
  }

  /** Pre-warms the local Kokoro-82M ONNX engine in RAM so first speech starts fast */
  warmup() {
    if (typeof window === "undefined" || isWebMode() || this.warmedUp) return;
    this.warmedUp = true;
    fetch("/api/tts", { method: "GET", cache: "no-store" }).catch(() => {});
  }

  private cacheKey(voice: VoiceId, speed: number, text: string): string {
    return `${voice}@${speed.toFixed(2)}::${text.replace(/\s+/g, " ").trim().slice(0, 480)}`;
  }

  private fetchClip(
    text: string,
    voice: VoiceId,
    speed: number,
    signal?: AbortSignal
  ): Promise<Blob | null> {
    const cleaned = text.replace(/\s+/g, " ").trim().slice(0, 480);
    if (!cleaned || isWebMode()) return Promise.resolve(null);

    const normalizedSpeed = normalizeVoiceSpeed(speed);
    const key = this.cacheKey(voice, normalizedSpeed, cleaned);
    const cached = this.clipCache.get(key);
    if (cached) return Promise.resolve(cached);

    const existing = this.clipInFlight.get(key);
    if (existing) return existing;

    const promise = (async () => {
      try {
        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal,
          body: JSON.stringify({ text: cleaned, voice, speed: normalizedSpeed }),
        });
        if (!res.ok) return null;
        const blob = await res.blob();
        if (this.clipCache.size >= 32) {
          const oldest = this.clipCache.keys().next().value;
          if (oldest) this.clipCache.delete(oldest);
        }
        this.clipCache.set(key, blob);
        return blob;
      } catch {
        return null;
      } finally {
        this.clipInFlight.delete(key);
      }
    })();

    this.clipInFlight.set(key, promise);
    return promise;
  }

  /**
   * Pre-synthesizes upcoming text quietly in the background (e.g. next quiz question
   * or upcoming streaming sentence) so playback starts with 0ms delay.
   */
  prefetch(text: string, voice?: VoiceId, speed?: number) {
    if (typeof window === "undefined" || isWebMode()) return;
    if (!this.prefs.voiceGuideOn) return;
    const chunks = this.splitIntoSentences(text);
    if (chunks.length === 0) return;
    const v = voice || this.prefs.voiceId;
    const s = normalizeVoiceSpeed(speed ?? this.prefs.voiceSpeed);
    // Prefetch first sentence (highest priority for instant start)
    void this.fetchClip(chunks[0], v, s);
  }

  private splitIntoSentences(text: string): string[] {
    const cleaned = text.replace(/\s+/g, " ").trim();
    if (!cleaned) return [];
    // Short text doesn't need splitting
    if (cleaned.length <= 130) return [cleaned];
    const parts = cleaned
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length <= 1) return [cleaned];

    // Merge tiny trailing fragments (< 25 chars) into their neighbor for natural cadence
    const merged: string[] = [];
    for (const part of parts) {
      if (merged.length > 0 && part.length < 28 && merged[merged.length - 1].length < 150) {
        merged[merged.length - 1] = `${merged[merged.length - 1]} ${part}`;
      } else {
        merged.push(part);
      }
    }
    return merged;
  }

  private playBlob(
    blob: Blob,
    runId: number,
    baseSpeed: number,
    opts?: { volume?: number; lockPlaybackRate?: boolean }
  ): Promise<boolean> {
    return new Promise((resolve) => {
      if (this.speakRunId !== runId || this.micMuted) {
        resolve(false);
        return;
      }
      if (this.currentObjectUrl) {
        URL.revokeObjectURL(this.currentObjectUrl);
        this.currentObjectUrl = null;
      }
      const url = URL.createObjectURL(blob);
      this.currentObjectUrl = url;
      const audio = new Audio(url);
      if (typeof opts?.volume === "number") {
        audio.volume = Math.min(1, Math.max(0.05, opts.volume));
      }
      this.currentAudio = audio;
      this.currentAudioBaseSpeed = baseSpeed;
      // If user adjusted speed while this clip was downloading, match immediately
      if (!opts?.lockPlaybackRate) {
        const desired = normalizeVoiceSpeed(this.prefs.voiceSpeed);
        if (baseSpeed > 0 && Math.abs(desired - baseSpeed) > 0.01) {
          audio.playbackRate = Math.min(2.5, Math.max(0.4, desired / baseSpeed));
        }
      }
      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        if (this.currentAudio === audio) this.currentAudio = null;
        resolve(ok);
      };
      audio.onplaying = () => {
        if (this.speakRunId === runId) {
          this.setSpeechStatus({
            phase: "playing",
            activeKey: this.speechStatus.activeKey,
            error: null,
          });
        }
      };
      audio.onended = () => finish(true);
      audio.onerror = () => finish(false);
      audio
        .play()
        .then(() => {
          if (this.speakRunId === runId && this.speechStatus.phase === "loading") {
            this.setSpeechStatus({
              phase: "playing",
              activeKey: this.speechStatus.activeKey,
              error: null,
            });
          }
        })
        .catch(() => finish(false));
    });
  }

  /** Starts the meditative ambient soundscape cleanly on the first user gesture */
  private armAmbientAutoStart() {
    if (typeof window === "undefined") return;
    const unlock = () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      if (this.prefs.ambientOn && !this.ambientRunning) {
        this.startAmbient();
      } else if (this.prefs.ambientOn && this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
    };
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock, { passive: true });
  }

  getPrefs(): AudioSanctuaryPrefs {
    return { ...this.prefs };
  }

  isSpeaking(): boolean {
    return this.speaking;
  }

  getSpeechStatus(): SpeechStatus {
    return { ...this.speechStatus };
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    fn(this.getPrefs(), this.speaking);
    return () => this.listeners.delete(fn);
  }

  subscribeSpeechStatus(fn: SpeechListener): () => void {
    this.speechListeners.add(fn);
    fn(this.getSpeechStatus());
    return () => this.speechListeners.delete(fn);
  }

  private setSpeechStatus(next: SpeechStatus) {
    if (this.errorResetTimer) {
      clearTimeout(this.errorResetTimer);
      this.errorResetTimer = null;
    }
    this.speechStatus = next;
    const snap = { ...next };
    for (const fn of this.speechListeners) fn(snap);
    if (next.phase === "error") {
      this.errorResetTimer = setTimeout(() => {
        if (this.speechStatus.phase === "error" && this.speechStatus.activeKey === next.activeKey) {
          this.speechStatus = { phase: "idle", activeKey: null, error: null };
          const idleSnap = { ...this.speechStatus };
          for (const fn of this.speechListeners) fn(idleSnap);
        }
      }, 3200);
    }
  }

  private emit() {
    const snap = this.getPrefs();
    for (const fn of this.listeners) fn(snap, this.speaking);
  }

  private persist() {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(this.prefs));
    } catch {
      // ignore
    }
  }

  updatePrefs(partial: Partial<AudioSanctuaryPrefs>) {
    const nextPrefs: AudioSanctuaryPrefs = {
      ...this.prefs,
      ...partial,
      voiceSpeed: normalizeVoiceSpeed(partial.voiceSpeed ?? this.prefs.voiceSpeed),
    };
    this.prefs = nextPrefs;
    sfx.enabled = this.prefs.sfxOn;
    this.persist();

    if (partial.voiceSpeed !== undefined && this.currentAudio && this.currentAudioBaseSpeed > 0) {
      const ratio = this.prefs.voiceSpeed / this.currentAudioBaseSpeed;
      this.currentAudio.playbackRate = Math.min(2.5, Math.max(0.4, ratio));
    }

    if (partial.ambientOn !== undefined) {
      if (partial.ambientOn) {
        this.startAmbient();
      } else {
        this.stopAmbient();
      }
    }

    if (partial.ambientVolume !== undefined && this.masterGain && this.ctx) {
      const target =
        this.micMuted || this.ambientSuspended ? 0.0001 : this.prefs.ambientVolume;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.25);
    }

    if (partial.voiceGuideOn === false) {
      this.stopSpeaking();
    }

    this.emit();
  }

  /** Cycles cleanly through supported neural TTS pace presets */
  cycleVoiceSpeed(): number {
    const current = normalizeVoiceSpeed(this.prefs.voiceSpeed);
    const idx = VOICE_SPEED_OPTIONS.findIndex((opt) => Math.abs(opt - current) < 0.02);
    const next = VOICE_SPEED_OPTIONS[(idx + 1) % VOICE_SPEED_OPTIONS.length];
    this.updatePrefs({ voiceSpeed: next });
    return next;
  }

  /** Pause ambient & speech cleanly whenever the user records microphone audio */
  setRecordingActive(active: boolean) {
    this.micMuted = active;
    if (active) this.stopSpeaking();
    this.syncAmbientMasterGain(0.15);
  }

  /**
   * Temporarily suspends the global felt-piano ambient (e.g. while Take a Breath
   * plays its own Rain Drum / Forest / Ocean meditation soundscape) so sounds never clash.
   */
  setAmbientSuspended(suspended: boolean) {
    this.ambientSuspended = suspended;
    this.syncAmbientMasterGain(0.28);
  }

  private syncAmbientMasterGain(timeConstant: number) {
    if (!this.masterGain || !this.ctx) return;
    const silent = this.micMuted || this.ambientSuspended || !this.prefs.ambientOn;
    const target = silent ? 0.0001 : this.prefs.ambientVolume;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, timeConstant);
  }

  private createStereoReverbImpulse(ctx: AudioContext, seconds = 4.2): AudioBuffer {
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const impulse = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const decay = Math.pow(1 - i / len, 2.7);
        // Gentle damped pink-ish velvet tail
        data[i] = (Math.random() * 2 - 1) * decay * 0.45;
      }
    }
    return impulse;
  }

  private startAmbient() {
    if (typeof window === "undefined" || this.ambientRunning) return;

    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!this.ctx) {
      this.ctx = new Ctor();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }

    const ctx = this.ctx;
    this.masterGain = ctx.createGain();
    this.masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    this.masterGain.gain.linearRampToValueAtTime(
      this.micMuted || this.ambientSuspended ? 0.0001 : this.prefs.ambientVolume,
      ctx.currentTime + 1.8
    );

    this.duckGain = ctx.createGain();
    this.duckGain.gain.setValueAtTime(1.0, ctx.currentTime);

    this.convolver = ctx.createConvolver();
    this.convolver.buffer = this.createStereoReverbImpulse(ctx, 4.5);

    const wetGain = ctx.createGain();
    wetGain.gain.setValueAtTime(0.72, ctx.currentTime);
    const dryGain = ctx.createGain();
    dryGain.gain.setValueAtTime(0.32, ctx.currentTime);

    // Master low-pass filter keeps the entire room warm & lully (never harsh)
    const warmthFilter = ctx.createBiquadFilter();
    warmthFilter.type = "lowpass";
    warmthFilter.frequency.setValueAtTime(1150, ctx.currentTime);
    warmthFilter.Q.setValueAtTime(0.4, ctx.currentTime);

    this.convolver.connect(wetGain);
    wetGain.connect(warmthFilter);
    dryGain.connect(warmthFilter);
    warmthFilter.connect(this.duckGain);
    this.duckGain.connect(this.masterGain);
    this.masterGain.connect(ctx.destination);

    // Store dry destination on convolver wrapper via reference
    this.ambientRunning = true;

    // 1. Almost-imperceptible breathing warm pad (D2 + A2)
    const padGain = ctx.createGain();
    padGain.gain.setValueAtTime(0.032, ctx.currentTime);
    padGain.connect(warmthFilter);

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.setValueAtTime(0.08, ctx.currentTime); // ~12.5s slow breath cycle
    lfoGain.gain.setValueAtTime(0.012, ctx.currentTime);
    lfo.connect(lfoGain);
    lfoGain.connect(padGain.gain);
    lfo.start();

    this.droneOscs = [73.42, 110.0].map((freq) => {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      osc.connect(padGain);
      osc.start();
      return osc;
    });
    this.droneOscs.push(lfo);

    // 2. Sparse lingering felt-piano / celesta notes
    const scheduleNextNote = () => {
      if (!this.ambientRunning || !this.ctx || !this.convolver) return;

      // Pick a consonant gentle step (avoiding abrupt jumps)
      const stepChoices = [-2, -1, 1, 2, 3];
      const delta = stepChoices[Math.floor(Math.random() * stepChoices.length)];
      this.lastNoteIdx = Math.max(
        0,
        Math.min(LULLY_NOTES_HZ.length - 1, this.lastNoteIdx + delta)
      );
      const freq = LULLY_NOTES_HZ[this.lastNoteIdx];

      this.playLingeringNote(freq, dryGain);

      // Occasionally layer a soft harmonic fifth or octave 450ms later
      if (Math.random() < 0.28) {
        const companionIdx = Math.min(LULLY_NOTES_HZ.length - 1, this.lastNoteIdx + 2);
        setTimeout(() => {
          if (this.ambientRunning) {
            this.playLingeringNote(LULLY_NOTES_HZ[companionIdx], dryGain, 0.55);
          }
        }, 480);
      }

      // Sparse organic timing: 2.8s to 5.4s between notes
      const nextDelayMs = 2800 + Math.random() * 2600;
      this.noteTimer = setTimeout(scheduleNextNote, nextDelayMs);
    };

    // First gentle welcoming note after 450ms
    this.noteTimer = setTimeout(scheduleNextNote, 450);
  }

  private playLingeringNote(freq: number, dryGain: GainNode, velocityScale = 1) {
    if (!this.ctx || !this.convolver) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const noteGain = ctx.createGain();
    const peak = 0.085 * velocityScale * (0.8 + Math.random() * 0.3);
    const tailSec = 6.5 + Math.random() * 2.8;

    // Felt-piano envelope: soft cushioned attack (65ms), long meditative decay
    noteGain.gain.setValueAtTime(0.0001, now);
    noteGain.gain.linearRampToValueAtTime(peak, now + 0.065);
    noteGain.gain.exponentialRampToValueAtTime(peak * 0.35, now + 1.4);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, now + tailSec);

    // Subtle stereo panning so notes float gently across the room
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime((Math.random() * 2 - 1) * 0.42, now);

    // Fundamental sine + whisper-quiet soft triangle overtone
    const osc1 = ctx.createOscillator();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(freq, now);

    const osc2 = ctx.createOscillator();
    osc2.type = "triangle";
    osc2.frequency.setValueAtTime(freq * 2, now);
    const overtoneGain = ctx.createGain();
    overtoneGain.gain.setValueAtTime(0.14, now);
    overtoneGain.gain.exponentialRampToValueAtTime(0.001, now + 1.8);

    osc1.connect(noteGain);
    osc2.connect(overtoneGain);
    overtoneGain.connect(noteGain);

    noteGain.connect(panner);
    panner.connect(this.convolver);
    panner.connect(dryGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + tailSec + 0.1);
    osc2.stop(now + tailSec + 0.1);
  }

  private stopAmbient() {
    this.ambientRunning = false;
    if (this.noteTimer) {
      clearTimeout(this.noteTimer);
      this.noteTimer = null;
    }
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.setTargetAtTime(0.0001, now, 0.25);
    }
    const oscsToStop = this.droneOscs;
    this.droneOscs = [];
    setTimeout(() => {
      for (const osc of oscsToStop) {
        try {
          osc.stop();
        } catch {
          // ignore
        }
      }
    }, 800);
  }

  private setDuck(ducked: boolean) {
    if (this.duckGain && this.ctx) {
      this.duckGain.gain.setTargetAtTime(ducked ? 0.35 : 1.0, this.ctx.currentTime, 0.22);
    }
  }

  private clearPendingDelays() {
    if (this.pendingDelayCancels.size === 0) return;
    const cancels = Array.from(this.pendingDelayCancels);
    this.pendingDelayCancels.clear();
    for (const cancel of cancels) cancel();
  }

  /**
   * Waits for React to paint (2 animation frames when visible) plus `delayMs`
   * so newly revealed words settle comfortably on screen before speech starts.
   * Immediately resolves `false` if speech is stopped or superseded.
   */
  private waitForVisualSettle(delayMs: number, runId: number): Promise<boolean> {
    if (this.speakRunId !== runId || this.micMuted) return Promise.resolve(false);
    if (delayMs <= 0) return Promise.resolve(true);

    return new Promise((resolve) => {
      let settled = false;
      let timer: ReturnType<typeof setTimeout> | null = null;
      let raf1: number | null = null;
      let raf2: number | null = null;

      const cancel = () => {
        if (settled) return;
        settled = true;
        if (timer !== null) clearTimeout(timer);
        if (typeof window !== "undefined" && typeof window.cancelAnimationFrame === "function") {
          if (raf1 !== null) window.cancelAnimationFrame(raf1);
          if (raf2 !== null) window.cancelAnimationFrame(raf2);
        }
        this.pendingDelayCancels.delete(cancel);
        resolve(false);
      };

      this.pendingDelayCancels.add(cancel);

      const startTimer = () => {
        if (settled) return;
        if (this.speakRunId !== runId || this.micMuted) {
          cancel();
          return;
        }
        timer = setTimeout(() => {
          if (settled) return;
          settled = true;
          this.pendingDelayCancels.delete(cancel);
          resolve(this.speakRunId === runId && !this.micMuted);
        }, delayMs);
      };

      if (
        typeof window !== "undefined" &&
        typeof window.requestAnimationFrame === "function" &&
        typeof document !== "undefined" &&
        document.visibilityState === "visible"
      ) {
        raf1 = window.requestAnimationFrame(() => {
          raf1 = null;
          if (settled) return;
          if (this.speakRunId !== runId || this.micMuted) {
            cancel();
            return;
          }
          raf2 = window.requestAnimationFrame(() => {
            raf2 = null;
            startTimer();
          });
        });
      } else {
        startTimer();
      }
    });
  }

  stopSpeaking() {
    this.speakRunId++;
    this.streamHeldRunId = null;
    this.clearPendingDelays();
    this.streamQueue = [];
    this.streamDraining = false;
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio = null;
    }
    if (this.currentObjectUrl) {
      URL.revokeObjectURL(this.currentObjectUrl);
      this.currentObjectUrl = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    if (this.speaking) {
      this.speaking = false;
      this.setDuck(false);
      this.emit();
    }
    if (this.speechStatus.phase !== "idle") {
      this.setSpeechStatus({ phase: "idle", activeKey: null, error: null });
    }
  }

  /**
   * Starts a fresh streaming speech session (e.g. for /talk live LLM replies)
   * and returns a runId to pass into enqueueSentence().
   * Pass `{ holdUntilReleased: true }` when text is not visible on screen yet
   * (e.g. during a thinking pause) so sentences pre-synthesize silently in the
   * background and only start playing after `releaseStreamSpeech()` is called.
   */
  beginStreamSpeech(options?: { holdUntilReleased?: boolean }): number {
    this.stopSpeaking();
    const runId = this.speakRunId;
    this.streamHeldRunId = options?.holdUntilReleased ? runId : null;
    return runId;
  }

  /**
   * Releases a held streaming speech session once the reply text is visible
   * on screen, waiting a gentle `settleDelayMs` so the user's eyes land on
   * the opening words before the voice begins.
   */
  releaseStreamSpeech(runId: number, settleDelayMs = 480) {
    if (this.speakRunId !== runId) return;
    if (this.streamHeldRunId !== runId) return;

    void (async () => {
      const ok = await this.waitForVisualSettle(settleDelayMs, runId);
      if (!ok || this.speakRunId !== runId || this.streamHeldRunId !== runId) return;
      this.streamHeldRunId = null;
      if (this.streamQueue.length > 0 && !this.streamDraining) {
        void this.drainStreamQueue();
      }
    })();
  }

  /**
   * Queues a newly completed sentence during live LLM streaming.
   * Immediately kicks off Kokoro synthesis in parallel while prior sentences play
   * (or while held waiting for text reveal), so playback starts smoothly once released.
   */
  enqueueSentence(
    sentence: string,
    runId: number,
    options?: { force?: boolean; voice?: VoiceId; speed?: number }
  ) {
    if (typeof window === "undefined" || isWebMode() || this.micMuted) return;
    if (!options?.force && !this.prefs.voiceGuideOn) return;
    if (this.speakRunId !== runId) return;

    const cleaned = sentence.replace(/\s+/g, " ").trim();
    if (!cleaned) return;

    const voice = options?.voice || this.prefs.voiceId;
    const speed = normalizeVoiceSpeed(options?.speed ?? this.prefs.voiceSpeed);
    // Start synthesis immediately in background!
    void this.fetchClip(cleaned, voice, speed);

    this.streamQueue.push({ text: cleaned, voice, speed, runId });
    if (this.streamHeldRunId === runId) return;
    if (!this.streamDraining) {
      void this.drainStreamQueue();
    }
  }

  private async drainStreamQueue() {
    if (this.streamDraining) return;
    this.streamDraining = true;

    while (this.streamQueue.length > 0) {
      const next = this.streamQueue.shift()!;
      if (
        this.speakRunId !== next.runId ||
        this.streamHeldRunId === next.runId ||
        this.micMuted
      ) {
        break;
      }

      if (!this.speaking) {
        this.speaking = true;
        this.setDuck(true);
        this.emit();
      }

      const blob = await this.fetchClip(next.text, next.voice, next.speed);
      if (!blob || this.speakRunId !== next.runId || this.micMuted) break;
      await this.playBlob(blob, next.runId, next.speed);
    }

    this.streamDraining = false;
    if (this.streamQueue.length === 0 && this.speaking) {
      this.speaking = false;
      this.setDuck(false);
      this.emit();
    }
  }

  /**
   * Speaks text through local offline Kokoro-82M neural TTS (/api/tts) on Mac.
   * Splits multi-sentence text into pipelined chunks: plays Sentence 1 right away
   * while Sentence 2 synthesizes in the background for minimal perceived latency.
   *
   * For automatic narration (`force` omitted/false), waits for the new text to
   * paint and settle (`delayMs`, defaulting to `DEFAULT_AUTO_SPEAK_DELAY_MS`)
   * while pre-synthesizing Sentence 1 in parallel so voice never precedes words.
   * Manual clicks (`force: true`) start immediately unless `delayMs` is passed.
   */
  async speak(
    text: string,
    options?: {
      force?: boolean;
      voice?: VoiceId;
      speed?: number;
      key?: string;
      delayMs?: number;
    }
  ) {
    if (typeof window === "undefined") return;
    if (isWebMode()) return;
    if (!options?.force && !this.prefs.voiceGuideOn) return;
    if (this.micMuted) return;

    const chunks = this.splitIntoSentences(text);
    if (chunks.length === 0) return;

    const speechKey = options?.key || makeSpeechKey(text);
    const settleDelayMs =
      typeof options?.delayMs === "number"
        ? Math.max(0, options.delayMs)
        : options?.force
          ? 0
          : DEFAULT_AUTO_SPEAK_DELAY_MS;

    this.stopSpeaking();
    const runId = this.speakRunId;
    const voice = options?.voice || this.prefs.voiceId;

    const controller = new AbortController();
    this.abortController = controller;

    // Kick off synthesis of Sentence 1 immediately so it runs in parallel with visual settle
    const initialSpeed = normalizeVoiceSpeed(options?.speed ?? this.prefs.voiceSpeed);
    const firstClipPromise = this.fetchClip(
      chunks[0],
      voice,
      initialSpeed,
      controller.signal
    );

    if (settleDelayMs > 0) {
      const settled = await this.waitForVisualSettle(settleDelayMs, runId);
      if (!settled || this.speakRunId !== runId || controller.signal.aborted) return;
    }

    this.speaking = true;
    this.setDuck(true);
    this.setSpeechStatus({ phase: "loading", activeKey: speechKey, error: null });
    this.emit();

    let failed = false;

    try {
      for (let i = 0; i < chunks.length; i++) {
        if (this.speakRunId !== runId || controller.signal.aborted) return;

        // Always respect live pace changes for upcoming sentences
        const currentSpeed = normalizeVoiceSpeed(options?.speed ?? this.prefs.voiceSpeed);

        // Pre-fetch the next sentence in parallel while we fetch/play this one
        if (i + 1 < chunks.length) {
          void this.fetchClip(chunks[i + 1], voice, currentSpeed);
        }

        const blob =
          i === 0 && Math.abs(currentSpeed - initialSpeed) < 0.01
            ? await firstClipPromise
            : await this.fetchClip(chunks[i], voice, currentSpeed, controller.signal);
        if (this.speakRunId !== runId || controller.signal.aborted) return;
        if (!blob) {
          failed = true;
          break;
        }

        const played = await this.playBlob(blob, runId, currentSpeed);
        if (!played && this.speakRunId === runId && !controller.signal.aborted) {
          failed = true;
          break;
        }
      }
    } finally {
      if (this.speakRunId === runId) {
        if (failed) {
          this.speaking = false;
          this.setDuck(false);
          this.emit();
          this.setSpeechStatus({
            phase: "error",
            activeKey: speechKey,
            error: "Voice unavailable right now",
          });
        } else {
          this.stopSpeaking();
        }
      }
    }
  }
  /** Pre-synthesizes a soft meditation cue into RAM cache so eyes-closed guidance has 0ms lag */
  prefetchGentleCue(text: string, voice: VoiceId = "af_nicole", speed = 0.86) {
    if (typeof window === "undefined" || isWebMode()) return;
    void this.fetchClip(text, voice, speed);
  }

  /**
   * Speaks a whisper-soft, unhurried meditation cue (used in Take a Breath).
   * Uses local Kokoro-82M (`af_nicole` at slow 0.86x pace, soft volume) with
   * graceful Web Speech API fallback in hosted web mode so eyes-closed guidance
   * works everywhere 100% offline.
   */
  async speakGentleCue(
    text: string,
    options?: {
      voice?: VoiceId;
      speed?: number;
      volume?: number;
      onStart?: () => void;
      onEnd?: () => void;
    }
  ) {
    if (typeof window === "undefined" || this.micMuted) return;
    const cleaned = text.replace(/\s+/g, " ").trim();
    if (!cleaned) return;

    this.stopSpeaking();
    const runId = this.speakRunId;
    const voice = options?.voice || "af_nicole";
    const speed = normalizeVoiceSpeed(options?.speed ?? 0.86);
    const volume = options?.volume ?? 0.72;

    const finishWebSpeech = () => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        options?.onEnd?.();
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(cleaned);
        utter.rate = 0.8;
        utter.pitch = 0.95;
        utter.volume = Math.min(1, volume * 0.85);
        // Prefer a calm natural English voice when available
        const voices = window.speechSynthesis.getVoices();
        const preferred =
          voices.find((v) => /samantha|karen|serena|moira|aria|jenny/i.test(v.name)) ||
          voices.find((v) => /^en/i.test(v.lang));
        if (preferred) utter.voice = preferred;
        utter.onstart = () => options?.onStart?.();
        utter.onend = () => options?.onEnd?.();
        utter.onerror = () => options?.onEnd?.();
        window.speechSynthesis.speak(utter);
      } catch {
        options?.onEnd?.();
      }
    };

    if (isWebMode()) {
      finishWebSpeech();
      return;
    }

    const controller = new AbortController();
    this.abortController = controller;
    try {
      const blob = await this.fetchClip(cleaned, voice, speed, controller.signal);
      if (this.speakRunId !== runId || controller.signal.aborted) return;
      if (!blob) {
        finishWebSpeech();
        return;
      }
      options?.onStart?.();
      await this.playBlob(blob, runId, speed, { volume, lockPlaybackRate: true });
    } finally {
      if (this.speakRunId === runId) {
        options?.onEnd?.();
      }
    }
  }
}

export const audioSanctuary = new MirrorAudioController();
