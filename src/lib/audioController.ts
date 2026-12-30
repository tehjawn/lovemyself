"use client";

import { sfx } from "@/lib/sfx";
import { isWebMode } from "@/lib/runtime";

export type VoiceId = "af_bella" | "af_nicole" | "af_sky" | "bf_emma";

export type AmbientSoundscapeId =
  | "felt_piano"
  | "soft_rain"
  | "brown_noise"
  | "bilateral_drift"
  | "forest_breeze"
  | "warm_hearth";

export interface AmbientSoundscapeOption {
  id: AmbientSoundscapeId;
  label: string;
  note: string;
  headphonesHint?: boolean;
}

export const AMBIENT_SOUNDSCAPES: AmbientSoundscapeOption[] = [
  { id: "felt_piano", label: "Felt Piano", note: "Sparse" },
  { id: "soft_rain", label: "Soft Rain", note: "Cozy" },
  { id: "brown_noise", label: "Brown Noise", note: "Velvet" },
  { id: "bilateral_drift", label: "Bilateral", note: "L-R", headphonesHint: true },
  { id: "forest_breeze", label: "Forest", note: "Airy" },
  { id: "warm_hearth", label: "Hearth", note: "Embers" },
];

export function normalizeAmbientSoundscape(input?: unknown): AmbientSoundscapeId {
  if (
    input === "felt_piano" ||
    input === "soft_rain" ||
    input === "brown_noise" ||
    input === "bilateral_drift" ||
    input === "forest_breeze" ||
    input === "warm_hearth"
  ) {
    return input;
  }
  return "felt_piano";
}

export function getAmbientSoundscapeMeta(id: AmbientSoundscapeId): AmbientSoundscapeOption {
  return AMBIENT_SOUNDSCAPES.find((s) => s.id === id) ?? AMBIENT_SOUNDSCAPES[0];
}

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
  ambientSoundscape: AmbientSoundscapeId;
  ambientVolume: number; // 0.05 - 0.6
  voiceGuideOn: boolean;
  voiceId: VoiceId;
  voiceSpeed: number; // 0.5 - 2.0 (default 1.25)
  sfxOn: boolean;
}

const PREFS_KEY = "mirror_audio_sanctuary_v2";

export const DEFAULT_AUDIO_PREFS: AudioSanctuaryPrefs = {
  ambientOn: false,
  ambientSoundscape: "felt_piano",
  ambientVolume: 0.24,
  voiceGuideOn: false,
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
  private activeSessionGain: GainNode | null = null;
  private activeSources: AudioScheduledSourceNode[] = [];
  private noiseBufCache = new Map<string, AudioBuffer>();
  private ambientSessionId = 0;
  private activeSoundscape: AmbientSoundscapeId | null = null;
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
            ambientSoundscape: normalizeAmbientSoundscape(parsed?.ambientSoundscape),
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

      // Pre-warm Kokoro-82M in RAM only when voice guide is enabled
      if (!isWebMode() && this.prefs.voiceGuideOn) {
        setTimeout(() => this.warmup(), 2000);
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
      audio.volume =
        typeof opts?.volume === "number"
          ? Math.min(1, Math.max(0.05, opts.volume))
          : 0.72;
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
      if (!this.prefs.ambientOn) {
        cleanup();
        return;
      }
      if (!this.ambientRunning) {
        this.startAmbient();
      } else if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      if (this.ctx && this.ctx.state === "running") {
        cleanup();
      }
    };
    const cleanup = () => {
      window.removeEventListener("pointerdown", unlock, true);
      window.removeEventListener("keydown", unlock, true);
      window.removeEventListener("touchstart", unlock, true);
      window.removeEventListener("click", unlock, true);
    };
    window.addEventListener("pointerdown", unlock, { passive: true, capture: true });
    window.addEventListener("keydown", unlock, { passive: true, capture: true });
    window.addEventListener("touchstart", unlock, { passive: true, capture: true });
    window.addEventListener("click", unlock, { passive: true, capture: true });
  }

  /** Ensures ambient soundscape starts or resumes if enabled in user prefs */
  ensureAmbientRunning() {
    if (!this.prefs.ambientOn) return;
    if (!this.ambientRunning) {
      this.startAmbient();
    } else if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    if (!this.ctx || this.ctx.state !== "running") {
      this.armAmbientAutoStart();
    }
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
    const prevSoundscape = this.prefs.ambientSoundscape;
    const nextPrefs: AudioSanctuaryPrefs = {
      ...this.prefs,
      ...partial,
      ambientSoundscape: normalizeAmbientSoundscape(
        partial.ambientSoundscape ?? this.prefs.ambientSoundscape
      ),
      voiceSpeed: normalizeVoiceSpeed(partial.voiceSpeed ?? this.prefs.voiceSpeed),
    };
    this.prefs = nextPrefs;
    sfx.enabled = this.prefs.sfxOn;
    this.persist();

    if (partial.voiceSpeed !== undefined && this.currentAudio && this.currentAudioBaseSpeed > 0) {
      const ratio = this.prefs.voiceSpeed / this.currentAudioBaseSpeed;
      this.currentAudio.playbackRate = Math.min(2.5, Math.max(0.4, ratio));
    }

    const soundscapeChanged = nextPrefs.ambientSoundscape !== prevSoundscape;
    if (partial.ambientOn !== undefined) {
      if (partial.ambientOn) {
        if (this.ambientRunning && soundscapeChanged) {
          this.switchAmbientSoundscape();
        } else {
          this.startAmbient();
        }
      } else {
        this.stopAmbient();
      }
    } else if (soundscapeChanged && this.prefs.ambientOn) {
      if (this.ambientRunning) {
        this.switchAmbientSoundscape();
      } else {
        this.startAmbient();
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

  private createStereoReverbImpulse(ctx: AudioContext, seconds = 2.6): AudioBuffer {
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

  /** Seamless equal-power crossfaded noise buffer (pink or brown) with 0.0 dB loop seam dip */
  private createSeamlessNoiseBuffer(
    ctx: AudioContext,
    kind: "pink" | "brown",
    seconds = 14
  ): AudioBuffer {
    const cacheKey = `${kind}:${ctx.sampleRate}:${seconds}`;
    const cached = this.noiseBufCache.get(cacheKey);
    if (cached) return cached;

    const rate = ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const fadeLen = Math.floor(rate * 1.0);
    const buf = ctx.createBuffer(2, len, rate);

    for (let ch = 0; ch < 2; ch++) {
      const raw = new Float32Array(len + fadeLen);
      if (kind === "brown") {
        let last = 0;
        for (let i = 0; i < raw.length; i++) {
          const white = Math.random() * 2 - 1;
          last = (last + 0.024 * white) / 1.024;
          raw[i] = last * 3.2;
        }
      } else {
        let b0 = 0;
        let b1 = 0;
        let b2 = 0;
        let b3 = 0;
        let b4 = 0;
        let b5 = 0;
        let b6 = 0;
        for (let i = 0; i < raw.length; i++) {
          const w = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + w * 0.0555179;
          b1 = 0.99332 * b1 + w * 0.0750759;
          b2 = 0.96900 * b2 + w * 0.1538520;
          b3 = 0.86650 * b3 + w * 0.3104856;
          b4 = 0.55000 * b4 + w * 0.5329522;
          b5 = -0.7616 * b5 - w * 0.0168980;
          raw[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.08;
          b6 = w * 0.115926;
        }
      }

      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        if (i < fadeLen) {
          // Equal-power sin/cos crossfade keeps uncorrelated noise RMS flat (0 dB dip)
          const angle = (i / fadeLen) * (Math.PI * 0.5);
          data[i] = raw[i] * Math.sin(angle) + raw[len + i] * Math.cos(angle);
        } else {
          data[i] = raw[i];
        }
      }
    }

    this.noiseBufCache.set(cacheKey, buf);
    return buf;
  }

  private ensureAmbientBus(): AudioContext | null {
    if (typeof window === "undefined") return null;
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!this.ctx) {
      try {
        // Larger playback render buffer prevents underrun hiccups during GC/UI/background pauses
        this.ctx = new Ctor({ latencyHint: "playback" });
      } catch {
        this.ctx = new Ctor();
      }
      this.ctx.onstatechange = () => {
        if (
          this.ambientRunning &&
          this.prefs.ambientOn &&
          this.ctx &&
          this.ctx.state === "suspended" &&
          typeof document !== "undefined" &&
          !document.hidden
        ) {
          this.ctx.resume().catch(() => {});
        }
      };
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    const ctx = this.ctx;
    if (!this.masterGain || !this.duckGain) {
      this.masterGain = ctx.createGain();
      this.masterGain.gain.setValueAtTime(
        this.micMuted || this.ambientSuspended ? 0.0001 : this.prefs.ambientVolume,
        ctx.currentTime
      );
      this.duckGain = ctx.createGain();
      this.duckGain.gain.setValueAtTime(1.0, ctx.currentTime);
      this.duckGain.connect(this.masterGain);
      this.masterGain.connect(ctx.destination);
    }
    return ctx;
  }

  private fadeOutActiveSession(fadeSec = 0.45) {
    if (this.noteTimer) {
      clearTimeout(this.noteTimer);
      this.noteTimer = null;
    }
    const prevGain = this.activeSessionGain;
    const prevSources = this.activeSources;
    this.activeSessionGain = null;
    this.activeSources = [];

    if (prevGain && this.ctx) {
      const now = this.ctx.currentTime;
      try {
        prevGain.gain.cancelScheduledValues(now);
        prevGain.gain.setValueAtTime(Math.max(0.0001, prevGain.gain.value), now);
        prevGain.gain.exponentialRampToValueAtTime(0.0001, now + fadeSec);
      } catch {
        // ignore
      }
    }

    setTimeout(() => {
      for (const node of prevSources) {
        try {
          node.stop();
          node.disconnect();
        } catch {
          // ignore
        }
      }
      if (prevGain) {
        try {
          prevGain.disconnect();
        } catch {
          // ignore
        }
      }
    }, Math.ceil((fadeSec + 0.18) * 1000));
  }

  private switchAmbientSoundscape() {
    if (!this.prefs.ambientOn) return;
    this.fadeOutActiveSession(0.45);
    this.ambientRunning = false;
    this.startAmbient(0.75);
  }

  private startAmbient(fadeInSec = 1.4) {
    if (typeof window === "undefined") return;
    if (this.ambientRunning && this.activeSoundscape === this.prefs.ambientSoundscape) {
      return;
    }

    const ctx = this.ensureAmbientBus();
    if (!ctx || !this.duckGain || !this.masterGain) return;

    this.fadeOutActiveSession(0.35);

    const sessionId = ++this.ambientSessionId;
    const mode = this.prefs.ambientSoundscape;
    this.activeSoundscape = mode;
    this.ambientRunning = true;
    sfx.setExternalAudioActive(true);

    const now = ctx.currentTime;
    const targetMaster =
      this.micMuted || this.ambientSuspended ? 0.0001 : this.prefs.ambientVolume;
    this.masterGain.gain.setTargetAtTime(targetMaster, now, 0.2);

    const sessionGain = ctx.createGain();
    sessionGain.gain.setValueAtTime(0.0001, now);
    sessionGain.gain.linearRampToValueAtTime(1.0, now + fadeInSec);
    sessionGain.connect(this.duckGain);
    this.activeSessionGain = sessionGain;

    const sources: AudioScheduledSourceNode[] = [];
    this.activeSources = sources;

    if (mode === "felt_piano") {
      this.buildFeltPianoScene(ctx, sessionGain, sources, sessionId);
    } else if (mode === "soft_rain") {
      this.buildSoftRainScene(ctx, sessionGain, sources, sessionId);
    } else if (mode === "brown_noise") {
      this.buildBrownNoiseScene(ctx, sessionGain, sources);
    } else if (mode === "bilateral_drift") {
      this.buildBilateralDriftScene(ctx, sessionGain, sources);
    } else if (mode === "forest_breeze") {
      this.buildForestBreezeScene(ctx, sessionGain, sources);
    } else if (mode === "warm_hearth") {
      this.buildWarmHearthScene(ctx, sessionGain, sources, sessionId);
    }
  }

  private buildFeltPianoScene(
    ctx: AudioContext,
    out: GainNode,
    sources: AudioScheduledSourceNode[],
    sessionId: number
  ) {
    if (!this.convolver) {
      this.convolver = ctx.createConvolver();
      this.convolver.buffer = this.createStereoReverbImpulse(ctx, 2.6);
    }

    const wetGain = ctx.createGain();
    wetGain.gain.setValueAtTime(0.72, ctx.currentTime);
    const dryGain = ctx.createGain();
    dryGain.gain.setValueAtTime(0.32, ctx.currentTime);

    const warmthFilter = ctx.createBiquadFilter();
    warmthFilter.type = "lowpass";
    warmthFilter.frequency.setValueAtTime(1150, ctx.currentTime);
    warmthFilter.Q.setValueAtTime(0.4, ctx.currentTime);

    const sceneConvolver = ctx.createConvolver();
    sceneConvolver.buffer = this.convolver.buffer;
    sceneConvolver.connect(wetGain);
    wetGain.connect(warmthFilter);
    dryGain.connect(warmthFilter);
    warmthFilter.connect(out);

    // 1. Almost-imperceptible breathing warm pad (D2 + A2)
    const padGain = ctx.createGain();
    padGain.gain.setValueAtTime(0.032, ctx.currentTime);
    padGain.connect(warmthFilter);

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.setValueAtTime(0.08, ctx.currentTime);
    lfoGain.gain.setValueAtTime(0.012, ctx.currentTime);
    lfo.connect(lfoGain);
    lfoGain.connect(padGain.gain);
    lfo.start();
    sources.push(lfo);

    for (const freq of [73.42, 110.0]) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      osc.connect(padGain);
      osc.start();
      sources.push(osc);
    }

    // 2. Sparse lingering felt-piano notes
    const scheduleNextNote = () => {
      if (!this.ambientRunning || this.ambientSessionId !== sessionId || !this.ctx) return;

      if (this.ctx.state === "running") {
        const stepChoices = [-2, -1, 1, 2, 3];
        const delta = stepChoices[Math.floor(Math.random() * stepChoices.length)];
        this.lastNoteIdx = Math.max(
          0,
          Math.min(LULLY_NOTES_HZ.length - 1, this.lastNoteIdx + delta)
        );
        const freq = LULLY_NOTES_HZ[this.lastNoteIdx];

        this.playLingeringNote(freq, dryGain, sceneConvolver, 1);

        if (Math.random() < 0.28) {
          const companionIdx = Math.min(LULLY_NOTES_HZ.length - 1, this.lastNoteIdx + 2);
          setTimeout(() => {
            if (
              this.ambientRunning &&
              this.ambientSessionId === sessionId &&
              this.ctx?.state === "running"
            ) {
              this.playLingeringNote(LULLY_NOTES_HZ[companionIdx], dryGain, sceneConvolver, 0.55);
            }
          }, 480);
        }
      }

      const nextDelayMs = 2800 + Math.random() * 2600;
      this.noteTimer = setTimeout(scheduleNextNote, nextDelayMs);
    };

    this.noteTimer = setTimeout(scheduleNextNote, 450);
  }

  private buildSoftRainScene(
    ctx: AudioContext,
    out: GainNode,
    sources: AudioScheduledSourceNode[],
    sessionId: number
  ) {
    const now = ctx.currentTime;
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = this.createSeamlessNoiseBuffer(ctx, "pink", 14);
    rainSrc.loop = true;

    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.setValueAtTime(160, now);

    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(1250, now);
    lp.Q.setValueAtTime(0.45, now);

    // Slow organic rain shower breath
    const swellLfo = ctx.createOscillator();
    const swellDepth = ctx.createGain();
    swellLfo.frequency.setValueAtTime(0.07, now);
    swellDepth.gain.setValueAtTime(220, now);
    swellLfo.connect(swellDepth);
    swellDepth.connect(lp.frequency);
    swellLfo.start();
    sources.push(swellLfo);

    const bedGain = ctx.createGain();
    bedGain.gain.setValueAtTime(0.42, now);

    rainSrc.connect(hp);
    hp.connect(lp);
    lp.connect(bedGain);
    bedGain.connect(out);
    rainSrc.start();
    sources.push(rainSrc);

    // Occasional distant window raindrop plinks
    const scheduleDrop = () => {
      if (!this.ambientRunning || this.ambientSessionId !== sessionId || !this.ctx) return;
      if (this.ctx.state === "running") {
        const t = this.ctx.currentTime;
        const dropOsc = this.ctx.createOscillator();
        const dropGain = this.ctx.createGain();
        const panner = this.ctx.createStereoPanner();
        const baseHz = 720 + Math.random() * 520;
        dropOsc.type = "sine";
        dropOsc.frequency.setValueAtTime(baseHz, t);
        dropOsc.frequency.exponentialRampToValueAtTime(baseHz * 1.24, t + 0.055);
        dropGain.gain.setValueAtTime(0.0001, t);
        dropGain.gain.linearRampToValueAtTime(0.018 + Math.random() * 0.014, t + 0.006);
        dropGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
        panner.pan.setValueAtTime((Math.random() * 2 - 1) * 0.65, t);

        dropOsc.connect(dropGain);
        dropGain.connect(panner);
        panner.connect(out);
        dropOsc.onended = () => {
          try {
            dropOsc.disconnect();
            dropGain.disconnect();
            panner.disconnect();
          } catch {
            // ignore
          }
        };
        dropOsc.start(t);
        dropOsc.stop(t + 0.16);
      }

      this.noteTimer = setTimeout(scheduleDrop, 900 + Math.random() * 2200);
    };

    this.noteTimer = setTimeout(scheduleDrop, 1100);
  }

  private buildBrownNoiseScene(
    ctx: AudioContext,
    out: GainNode,
    sources: AudioScheduledSourceNode[]
  ) {
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.createSeamlessNoiseBuffer(ctx, "brown", 14);
    src.loop = true;

    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.setValueAtTime(34, now);

    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(290, now);
    lp.Q.setValueAtTime(0.5, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.58, now);

    src.connect(hp);
    hp.connect(lp);
    lp.connect(gain);
    gain.connect(out);
    src.start();
    sources.push(src);
  }

  private buildBilateralDriftScene(
    ctx: AudioContext,
    out: GainNode,
    sources: AudioScheduledSourceNode[]
  ) {
    const now = ctx.currentTime;

    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(0, now);

    // Smooth ~3.1s left-to-right bilateral glide (0.16 Hz full cycle)
    const panLfo = ctx.createOscillator();
    const panDepth = ctx.createGain();
    panLfo.type = "sine";
    panLfo.frequency.setValueAtTime(0.16, now);
    panDepth.gain.setValueAtTime(0.76, now);
    panLfo.connect(panDepth);
    panDepth.connect(panner.pan);
    panLfo.start();
    sources.push(panLfo);

    const warmth = ctx.createBiquadFilter();
    warmth.type = "lowpass";
    warmth.frequency.setValueAtTime(720, now);

    // Subtle amplitude pulse synced softly to bilateral rhythm
    const toneGain = ctx.createGain();
    toneGain.gain.setValueAtTime(0.11, now);
    const ampLfo = ctx.createOscillator();
    const ampDepth = ctx.createGain();
    ampLfo.frequency.setValueAtTime(0.32, now);
    ampDepth.gain.setValueAtTime(0.025, now);
    ampLfo.connect(ampDepth);
    ampDepth.connect(toneGain.gain);
    ampLfo.start();
    sources.push(ampLfo);

    const partials: [number, number][] = [
      [130.81, 0.34], // C3 warm sub bed
      [261.63, 0.52], // C4 main calm fundamental
      [392.0, 0.14], // G4 open fifth warmth
    ];

    for (const [freq, weight] of partials) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(weight, now);
      osc.connect(g);
      g.connect(toneGain);
      osc.start();
      sources.push(osc);
    }

    toneGain.connect(warmth);
    warmth.connect(panner);
    panner.connect(out);
  }

  private buildForestBreezeScene(
    ctx: AudioContext,
    out: GainNode,
    sources: AudioScheduledSourceNode[]
  ) {
    const now = ctx.currentTime;
    const noiseBuf = this.createSeamlessNoiseBuffer(ctx, "pink", 14);

    // Canopy swell layer
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuf;
    windSrc.loop = true;

    const canopyFilter = ctx.createBiquadFilter();
    canopyFilter.type = "bandpass";
    canopyFilter.frequency.setValueAtTime(460, now);
    canopyFilter.Q.setValueAtTime(0.85, now);

    const breezeLfo = ctx.createOscillator();
    const breezeDepth = ctx.createGain();
    breezeLfo.frequency.setValueAtTime(0.065, now);
    breezeDepth.gain.setValueAtTime(210, now);
    breezeLfo.connect(breezeDepth);
    breezeDepth.connect(canopyFilter.frequency);
    breezeLfo.start();
    sources.push(breezeLfo);

    const canopyGain = ctx.createGain();
    canopyGain.gain.setValueAtTime(0.36, now);

    const gainLfo = ctx.createOscillator();
    const gainDepth = ctx.createGain();
    gainLfo.frequency.setValueAtTime(0.055, now);
    gainDepth.gain.setValueAtTime(0.11, now);
    gainLfo.connect(gainDepth);
    gainDepth.connect(canopyGain.gain);
    gainLfo.start();
    sources.push(gainLfo);

    windSrc.connect(canopyFilter);
    canopyFilter.connect(canopyGain);
    canopyGain.connect(out);
    windSrc.start();
    sources.push(windSrc);

    // Soft distant pine leaf rustle
    const leafSrc = ctx.createBufferSource();
    leafSrc.buffer = noiseBuf;
    leafSrc.loop = true;
    const leafFilter = ctx.createBiquadFilter();
    leafFilter.type = "bandpass";
    leafFilter.frequency.setValueAtTime(1450, now);
    leafFilter.Q.setValueAtTime(1.4, now);
    const leafGain = ctx.createGain();
    leafGain.gain.setValueAtTime(0.09, now);

    leafSrc.connect(leafFilter);
    leafFilter.connect(leafGain);
    leafGain.connect(out);
    leafSrc.start();
    sources.push(leafSrc);
  }

  private buildWarmHearthScene(
    ctx: AudioContext,
    out: GainNode,
    sources: AudioScheduledSourceNode[],
    sessionId: number
  ) {
    const now = ctx.currentTime;

    // Warm low chimney rumble
    const rumbleSrc = ctx.createBufferSource();
    rumbleSrc.buffer = this.createSeamlessNoiseBuffer(ctx, "brown", 14);
    rumbleSrc.loop = true;

    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(185, now);

    const rumbleGain = ctx.createGain();
    rumbleGain.gain.setValueAtTime(0.46, now);

    const flickerLfo = ctx.createOscillator();
    const flickerDepth = ctx.createGain();
    flickerLfo.frequency.setValueAtTime(0.15, now);
    flickerDepth.gain.setValueAtTime(0.09, now);
    flickerLfo.connect(flickerDepth);
    flickerDepth.connect(rumbleGain.gain);
    flickerLfo.start();
    sources.push(flickerLfo);

    rumbleSrc.connect(lp);
    lp.connect(rumbleGain);
    rumbleGain.connect(out);
    rumbleSrc.start();
    sources.push(rumbleSrc);

    // Pre-bake one tiny 14ms crisp ember crackle buffer reused across sparks
    const crackleLen = Math.floor(ctx.sampleRate * 0.014);
    const crackleBuf = ctx.createBuffer(1, crackleLen, ctx.sampleRate);
    const cData = crackleBuf.getChannelData(0);
    for (let i = 0; i < crackleLen; i++) {
      const env = Math.exp((-i / crackleLen) * 5.2);
      cData[i] = (Math.random() * 2 - 1) * env;
    }

    const scheduleCrackle = () => {
      if (!this.ambientRunning || this.ambientSessionId !== sessionId || !this.ctx) return;
      if (this.ctx.state === "running") {
        const t = this.ctx.currentTime;
        const spark = this.ctx.createBufferSource();
        spark.buffer = crackleBuf;

        const bp = this.ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.setValueAtTime(1150 + Math.random() * 1700, t);
        bp.Q.setValueAtTime(1.8, t);

        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.045 + Math.random() * 0.06, t);

        const panner = this.ctx.createStereoPanner();
        panner.pan.setValueAtTime((Math.random() * 2 - 1) * 0.45, t);

        spark.connect(bp);
        bp.connect(g);
        g.connect(panner);
        panner.connect(out);
        spark.onended = () => {
          try {
            spark.disconnect();
            bp.disconnect();
            g.disconnect();
            panner.disconnect();
          } catch {
            // ignore
          }
        };
        spark.start(t);
      }

      this.noteTimer = setTimeout(scheduleCrackle, 320 + Math.random() * 1450);
    };

    this.noteTimer = setTimeout(scheduleCrackle, 500);
  }

  private playLingeringNote(
    freq: number,
    dryGain: GainNode,
    convolver: ConvolverNode,
    velocityScale = 1
  ) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const noteGain = ctx.createGain();
    const peak = 0.085 * velocityScale * (0.8 + Math.random() * 0.3);
    const tailSec = 6.5 + Math.random() * 2.8;

    noteGain.gain.setValueAtTime(0.0001, now);
    noteGain.gain.linearRampToValueAtTime(peak, now + 0.065);
    noteGain.gain.exponentialRampToValueAtTime(peak * 0.35, now + 1.4);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, now + tailSec);

    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime((Math.random() * 2 - 1) * 0.42, now);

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
    panner.connect(convolver);
    panner.connect(dryGain);

    osc1.onended = () => {
      try {
        osc1.disconnect();
        osc2.disconnect();
        overtoneGain.disconnect();
        noteGain.disconnect();
        panner.disconnect();
      } catch {
        // ignore
      }
    };
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + tailSec + 0.1);
    osc2.stop(now + tailSec + 0.1);
  }

  private stopAmbient() {
    this.ambientRunning = false;
    this.activeSoundscape = null;
    this.ambientSessionId++;
    sfx.setExternalAudioActive(false);
    this.fadeOutActiveSession(0.45);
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
  prefetchGentleCue(text: string, voice: VoiceId = "af_nicole", speed = 0.74) {
    if (typeof window === "undefined" || isWebMode()) return;
    void this.fetchClip(text, voice, speed);
  }

  /**
   * Speaks a whisper-soft, unhurried meditation cue (used in Take a Breath).
   * Uses ONLY local Kokoro-82M neural TTS (`af_nicole` at slow 0.74x pace, low whisper volume).
   * Never falls back to generic/default OS speechSynthesis voices - silence is calmer than a
   * robotic fallback voice. Resolves `true` if audio played to completion, `false` otherwise.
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
  ): Promise<boolean> {
    if (typeof window === "undefined" || this.micMuted || isWebMode()) {
      options?.onEnd?.();
      return false;
    }
    const cleaned = text.replace(/\s+/g, " ").trim();
    if (!cleaned) {
      options?.onEnd?.();
      return false;
    }

    this.stopSpeaking();
    const runId = this.speakRunId;
    const voice = options?.voice || "af_nicole";
    const speed = normalizeVoiceSpeed(options?.speed ?? 0.74);
    const volume = options?.volume ?? 0.28;

    const controller = new AbortController();
    this.abortController = controller;
    let played = false;
    try {
      const blob = await this.fetchClip(cleaned, voice, speed, controller.signal);
      if (this.speakRunId !== runId || controller.signal.aborted || !blob) {
        return false;
      }
      options?.onStart?.();
      played = await this.playBlob(blob, runId, speed, {
        volume,
        lockPlaybackRate: true,
      });
      return played;
    } finally {
      if (this.speakRunId === runId) {
        options?.onEnd?.();
      }
    }
  }
}

export const audioSanctuary = new MirrorAudioController();
