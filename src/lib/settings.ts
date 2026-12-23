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
    return (
      parsed.hostname === "127.0.0.1" ||
      parsed.hostname === "localhost" ||
      parsed.hostname === "::1"
    );
  } catch {
    return false;
  }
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
      upsert.run("ollamaModel", partial.ollamaModel.trim(), now);
    }
    if (partial.whisperBinPath !== undefined) {
      upsert.run("whisperBinPath", partial.whisperBinPath.trim(), now);
    }
    if (partial.whisperModelPath !== undefined) {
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
