import { NextResponse } from "next/server";
import { synthesizeSpeechLocally, warmupKokoro } from "@/lib/tts/kokoro";

export const dynamic = "force-dynamic";

export async function GET() {
  // Non-blocking warm-up so Kokoro-82M is ready in RAM before first speech request
  warmupKokoro();
  return NextResponse.json({ warming: true });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      text?: string;
      voice?: string;
      speed?: number;
    };
    const text = (body.text || "").trim();
    if (!text) {
      return NextResponse.json({ error: "Text is required" }, { status: 400 });
    }

    const { wavBuffer, engine, cached } = await synthesizeSpeechLocally(
      text,
      body.voice,
      body.speed
    );

    return new NextResponse(new Uint8Array(wavBuffer), {
      status: 200,
      headers: {
        "Content-Type": "audio/wav",
        "X-Mirror-TTS-Engine": engine,
        "X-Mirror-TTS-Cached": cached ? "1" : "0",
        "Cache-Control": "private, max-age=86400",
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "TTS synthesis failed" },
      { status: 500 }
    );
  }
}
