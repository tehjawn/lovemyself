import { NextResponse } from "next/server";
import { getLocalSettings, updateLocalSettings } from "@/lib/settings";
import { checkOllamaHealth } from "@/lib/llm/ollama";
import { checkWhisperHealth } from "@/lib/stt/whisper";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const settings = getLocalSettings();
    const [ollama, whisper] = await Promise.all([
      checkOllamaHealth(),
      checkWhisperHealth(),
    ]);
    return NextResponse.json({ settings, ollama, whisper });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load settings" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const settings = updateLocalSettings(body);
    const [ollama, whisper] = await Promise.all([
      checkOllamaHealth(),
      checkWhisperHealth(),
    ]);
    return NextResponse.json({ settings, ollama, whisper });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save settings" },
      { status: 400 }
    );
  }
}
