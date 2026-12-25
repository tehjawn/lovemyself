import path from "path";
import { getSqlite, getMirrorPaths } from "@/db";
import type { LocalSettings } from "@/types/mirror";

export function getLocalSettings(): LocalSettings {
  const sqlite = getSqlite();
  const rows = sqlite
    .prepare("SELECT key, value FROM app_settings")
    .all() as { key: string; value: string }[];

  const map = new Map(rows.map((r) => [r.key, r.value]));
  const paths = getMirrorPaths();

  return {
    ollamaBaseUrl: map.get("ollamaBaseUrl") || "http://127.0.0.1:11434",
    ollamaModel: map.get("ollamaModel") || "qwen2.5:14b",
    whisperBinPath: map.get("whisperBinPath") || "/opt/homebrew/bin/whisper-cli",
    whisperModelPath:
      map.get("whisperModelPath") || path.join(paths.modelsDir, "ggml-small.en.bin"),
    sfxEnabled: map.get("sfxEnabled") !== "false",
    encryptionHint:
      map.get("encryptionHint") || "macOS FileVault / APFS Encrypted Volume Recommended",
  };
}

export function isLocalhostUrl(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    return (
      parsed.hostname === "127.0.0.1" ||
      parsed.hostname === "localhost" ||
      parsed.hostname === "::1"
    );
  } catch {
    return false;
  }
}

const TRUSTED_WHISPER_DIRS = ["/opt/homebrew/bin/", "/usr/local/bin/", "/usr/bin/"];
const ALLOWED_WHISPER_NAMES = new Set(["whisper-cli", "whisper-cpp", "whisper"]);
const SAFE_MODEL_NAME_RE = /^[a-zA-Z0-9._:/-]{1,120}$/;

function isSafeWhisperBin(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes("..") || trimmed.includes("\0")) return false;
  if (ALLOWED_WHISPER_NAMES.has(trimmed)) return true;
  const resolved = path.posix.normalize(trimmed);
  const base = path.posix.basename(resolved);
  return (
    ALLOWED_WHISPER_NAMES.has(base) &&
    TRUSTED_WHISPER_DIRS.some((dir) => resolved === `${dir}${base}`)
  );
}

function isSafeWhisperModel(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes("..") || trimmed.includes("\0")) return false;
  if (!path.isAbsolute(trimmed)) return false;
  return /\.(bin|gguf)$/i.test(trimmed);
}

export function updateLocalSettings(partial: Partial<LocalSettings>): LocalSettings {
  const sqlite = getSqlite();
  const now = new Date().toISOString();
  const upsert = sqlite.prepare(
    "INSERT OR REPLACE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)"
  );

  const tx = sqlite.transaction(() => {
    if (partial.ollamaBaseUrl !== undefined) {
      if (!isLocalhostUrl(partial.ollamaBaseUrl)) {
        throw new Error(
          "Mirror enforces 100% offline operation: LLM endpoint must be localhost or 127.0.0.1."
        );
      }
      upsert.run("ollamaBaseUrl", partial.ollamaBaseUrl.replace(/\/+$/, ""), now);
    }
    if (partial.ollamaModel !== undefined) {
      const model = partial.ollamaModel.trim();
      if (!SAFE_MODEL_NAME_RE.test(model)) {
        throw new Error("Invalid Ollama model name.");
      }
      upsert.run("ollamaModel", model, now);
    }
    if (partial.whisperBinPath !== undefined) {
      if (!isSafeWhisperBin(partial.whisperBinPath)) {
        throw new Error(
          "whisper.cpp binary path must point to a trusted whisper-cli / whisper-cpp executable."
        );
      }
      upsert.run("whisperBinPath", partial.whisperBinPath.trim(), now);
    }
    if (partial.whisperModelPath !== undefined) {
      if (!isSafeWhisperModel(partial.whisperModelPath)) {
        throw new Error(
          "whisper.cpp model path must point to a local .bin or .gguf file without path traversal."
        );
      }
      upsert.run("whisperModelPath", partial.whisperModelPath.trim(), now);
    }
    if (partial.sfxEnabled !== undefined) {
      upsert.run("sfxEnabled", partial.sfxEnabled ? "true" : "false", now);
    }
    if (partial.encryptionHint !== undefined) {
      upsert.run("encryptionHint", partial.encryptionHint.trim(), now);
    }
  });
  tx();

  return getLocalSettings();
}
