import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSqlite } from "@/db";
import type {
  AssessmentAttempt,
  DimensionId,
  LikertValue,
} from "@/modules/assessment/types";

export const dynamic = "force-dynamic";

function mapRow(r: Record<string, unknown>): AssessmentAttempt {
  let dimensionScores = {} as Record<DimensionId, number>;
  let answers = {} as Record<number, LikertValue>;
  try {
    dimensionScores = JSON.parse(String(r.dimension_scores_json || "{}"));
  } catch {
    // ignore
  }
  try {
    answers = JSON.parse(String(r.answers_json || "{}"));
  } catch {
    // ignore
  }

  return {
    id: String(r.id),
    createdAt: String(r.created_at),
    overallScore: Number(r.overall_score),
    dimensionScores,
    answers,
    archetypeName: String(r.archetype_name || ""),
  };
}

function listAttempts(): AssessmentAttempt[] {
  const sqlite = getSqlite();
  // Ensure table exists for already-open DB connections during hot reload
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS maturity_assessments (
      id TEXT PRIMARY KEY,
      created_at TEXT NOT NULL,
      overall_score INTEGER NOT NULL,
      dimension_scores_json TEXT NOT NULL,
      answers_json TEXT NOT NULL,
      archetype_name TEXT NOT NULL
    );
  `);
  const rows = sqlite
    .prepare("SELECT * FROM maturity_assessments ORDER BY created_at DESC LIMIT 50")
    .all() as Record<string, unknown>[];
  return rows.map(mapRow);
}

export async function GET() {
  try {
    return NextResponse.json({ attempts: listAttempts() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load assessments" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      overallScore: number;
      dimensionScores: Record<DimensionId, number>;
      answers: Record<number, LikertValue>;
      archetypeName: string;
    };

    const sqlite = getSqlite();
    sqlite.exec(`
      CREATE TABLE IF NOT EXISTS maturity_assessments (
        id TEXT PRIMARY KEY,
        created_at TEXT NOT NULL,
        overall_score INTEGER NOT NULL,
        dimension_scores_json TEXT NOT NULL,
        answers_json TEXT NOT NULL,
        archetype_name TEXT NOT NULL
      );
    `);

    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    const overallScore = Math.max(0, Math.min(100, Math.round(body.overallScore ?? 0)));

    sqlite
      .prepare(
        `
      INSERT INTO maturity_assessments (
        id, created_at, overall_score, dimension_scores_json, answers_json, archetype_name
      ) VALUES (?, ?, ?, ?, ?, ?)
    `
      )
      .run(
        id,
        createdAt,
        overallScore,
        JSON.stringify(body.dimensionScores || {}),
        JSON.stringify(body.answers || {}),
        String(body.archetypeName || "Self-Aware Responder")
      );

    const attempts = listAttempts();
    return NextResponse.json(
      { attempt: attempts[0], attempts },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save assessment" },
      { status: 500 }
    );
  }
}
