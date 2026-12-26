import fs from "fs";
import path from "path";
import crypto from "crypto";
import { execFile } from "child_process";
import { promisify } from "util";
import { ensureDataDirectories } from "@/db";

const execFileAsync = promisify(execFile);

export type KokoroVoiceId = "af_bella" | "af_nicole" | "af_sky" | "bf_emma";

export const KOKORO_VOICES: {
  id: KokoroVoiceId;
  name: string;
  vibe: string;
}[] = [
  { id: "af_nicole", name: "Nicole", vibe: "Whisper-soft" },
  { id: "af_bella", name: "Bella", vibe: "Warm & gentle" },
  { id: "af_sky", name: "Sky", vibe: "Light & airy" },
  { id: "bf_emma", name: "Emma", vibe: "Soft British" },
];

const VALID_VOICES = new Set<string>(KOKORO_VOICES.map((v) => v.id));

export const DEFAULT_TTS_SPEED = 1.25;
export const MIN_TTS_SPEED = 0.75;
export const MAX_TTS_SPEED = 1.6;

export function normalizeTtsSpeed(input?: number): number {
  if (typeof input !== "number" || !Number.isFinite(input)) {
    return DEFAULT_TTS_SPEED;
  }
  const clamped = Math.min(MAX_TTS_SPEED, Math.max(MIN_TTS_SPEED, input));
  return Math.round(clamped * 100) / 100;
}

interface KokoroAudioOutput {
  toBlob?: () => Blob;
  toWav?: () => ArrayBuffer | Uint8Array;
  save: (filePath: string) => Promise<void>;
}

interface KokoroInstance {
  generate: (
    text: string,
    options?: { voice?: string; speed?: number }
  ) => Promise<KokoroAudioOutput>;
}

declare global {
  // eslint-disable-next-line no-var
  var __mirrorKokoroPromise: Promise<KokoroInstance> | undefined;
  // eslint-disable-next-line no-var
  var __mirrorTtsMemCache: Map<string, Buffer> | undefined;
  // eslint-disable-next-line no-var
  var __mirrorTtsInFlight: Map<string, Promise<{ wavBuffer: Buffer; engine: "kokoro-82m" | "macos-say" }>> | undefined;
}

const MAX_MEM_CACHE_ENTRIES = 64;

function getMemCache(): Map<string, Buffer> {
  if (!globalThis.__mirrorTtsMemCache) {
    globalThis.__mirrorTtsMemCache = new Map();
  }
  return globalThis.__mirrorTtsMemCache;
}

function getInFlight(): Map<string, Promise<{ wavBuffer: Buffer; engine: "kokoro-82m" | "macos-say" }>> {
  if (!globalThis.__mirrorTtsInFlight) {
    globalThis.__mirrorTtsInFlight = new Map();
  }
  return globalThis.__mirrorTtsInFlight;
}

function putMemCache(key: string, buf: Buffer) {
  const cache = getMemCache();
  if (cache.has(key)) cache.delete(key);
  cache.set(key, buf);
  if (cache.size > MAX_MEM_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
}

function getAudioCacheDir(): string {
  const { root } = ensureDataDirectories();
  const dir = path.join(root, "audio-cache");
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  return dir;
}

function getKokoroCacheDir(): string {
  const { modelsDir } = ensureDataDirectories();
  const dir = path.join(modelsDir, "kokoro");
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  return dir;
}

async function getKokoro(): Promise<KokoroInstance> {
  if (globalThis.__mirrorKokoroPromise) {
    return globalThis.__mirrorKokoroPromise;
  }

  globalThis.__mirrorKokoroPromise = (async () => {
    const cacheDir = getKokoroCacheDir();
    // Point Hugging Face / transformers cache strictly into Mirror's single local models folder
    process.env.HF_HOME = cacheDir;
    process.env.TRANSFORMERS_CACHE = cacheDir;
    process.env.XDG_CACHE_HOME = cacheDir;

    const { KokoroTTS } = await import("kokoro-js");
    const tts = await KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", {
      dtype: "q8",
      device: "cpu",
    });
    return tts as unknown as KokoroInstance;
  })();

  globalThis.__mirrorKokoroPromise.catch(() => {
    globalThis.__mirrorKokoroPromise = undefined;
  });

  return globalThis.__mirrorKokoroPromise;
}

/**
 * Quietly pre-warms Kokoro-82M into RAM so the user's very first spoken line
 * doesn't wait for ONNX model initialization.
 */
export function warmupKokoro(): void {
  void getKokoro().catch(() => {});
}

async function fallbackMacOsSayToWav(
  text: string,
  outWavPath: string,
  speed = DEFAULT_TTS_SPEED
): Promise<boolean> {
  const { tmpDir } = ensureDataDirectories();
  const nonce = crypto.randomBytes(8).toString("hex");
  const tmpTxt = path.join(tmpDir, `mirror-tts-${nonce}.txt`);
  const tmpAiff = path.join(tmpDir, `mirror-tts-${nonce}.aiff`);
  const wpm = String(Math.round(175 * normalizeTtsSpeed(speed)));
  try {
    // Write spoken text to an owner-only file so macOS `say` can never parse leading dashes as CLI flags
    fs.writeFileSync(tmpTxt, text, { mode: 0o600 });
    await execFileAsync("say", ["-v", "Samantha", "-r", wpm, "-f", tmpTxt, "-o", tmpAiff], {
      timeout: 20000,
    });
    await execFileAsync(
      "/opt/homebrew/bin/ffmpeg",
      ["-y", "-loglevel", "error", "-i", tmpAiff, "-ar", "24000", "-ac", "1", outWavPath],
      { timeout: 15000 }
    );
    if (fs.existsSync(outWavPath)) {
      try {
        fs.chmodSync(outWavPath, 0o600);
      } catch {
        // ignore
      }
      return true;
    }
    return false;
  } catch {
    return false;
  } finally {
    for (const f of [tmpTxt, tmpAiff]) {
      if (fs.existsSync(f)) {
        try {
          fs.unlinkSync(f);
        } catch {
          // ignore
        }
      }
    }
  }
}

export async function synthesizeSpeechLocally(
  rawText: string,
  voiceInput?: string,
  speedInput?: number
): Promise<{ wavBuffer: Buffer; engine: "kokoro-82m" | "macos-say"; cached: boolean }> {
  const cleanText = rawText.replace(/\s+/g, " ").trim().slice(0, 480);
  const voice: KokoroVoiceId =
    voiceInput && VALID_VOICES.has(voiceInput)
      ? (voiceInput as KokoroVoiceId)
      : "af_nicole";
  const speed = normalizeTtsSpeed(speedInput);

  const hash = crypto
    .createHash("sha256")
    .update(`kokoro-v2:${voice}:${speed.toFixed(2)}:${cleanText}`)
    .digest("hex")
    .slice(0, 24);

  // 1. Instant RAM hit (< 1ms)
  const memHit = getMemCache().get(hash);
  if (memHit) {
    return { wavBuffer: memHit, engine: "kokoro-82m", cached: true };
  }

  // 2. Fast disk cache hit (~2ms)
  const cacheDir = getAudioCacheDir();
  const cachePath = path.join(cacheDir, `${hash}.wav`);
  if (fs.existsSync(cachePath)) {
    const buf = fs.readFileSync(cachePath);
    putMemCache(hash, buf);
    return { wavBuffer: buf, engine: "kokoro-82m", cached: true };
  }

  // 3. Deduplicate concurrent requests for the same sentence (e.g. prefetch + speak)
  const inFlight = getInFlight();
  const existingJob = inFlight.get(hash);
  if (existingJob) {
    const res = await existingJob;
    return { ...res, cached: true };
  }

  const job = (async (): Promise<{ wavBuffer: Buffer; engine: "kokoro-82m" | "macos-say" }> => {
    try {
      const tts = await getKokoro();
      // Native Kokoro neural pacing (no pitch distortion; defaults to 1.25x)
      const audio = await tts.generate(cleanText, { voice, speed });

      let wavBuffer: Buffer;
      if (typeof audio.toBlob === "function") {
        const blob = audio.toBlob();
        wavBuffer = Buffer.from(await blob.arrayBuffer());
        // Write to disk cache asynchronously with owner-only permissions
        void fs.promises.writeFile(cachePath, wavBuffer, { mode: 0o600 }).catch(() => {});
      } else if (typeof audio.toWav === "function") {
        const wav = audio.toWav();
        wavBuffer = Buffer.from(wav instanceof Uint8Array ? wav : new Uint8Array(wav));
        void fs.promises.writeFile(cachePath, wavBuffer, { mode: 0o600 }).catch(() => {});
      } else {
        await audio.save(cachePath);
        try {
          fs.chmodSync(cachePath, 0o600);
        } catch {
          // ignore
        }
        wavBuffer = fs.readFileSync(cachePath);
      }

      putMemCache(hash, wavBuffer);
      return { wavBuffer, engine: "kokoro-82m" };
    } catch {
      const fallbackPath = path.join(cacheDir, `say-${hash}.wav`);
      if (fs.existsSync(fallbackPath)) {
        const buf = fs.readFileSync(fallbackPath);
        putMemCache(hash, buf);
        return { wavBuffer: buf, engine: "macos-say" };
      }
      const ok = await fallbackMacOsSayToWav(cleanText, fallbackPath, speed);
      if (!ok) {
        throw new Error("Offline TTS synthesis unavailable");
      }
      const buf = fs.readFileSync(fallbackPath);
      putMemCache(hash, buf);
      return { wavBuffer: buf, engine: "macos-say" };
    }
  })();

  inFlight.set(hash, job);
  try {
    const result = await job;
    return { ...result, cached: false };
  } finally {
    inFlight.delete(hash);
  }
}
