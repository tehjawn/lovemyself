import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSqlite } from "@/db";
import { getLocalSettings } from "@/lib/settings";
import { checkOllamaHealth } from "@/lib/llm/ollama";
import type { DimensionId } from "@/modules/assessment/types";
import type {
  PracticeFeeling,
  PracticeSessionRecord,
  ScenarioChain,
} from "@/modules/practice/types";

export const dynamic = "force-dynamic";

const VALID_FEELINGS = new Set<PracticeFeeling>([
  "steadier",
  "clearer",
  "challenging",
  "tender",
]);

function ensureTable() {
  const sqlite = getSqlite();
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS practice_sessions (
      id TEXT PRIMARY KEY,
      scenario_id TEXT NOT NULL,
      scenario_title TEXT NOT NULL,
      dimension TEXT NOT NULL,
      score INTEGER NOT NULL,
      grounded_choices INTEGER NOT NULL,
      total_steps INTEGER NOT NULL,
      feeling TEXT,
      created_at TEXT NOT NULL
    );
  `);
  try {
    sqlite.exec("ALTER TABLE practice_sessions ADD COLUMN feeling TEXT");
  } catch {
    // column already exists
  }
  return sqlite;
}

function listSessions(): PracticeSessionRecord[] {
  const sqlite = ensureTable();
  const rows = sqlite
    .prepare("SELECT * FROM practice_sessions ORDER BY created_at DESC LIMIT 60")
    .all() as Record<string, unknown>[];

  return rows.map((r) => ({
    id: String(r.id),
    scenarioId: String(r.scenario_id),
    scenarioTitle: String(r.scenario_title),
    dimension: String(r.dimension) as DimensionId,
    score: Number(r.score),
    groundedChoices: Number(r.grounded_choices),
    totalSteps: Number(r.total_steps),
    feeling:
      typeof r.feeling === "string" && VALID_FEELINGS.has(r.feeling as PracticeFeeling)
        ? (r.feeling as PracticeFeeling)
        : null,
    createdAt: String(r.created_at),
  }));
}

export async function GET() {
  try {
    return NextResponse.json({ sessions: listSessions() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load practice history" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();

    // Optional on-demand local Ollama scenario chain generator
    if (body.action === "generate") {
      const dimension = (body.dimension || "non_reactive") as DimensionId;
      const dimensionLabel = String(body.dimensionLabel || "Non-Reactive");
      const health = await checkOllamaHealth();
      if (!health.reachable || !health.modelInstalled) {
        return NextResponse.json(
          { error: "Local Ollama model not running. Start Ollama to generate custom scenarios." },
          { status: 503 }
        );
      }

      const settings = getLocalSettings();
      const prompt = `Create ONE concise, realistic 3-turn interactive emotional maturity practice scenario targeting "${dimensionLabel}".
Each turn has:
- context: 1 short sentence setting the moment
- speakerLine: 1 realistic sentence from a partner, friend, or colleague
- choices: exactly 3 options (one "grounded" worth 100 points, one "mixed" worth 50 points, one "reactive" worth 0 points), each with a 1-sentence partnerReaction and a 1-sentence insight.
Return ONLY valid JSON:
{
  "title": "3-5 word title",
  "hook": "1 short sentence",
  "turns": [
    {
      "context": "string",
      "speakerLine": "string",
      "choices": [
        { "label": "string", "quality": "grounded|mixed|reactive", "points": 100|50|0, "partnerReaction": "string", "insight": "string" }
      ]
    }
  ]
}`;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 60000);
      const res = await fetch(`${settings.ollamaBaseUrl}/api/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          model: settings.ollamaModel,
          prompt,
          format: "json",
          stream: false,
          keep_alive: "15m",
          options: { temperature: 0.7 },
        }),
      });
      clearTimeout(timer);

      if (!res.ok) {
        return NextResponse.json({ error: "Ollama generation failed" }, { status: 502 });
      }

      const data = (await res.json()) as { response?: string };
      const parsed = JSON.parse(data.response || "{}");
      const turns = Array.isArray(parsed.turns) ? parsed.turns.slice(0, 3) : [];
      if (turns.length === 0) {
        return NextResponse.json({ error: "Model returned empty scenario" }, { status: 502 });
      }

      const scenario: ScenarioChain = {
        id: `custom-${Date.now()}`,
        title: String(parsed.title || `${dimensionLabel} Rep`),
        dimension,
        dimensionLabel,
        durationLabel: `${turns.length} turns · AI rep`,
        hook: String(parsed.hook || "Custom offline practice chain."),
        nodes: turns.map(
          (
            t: {
              context?: string;
              speakerLine?: string;
              choices?: {
                label?: string;
                quality?: "grounded" | "mixed" | "reactive";
                points?: 0 | 50 | 100;
                partnerReaction?: string;
                insight?: string;
              }[];
            },
            idx: number
          ) => {
            const nextId = idx + 1 < turns.length ? `n${idx + 2}` : null;
            return {
              id: `n${idx + 1}`,
              stepNumber: idx + 1,
              context: String(t.context || ""),
              speakerLine: String(t.speakerLine || ""),
              choices: (t.choices || []).slice(0, 3).map((c, ci) => ({
                id: `c${ci}`,
                label: String(c.label || ""),
                quality:
                  c.quality === "grounded" || c.quality === "mixed"
                    ? c.quality
                    : "reactive",
                points: c.points === 100 ? 100 : c.points === 50 ? 50 : 0,
                partnerReaction: String(c.partnerReaction || ""),
                insight: String(c.insight || ""),
                nextNodeId: nextId,
              })),
            };
          }
        ),
      };

      return NextResponse.json({ scenario });
    }

    // Standard save of completed practice rep
    const sqlite = ensureTable();
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();

    sqlite
      .prepare(
        `
      INSERT INTO practice_sessions (
        id, scenario_id, scenario_title, dimension, score, grounded_choices, total_steps, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `
      )
      .run(
        id,
        String(body.scenarioId || "unknown"),
        String(body.scenarioTitle || "Practice Rep"),
        String(body.dimension || "non_reactive"),
        Math.max(0, Math.min(100, Math.round(Number(body.score ?? 0)))),
        Math.max(0, Math.round(Number(body.groundedChoices ?? 0))),
        Math.max(1, Math.round(Number(body.totalSteps ?? 3))),
        createdAt
      );

    return NextResponse.json({ id, sessions: listSessions() }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Practice action failed" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as {
      id?: string;
      feeling?: PracticeFeeling;
    };
    const id = String(body.id || "").trim();
    const feeling = body.feeling;
    if (!id || !feeling || !VALID_FEELINGS.has(feeling)) {
      return NextResponse.json({ error: "Invalid session or feeling" }, { status: 400 });
    }
    const sqlite = ensureTable();
    sqlite
      .prepare("UPDATE practice_sessions SET feeling = ? WHERE id = ?")
      .run(feeling, id);
    return NextResponse.json({ id, feeling, sessions: listSessions() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save feeling" },
      { status: 500 }
    );
  }
}
