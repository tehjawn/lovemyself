import fs from "fs";
import path from "path";
import crypto from "crypto";
import { NextResponse } from "next/server";
import { ensureDataDirectories } from "@/db";
import { checkWhisperHealth, transcribeMediaLocally } from "@/lib/stt/whisper";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_AUDIO_BYTES = 25 * 1024 * 1024; // 25MB

function pickExtension(mimeType: string, filename: string): string {
  const lower = (mimeType || "").toLowerCase();
  if (lower.includes("wav")) return ".wav";
  if (lower.includes("mp4") || lower.includes("m4a")) return ".m4a";
  if (lower.includes("ogg")) return ".ogg";
  if (lower.includes("webm")) return ".webm";
  const ext = path.extname(filename || "").toLowerCase();
  if ([".webm", ".wav", ".m4a", ".mp4", ".ogg", ".mp3"].includes(ext)) return ext;
  return ".webm";
}

export async function GET() {
  const health = await checkWhisperHealth();
  return NextResponse.json({ ready: health.ready, health });
}

export async function POST(req: Request) {
  let tempPath: string | null = null;
  try {
    const formData = await req.formData();
    const audio = formData.get("audio");

    if (!audio || typeof audio === "string") {
      return NextResponse.json(
        { error: "No audio clip was provided." },
        { status: 400 }
      );
    }

    const file = audio as File;
    if (file.size === 0) {
      return NextResponse.json(
        { error: "Recorded audio clip was empty." },
        { status: 400 }
      );
    }
    if (file.size > MAX_AUDIO_BYTES) {
      return NextResponse.json(
        { error: "Audio clip exceeds 25MB limit." },
        { status: 413 }
      );
    }

    const ext = pickExtension(file.type, file.name);
    const { tmpDir } = ensureDataDirectories();
    tempPath = path.join(
      tmpDir,
      `lovemyself-stt-${crypto.randomBytes(8).toString("hex")}${ext}`
    );

    const arrayBuffer = await file.arrayBuffer();
    await fs.promises.writeFile(tempPath, Buffer.from(arrayBuffer), { mode: 0o600 });

    const result = await transcribeMediaLocally(tempPath);

    if (!result.success) {
      return NextResponse.json(
        {
          transcript: "",
          engine: result.engine,
          error: result.message || "Local transcription failed.",
        },
        { status: 503 }
      );
    }

    return NextResponse.json({
      transcript: result.transcript,
      engine: result.engine,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to transcribe audio.",
      },
      { status: 500 }
    );
  } finally {
    if (tempPath && fs.existsSync(tempPath)) {
      try {
        fs.unlinkSync(tempPath);
      } catch {
        // ignore temp cleanup errors
      }
    }
  }
}
