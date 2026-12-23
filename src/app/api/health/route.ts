import { NextResponse } from "next/server";
import { checkOllamaHealth } from "@/lib/llm/ollama";
import { checkWhisperHealth } from "@/lib/stt/whisper";
import { getStorageStats } from "@/lib/repo";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [ollama, whisper, storage] = await Promise.all([
      checkOllamaHealth(),
      checkWhisperHealth(),
      Promise.resolve(getStorageStats()),
    ]);

    return NextResponse.json({
      offlineOnly: true,
      sqliteReady: true,
      ollama,
      whisper,
      storage,
      platform: process.platform,
      arch: process.arch,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Health check failed" },
      { status: 500 }
    );
  }
}
