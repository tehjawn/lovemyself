import fs from "fs";
import path from "path";
import crypto from "crypto";
import { execFile } from "child_process";
import { promisify } from "util";
import { ensureDataDirectories } from "@/db";
import { getLocalSettings } from "@/lib/settings";

const execFileAsync = promisify(execFile);

export interface WhisperHealth {
  binaryAvailable: boolean;
  binaryPath: string;
  modelAvailable: boolean;
  modelPath: string;
  ffmpegAvailable: boolean;
  ready: boolean;
}

const BINARY_CACHE_TTL_MS = 5 * 60 * 1000;
const binaryResolveCache = new Map<string, { value: string | null; at: number }>();

async function resolveBinary(bin: string): Promise<string | null> {
  const now = Date.now();
  const cached = binaryResolveCache.get(bin);
  if (cached && now - cached.at < BINARY_CACHE_TTL_MS) {
    return cached.value;
  }

  let found: string | null = null;
  if (bin.includes("/") && fs.existsSync(bin)) {
    found = bin;
  } else {
    const candidates = [
      `/opt/homebrew/bin/${bin}`,
      `/usr/local/bin/${bin}`,
      `/usr/bin/${bin}`,
    ];
    for (const c of candidates) {
      if (fs.existsSync(c)) {
        found = c;
        break;
      }
    }
    if (!found) {
      try {
        const { stdout } = await execFileAsync("which", [bin]);
        found = stdout.trim() || null;
      } catch {
        found = null;
      }
    }
  }

  binaryResolveCache.set(bin, { value: found, at: now });
  return found;
}

export async function checkWhisperHealth(): Promise<WhisperHealth> {
  const settings = getLocalSettings();
  const resolvedBin =
    (await resolveBinary(settings.whisperBinPath)) ||
    (await resolveBinary("whisper-cli")) ||
    (await resolveBinary("whisper-cpp"));
  const resolvedFfmpeg = await resolveBinary("ffmpeg");
  const modelAvailable = Boolean(
    settings.whisperModelPath && fs.existsSync(settings.whisperModelPath)
  );

  return {
    binaryAvailable: Boolean(resolvedBin),
    binaryPath: resolvedBin || settings.whisperBinPath,
    modelAvailable,
    modelPath: settings.whisperModelPath,
    ffmpegAvailable: Boolean(resolvedFfmpeg),
    ready: Boolean(resolvedBin && modelAvailable),
  };
}

export interface WhisperTranscriptionResult {
  success: boolean;
  transcript: string;
  engine: "whisper.cpp" | "unavailable";
  message?: string;
}

/**
 * Offline Apple Silicon CoreML/Metal transcription using local whisper.cpp.
 * Automatically converts WebM/MP4 recordings to 16kHz mono WAV via local ffmpeg.
 */
export async function transcribeMediaLocally(
  absoluteMediaPath: string
): Promise<WhisperTranscriptionResult> {
  const health = await checkWhisperHealth();
  if (!health.ready) {
    return {
      success: false,
      transcript: "",
      engine: "unavailable",
      message: !health.binaryAvailable
        ? "whisper.cpp binary not installed yet (brew install whisper-cpp). Audio saved safely locally."
        : `GGML model not found at ${health.modelPath}. Audio saved safely locally.`,
    };
  }

  const { tmpDir } = ensureDataDirectories();
  const tmpWav = path.join(tmpDir, `mirror-${crypto.randomBytes(8).toString("hex")}.wav`);
  let inputPath = absoluteMediaPath;

  try {
    if (!absoluteMediaPath.endsWith(".wav")) {
      const ffmpegPath = await resolveBinary("ffmpeg");
      if (!ffmpegPath) {
        return {
          success: false,
          transcript: "",
          engine: "unavailable",
          message: "ffmpeg is required to convert browser recordings to 16kHz WAV for whisper.cpp.",
        };
      }
      await execFileAsync(ffmpegPath, [
        "-y",
        "-i",
        absoluteMediaPath,
        "-ar",
        "16000",
        "-ac",
        "1",
        "-c:a",
        "pcm_s16le",
        tmpWav,
      ]);
      try {
        fs.chmodSync(tmpWav, 0o600);
      } catch {
        // ignore
      }
      inputPath = tmpWav;
    }

    const { stdout } = await execFileAsync(
      health.binaryPath,
      ["-m", health.modelPath, "-f", inputPath, "--no-timestamps", "-nt", "-np"],
      { timeout: 120000 }
    );

    const cleaned = stdout
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("["))
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();

    return {
      success: true,
      transcript: cleaned,
      engine: "whisper.cpp",
    };
  } catch (err) {
    return {
      success: false,
      transcript: "",
      engine: "unavailable",
      message: err instanceof Error ? err.message : "Local whisper.cpp execution failed",
    };
  } finally {
    if (fs.existsSync(tmpWav)) {
      try {
        fs.unlinkSync(tmpWav);
      } catch {
        // ignore cleanup errors
      }
    }
  }
}
