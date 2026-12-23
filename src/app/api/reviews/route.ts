import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSqlite } from "@/db";
import {
  listBiometrics,
  listCheckIns,
  listMarkers,
  listPatternReviews,
} from "@/lib/repo";
import { generatePatternReview } from "@/lib/llm/ollama";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json({ reviews: listPatternReviews() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load reviews" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      periodType?: "weekly" | "monthly" | "custom";
      days?: number;
    };

    const periodType = body.periodType || "weekly";
    const days = body.days || (periodType === "monthly" ? 30 : 14);

    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - days);

    const startDate = start.toISOString().slice(0, 10);
    const endDate = end.toISOString().slice(0, 10);

    const checkIns = listCheckIns({ startDate, endDate });
    const biometrics = listBiometrics(days + 5);
    const markers = listMarkers();

    const synthesized = await generatePatternReview({
      periodType,
      startDate,
      endDate,
      checkIns,
      biometrics,
      markers,
    });

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const sqlite = getSqlite();

    sqlite
      .prepare(
        `
      INSERT INTO pattern_reviews (
        id, period_type, start_date, end_date, created_at, engine, check_in_count,
        headline, blind_spots_json, progress_markers_json, skill_reps_json,
        biometric_insight, markdown_report, is_demo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
    `
      )
      .run(
        id,
        periodType,
        startDate,
        endDate,
        now,
        synthesized.engine,
        checkIns.length,
        synthesized.headline,
        JSON.stringify(synthesized.blindSpots),
        JSON.stringify(synthesized.progressMarkers),
        JSON.stringify(synthesized.skillReps),
        synthesized.biometricInsight,
        synthesized.markdownReport
      );

    return NextResponse.json(
      {
        review: listPatternReviews()[0],
        reviews: listPatternReviews(),
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate pattern review" },
      { status: 500 }
    );
  }
}
