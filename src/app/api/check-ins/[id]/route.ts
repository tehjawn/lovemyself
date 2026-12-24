import fs from "fs";
import path from "path";
import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSqlite, getMirrorPaths } from "@/db";
import { listCheckIns, listMarkers } from "@/lib/repo";
import { analyzeCheckInLinguistics } from "@/lib/llm/ollama";
import { transcribeMediaLocally } from "@/lib/stt/whisper";

export const dynamic = "force-dynamic";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const sqlite = getSqlite();
    const row = sqlite
      .prepare("SELECT media_path FROM check_ins WHERE id = ?")
      .get(id) as { media_path: string | null } | undefined;

    if (!row) {
      return NextResponse.json({ error: "Check-in not found" }, { status: 404 });
    }

    if (row.media_path) {
      const full = path.join(getMirrorPaths().mediaDir, path.basename(row.media_path));
      if (fs.existsSync(full)) {
        fs.unlinkSync(full);
      }
    }

    sqlite.prepare("DELETE FROM check_ins WHERE id = ?").run(id);
    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete check-in" },
      { status: 500 }
    );
  }
}

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  // Deferred / on-demand local whisper.cpp transcription + Ollama reflection
  try {
    const { id } = await context.params;
    const checkIn = listCheckIns({ limit: 300 }).find((c) => c.id === id);
    if (!checkIn) {
      return NextResponse.json({ error: "Check-in not found" }, { status: 404 });
    }

    const sqlite = getSqlite();
    let transcript = checkIn.transcript || "";
    let transcriptionNote: string | undefined;

    if (checkIn.mediaPath && !transcript) {
      const absMediaPath = path.join(
        getMirrorPaths().mediaDir,
        path.basename(checkIn.mediaPath)
      );
      if (fs.existsSync(absMediaPath)) {
        const sttResult = await transcribeMediaLocally(absMediaPath);
        if (sttResult.success && sttResult.transcript) {
          transcript = sttResult.transcript;
          sqlite
            .prepare(
              "UPDATE check_ins SET transcript = ?, transcript_source = 'whisper.cpp', updated_at = ? WHERE id = ?"
            )
            .run(transcript, new Date().toISOString(), id);
        } else {
          transcriptionNote = sttResult.message;
        }
      }
    }

    const analysis = await analyzeCheckInLinguistics({
      anxietyScore: checkIn.anxietyScore,
      moodScore: checkIn.moodScore,
      triggerText: checkIn.triggerText,
      underlyingFear: checkIn.underlyingFear,
      restraintWin: checkIn.restraintWin,
      journalText: checkIn.journalText,
      transcript: transcript || null,
      contextTags: checkIn.contextTags,
      prosody: checkIn.prosody,
      markers: listMarkers(),
    });

    const now = new Date().toISOString();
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
        analysis.engine,
        analysis.defensiveness,
        analysis.hedging,
        analysis.overExplaining,
        analysis.blameShifting,
        analysis.restraint,
        analysis.emotionalMaturitySignal,
        JSON.stringify(analysis.evidence),
        analysis.summary,
        JSON.stringify(analysis.suggestedMarkers),
        analysis.rawResponse || null
      );

    if (analysis.suggestedMarkers.length > 0 && checkIn.linkedMarkerIds.length === 0) {
      sqlite
        .prepare("UPDATE check_ins SET linked_marker_ids_json = ? WHERE id = ?")
        .run(JSON.stringify(analysis.suggestedMarkers.map((m) => m.markerId)), id);
    }

    const updated = listCheckIns({ limit: 300 }).find((c) => c.id === id) ?? checkIn;

    return NextResponse.json({
      checkIn: updated,
      analysis: updated.analysis,
      transcriptionNote,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to reflect on check-in" },
      { status: 500 }
    );
  }
}
