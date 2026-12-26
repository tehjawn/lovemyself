import { NextResponse } from "next/server";
import { checkOllamaHealth } from "@/lib/llm/ollama";
import { checkWhisperHealth } from "@/lib/stt/whisper";
import { getStorageStats } from "@/lib/repo";

export const dynamic = "force-dynamic";

const HEALTH_CACHE_TTL_MS = 8_000;

interface HealthPayload {
  offlineOnly: true;
  sqliteReady: true;
  ollama: Awaited<ReturnType<typeof checkOllamaHealth>>;
  whisper: Awaited<ReturnType<typeof checkWhisperHealth>>;
  storage: ReturnType<typeof getStorageStats>;
  platform: NodeJS.Platform;
  arch: string;
}

let cachedHealth: { data: HealthPayload; expiresAt: number } | null = null;
let inFlightHealth: Promise<HealthPayload> | null = null;

async function computeHealthPayload(): Promise<HealthPayload> {
  const [ollama, whisper, storage] = await Promise.all([
    checkOllamaHealth(),
    checkWhisperHealth(),
    Promise.resolve(getStorageStats()),
  ]);

  return {
    offlineOnly: true,
    sqliteReady: true,
    ollama,
    whisper,
    storage,
    platform: process.platform,
    arch: process.arch,
  };
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const forceFresh = url.searchParams.get("fresh") === "1";
    const now = Date.now();

    if (!forceFresh && cachedHealth && cachedHealth.expiresAt > now) {
      return NextResponse.json(cachedHealth.data);
    }

    if (!inFlightHealth || forceFresh) {
      inFlightHealth = computeHealthPayload()
        .then((data) => {
          cachedHealth = { data, expiresAt: Date.now() + HEALTH_CACHE_TTL_MS };
          return data;
        })
        .finally(() => {
          inFlightHealth = null;
        });
    }

    const payload = await inFlightHealth;
    return NextResponse.json(payload);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Health check failed" },
      { status: 500 }
    );
  }
}
