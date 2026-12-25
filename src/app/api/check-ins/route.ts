import fs from "fs";
import path from "path";
import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSqlite, ensureDataDirectories } from "@/db";
import { listCheckIns, listMarkers } from "@/lib/repo";
import { analyzeLocallyHeuristic } from "@/lib/llm/ollama";
import type { BodyTensionPoint, ProsodyMetrics } from "@/types/mirror";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const limit = searchParams.get("limit") ? Number(searchParams.get("limit")) : 60;
    const checkIns = listCheckIns({ limit });
    return NextResponse.json({ checkIns });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load check-ins" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get("content-type") || "";
    const sqlite = getSqlite();
    const paths = ensureDataDirectories();

    let payload: {
      entryDate?: string;
      anxietyScore: number;
      moodScore: number;
      tensionMap: BodyTensionPoint[];
      triggerText: string;
      underlyingFear: string;
      restraintWin: string;
      journalText: string;
      contextTags: string[];
      feelingWords?: string[];
      linkedMarkerIds: number[];
      transcript?: string;
      prosody?: ProsodyMetrics | null;
      mediaType?: "audio" | "video" | null;
      mediaDurationSec?: number | null;
    };

    let savedMediaFilename: string | null = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const rawJson = String(formData.get("payload") || "{}");
      payload = JSON.parse(rawJson);

      const mediaFile = formData.get("media");
      if (mediaFile && mediaFile instanceof File && mediaFile.size > 0) {
        const MAX_MEDIA_BYTES = 150 * 1024 * 1024; // 150 MB safety cap
        if (mediaFile.size > MAX_MEDIA_BYTES) {
          return NextResponse.json(
            { error: "Media capture exceeds 150 MB safety limit." },
            { status: 413 }
          );
        }
        const ext =
          mediaFile.type.includes("mp4")
            ? "mp4"
            : mediaFile.type.includes("wav")
              ? "wav"
              : "webm";
        savedMediaFilename = `mirror-${Date.now()}-${crypto.randomBytes(4).toString("hex")}.${ext}`;
        const savedMediaAbsPath = path.join(paths.mediaDir, savedMediaFilename);
        const buffer = Buffer.from(await mediaFile.arrayBuffer());
        fs.writeFileSync(savedMediaAbsPath, buffer, { mode: 0o600 });
      }
    } else {
      payload = await request.json();
    }

    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const entryDate = payload.entryDate || now.slice(0, 10);
    const transcript = payload.transcript?.trim() || "";
    const transcriptSource: "whisper.cpp" | "manual" | "none" = transcript
      ? "manual"
      : "none";

    // Instant SQLite save - heavy whisper.cpp & Ollama parsing runs deferred/on-demand via POST /api/check-ins/[id]
    sqlite
      .prepare(
        `
      INSERT INTO check_ins (
        id, entry_date, created_at, updated_at, anxiety_score, mood_score,
        tension_map_json, trigger_text, underlying_fear, restraint_win,
        journal_text, context_tags_json, feeling_words_json, linked_marker_ids_json,
        media_path, media_type, media_duration_sec, transcript, transcript_source,
        prosody_json, is_demo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
    `
      )
      .run(
        id,
        entryDate,
        now,
        now,
        Math.max(1, Math.min(10, Math.round(payload.anxietyScore ?? 5))),
        Math.max(1, Math.min(10, Math.round(payload.moodScore ?? 6))),
        JSON.stringify(payload.tensionMap || []),
        payload.triggerText || "",
        payload.underlyingFear || "",
        payload.restraintWin || "",
        payload.journalText || "",
        JSON.stringify(payload.contextTags || []),
        JSON.stringify(
          Array.isArray(payload.feelingWords)
            ? payload.feelingWords.slice(0, 6).map((w) => String(w).trim()).filter(Boolean)
            : []
        ),
        JSON.stringify(payload.linkedMarkerIds || []),
        savedMediaFilename,
        savedMediaFilename ? payload.mediaType || "audio" : null,
        payload.mediaDurationSec ?? payload.prosody?.durationSec ?? null,
        transcript || null,
        transcriptSource,
        payload.prosody ? JSON.stringify(payload.prosody) : null
      );

    // Instant (<1ms) local heuristic baseline so charts & saved view update immediately
    const markers = listMarkers();
    const quickAnalysis = analyzeLocallyHeuristic({
      anxietyScore: payload.anxietyScore ?? 5,
      moodScore: payload.moodScore ?? 6,
      triggerText: payload.triggerText || "",
      underlyingFear: payload.underlyingFear || "",
      restraintWin: payload.restraintWin || "",
      journalText: payload.journalText || "",
      transcript: transcript || null,
      contextTags: payload.contextTags || [],
      prosody: payload.prosody || null,
      markers,
    });

    sqlite
      .prepare(
        `
      INSERT INTO linguistic_analyses (
        id, check_in_id, created_at, engine, defensiveness, hedging,
        over_explaining, blame_shifting, restraint, emotional_maturity_signal,
        evidence_json, summary, suggested_markers_json, raw_response
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `
      )
      .run(
        crypto.randomUUID(),
        id,
        now,
        quickAnalysis.engine,
        quickAnalysis.defensiveness,
        quickAnalysis.hedging,
        quickAnalysis.overExplaining,
        quickAnalysis.blameShifting,
        quickAnalysis.restraint,
        quickAnalysis.emotionalMaturitySignal,
        JSON.stringify(quickAnalysis.evidence),
        quickAnalysis.summary,
        JSON.stringify(quickAnalysis.suggestedMarkers),
        null
      );

    if (
      (!payload.linkedMarkerIds || payload.linkedMarkerIds.length === 0) &&
      quickAnalysis.suggestedMarkers.length > 0
    ) {
      const autoIds = quickAnalysis.suggestedMarkers.map((m) => m.markerId);
      sqlite
        .prepare("UPDATE check_ins SET linked_marker_ids_json = ? WHERE id = ?")
        .run(JSON.stringify(autoIds), id);
    }

    const created = listCheckIns({ limit: 1 })[0];

    return NextResponse.json(
      {
        checkIn: created,
        deferredAvailable: true,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save check-in" },
      { status: 500 }
    );
  }
}
