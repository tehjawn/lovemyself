import fs from "fs";
import path from "path";
import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSqlite, getMirrorPaths } from "@/db";
import { listCheckIns, listMarkers } from "@/lib/repo";
import { analyzeCheckInLinguistics } from "@/lib/llm/ollama";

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
  // Re-run local Ollama / heuristic analysis on an existing check-in
  try {
    const { id } = await context.params;
    const checkIn = listCheckIns({ limit: 300 }).find((c) => c.id === id);
    if (!checkIn) {
      return NextResponse.json({ error: "Check-in not found" }, { status: 404 });
    }

    const analysis = await analyzeCheckInLinguistics({
      anxietyScore: checkIn.anxietyScore,
      moodScore: checkIn.moodScore,
      triggerText: checkIn.triggerText,
      underlyingFear: checkIn.underlyingFear,
      restraintWin: checkIn.restraintWin,
      journalText: checkIn.journalText,
      transcript: checkIn.transcript,
      contextTags: checkIn.contextTags,
      prosody: checkIn.prosody,
      markers: listMarkers(),
    });

    const sqlite = getSqlite();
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

    return NextResponse.json({ analysis });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to re-analyze check-in" },
      { status: 500 }
    );
  }
}
