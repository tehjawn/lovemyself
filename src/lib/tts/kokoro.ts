import fs from "fs";
import path from "path";
import os from "os";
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

interface KokoroInstance {
  generate: (
    text: string,
    options?: { voice?: string; speed?: number }
  ) => Promise<{ toBlob?: () => Blob; save: (filePath: string) => Promise<void> }>;
}

declare global {
  // eslint-disable-next-line no-var
  var __mirrorKokoroPromise: Promise<KokoroInstance> | undefined;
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

async function fallbackMacOsSayToWav(text: string, outWavPath: string): Promise<boolean> {
  const tmpAiff = path.join(os.tmpdir(), `mirror-tts-${Date.now()}.aiff`);
  try {
    await execFileAsync("say", ["-v", "Samantha", "-r", "168", "-o", tmpAiff, text], {
      timeout: 20000,
    });
    await execFileAsync(
      "/opt/homebrew/bin/ffmpeg",
      ["-y", "-loglevel", "error", "-i", tmpAiff, "-ar", "24000", "-ac", "1", outWavPath],
      { timeout: 15000 }
    );
    return fs.existsSync(outWavPath);
  } catch {
    return false;
  } finally {
    if (fs.existsSync(tmpAiff)) {
      try {
        fs.unlinkSync(tmpAiff);
      } catch {
        // ignore
      }
    }
  }
}

export async function synthesizeSpeechLocally(
  rawText: string,
  voiceInput?: string
): Promise<{ wavBuffer: Buffer; engine: "kokoro-82m" | "macos-say"; cached: boolean }> {
  const cleanText = rawText.replace(/\s+/g, " ").trim().slice(0, 480);
  const voice: KokoroVoiceId =
    voiceInput && VALID_VOICES.has(voiceInput)
      ? (voiceInput as KokoroVoiceId)
      : "af_nicole";

  const cacheDir = getAudioCacheDir();
  const hash = crypto
    .createHash("sha256")
    .update(`kokoro-v1:${voice}:${cleanText}`)
    .digest("hex")
    .slice(0, 24);
  const cachePath = path.join(cacheDir, `${hash}.wav`);

  if (fs.existsSync(cachePath)) {
    return {
      wavBuffer: fs.readFileSync(cachePath),
      engine: "kokoro-82m",
      cached: true,
    };
  }

  try {
    const tts = await getKokoro();
    // Gently slower speed (0.94) gives an unhurried, calming cadence
    const audio = await tts.generate(cleanText, { voice, speed: 0.94 });
    await audio.save(cachePath);
    return {
      wavBuffer: fs.readFileSync(cachePath),
      engine: "kokoro-82m",
      cached: false,
    };
  } catch {
    const fallbackPath = path.join(cacheDir, `say-${hash}.wav`);
    if (fs.existsSync(fallbackPath)) {
      return {
        wavBuffer: fs.readFileSync(fallbackPath),
        engine: "macos-say",
        cached: true,
      };
    }
    const ok = await fallbackMacOsSayToWav(cleanText, fallbackPath);
    if (!ok) {
      throw new Error("Offline TTS synthesis unavailable");
    }
    return {
      wavBuffer: fs.readFileSync(fallbackPath),
      engine: "macos-say",
      cached: false,
    };
  }
}
