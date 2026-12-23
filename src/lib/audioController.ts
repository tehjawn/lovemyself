"use client";

import { sfx } from "@/lib/sfx";
import { isWebMode } from "@/lib/webStore";

export type VoiceId = "af_bella" | "af_nicole" | "af_sky" | "bf_emma";

export interface AudioSanctuaryPrefs {
  ambientOn: boolean;
  ambientVolume: number; // 0.05 - 0.6
  voiceGuideOn: boolean;
  voiceId: VoiceId;
  sfxOn: boolean;
}

const PREFS_KEY = "mirror_audio_sanctuary_v2";

export const DEFAULT_AUDIO_PREFS: AudioSanctuaryPrefs = {
  ambientOn: true,
  ambientVolume: 0.24,
  voiceGuideOn: true,
  voiceId: "af_nicole",
  sfxOn: true,
};

// Warm open D Major 9 pentatonic palette (Hz) — weightless, lully, zero tension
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

  // Voice Guide playback
  private currentAudio: HTMLAudioElement | null = null;
  private currentObjectUrl: string | null = null;
  private abortController: AbortController | null = null;
  private speaking = false;

  constructor() {
    if (typeof window !== "undefined") {
      try {
        const raw = window.localStorage.getItem(PREFS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          this.prefs = { ...DEFAULT_AUDIO_PREFS, ...parsed };
          sfx.enabled = this.prefs.sfxOn;
        }
      } catch {
        // ignore
      }

      if (this.prefs.ambientOn) {
        this.armAmbientAutoStart();
      }
    }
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

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    fn(this.getPrefs(), this.speaking);
    return () => this.listeners.delete(fn);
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
    this.prefs = { ...this.prefs, ...partial };
    sfx.enabled = this.prefs.sfxOn;
    this.persist();

    if (partial.ambientOn !== undefined) {
      if (partial.ambientOn) {
        this.startAmbient();
      } else {
        this.stopAmbient();
      }
    }

    if (partial.ambientVolume !== undefined && this.masterGain && this.ctx) {
      const target = this.micMuted ? 0.0001 : this.prefs.ambientVolume;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.25);
    }

    if (partial.voiceGuideOn === false) {
      this.stopSpeaking();
    }

    this.emit();
  }

  /** Pause ambient & speech cleanly whenever the user records microphone audio */
  setRecordingActive(active: boolean) {
    this.micMuted = active;
    if (active) this.stopSpeaking();
    if (this.masterGain && this.ctx) {
      const target = active ? 0.0001 : this.prefs.ambientOn ? this.prefs.ambientVolume : 0.0001;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.15);
    }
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
      this.micMuted ? 0.0001 : this.prefs.ambientVolume,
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

  stopSpeaking() {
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
  }

  private speakViaBrowserSpeech(cleaned: string) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      this.stopSpeaking();
      return;
    }
    try {
      const utter = new SpeechSynthesisUtterance(cleaned);
      utter.rate = 0.92;
      utter.pitch = 1.02;
      const voices = window.speechSynthesis.getVoices();
      const preferred = [
        "Samantha",
        "Ava",
        "Allison",
        "Nicky",
        "Victoria",
        "Karen",
        "Google US English",
      ];
      const match =
        preferred
          .map((name) => voices.find((v) => v.name.includes(name)))
          .find(Boolean) ||
        voices.find((v) => v.lang.startsWith("en") && /female|samantha|ava|serena/i.test(v.name)) ||
        voices.find((v) => v.lang.startsWith("en"));
      if (match) utter.voice = match;
      utter.onend = () => this.stopSpeaking();
      utter.onerror = () => this.stopSpeaking();
      window.speechSynthesis.speak(utter);
    } catch {
      this.stopSpeaking();
    }
  }

  /**
   * Speaks text through local offline Kokoro-82M neural TTS (/api/tts) on Mac,
   * with automatic gentle Web Speech fallback when hosted on the web.
   */
  async speak(text: string, options?: { force?: boolean; voice?: VoiceId }) {
    if (typeof window === "undefined") return;
    if (!options?.force && !this.prefs.voiceGuideOn) return;
    if (this.micMuted) return;

    const cleaned = text.trim();
    if (!cleaned) return;

    this.stopSpeaking();
    this.speaking = true;
    this.setDuck(true);
    this.emit();

    if (isWebMode()) {
      this.speakViaBrowserSpeech(cleaned);
      return;
    }

    const controller = new AbortController();
    this.abortController = controller;

    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          text: cleaned,
          voice: options?.voice || this.prefs.voiceId,
        }),
      });
      if (!res.ok) throw new Error("TTS request failed");

      const blob = await res.blob();
      if (controller.signal.aborted) return;

      const url = URL.createObjectURL(blob);
      this.currentObjectUrl = url;
      const audio = new Audio(url);
      this.currentAudio = audio;

      audio.onended = () => this.stopSpeaking();
      audio.onerror = () => this.stopSpeaking();
      await audio.play();
    } catch {
      if (!controller.signal.aborted) {
        this.speakViaBrowserSpeech(cleaned);
      }
    }
  }
}

export const audioSanctuary = new MirrorAudioController();
