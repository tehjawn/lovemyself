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
  ScenarioNode,
} from "@/modules/practice/types";

export const dynamic = "force-dynamic";

const VALID_FEELINGS = new Set<PracticeFeeling>([
  "steadier",
  "clearer",
  "challenging",
  "tender",
]);

const ensuredPracticeConnections = new WeakSet<object>();

function ensureTables() {
  const sqlite = getSqlite();
  if (ensuredPracticeConnections.has(sqlite)) return sqlite;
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
    CREATE TABLE IF NOT EXISTS custom_scenarios (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      dimension TEXT NOT NULL,
      dimension_label TEXT NOT NULL,
      hook TEXT NOT NULL,
      prompt_context TEXT NOT NULL DEFAULT '',
      nodes_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);
  try {
    sqlite.exec("ALTER TABLE practice_sessions ADD COLUMN feeling TEXT");
  } catch {
    // column already exists
  }
  ensuredPracticeConnections.add(sqlite);
  return sqlite;
}

function listSessions(): PracticeSessionRecord[] {
  const sqlite = ensureTables();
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

function listCustomScenarios(): ScenarioChain[] {
  const sqlite = ensureTables();
  const rows = sqlite
    .prepare("SELECT * FROM custom_scenarios ORDER BY created_at DESC LIMIT 40")
    .all() as Record<string, unknown>[];

  const out: ScenarioChain[] = [];
  for (const r of rows) {
    try {
      const nodes = JSON.parse(String(r.nodes_json || "[]")) as ScenarioNode[];
      if (!Array.isArray(nodes) || nodes.length === 0) continue;
      out.push({
        id: String(r.id),
        title: String(r.title),
        dimension: String(r.dimension) as DimensionId,
        dimensionLabel: String(r.dimension_label),
        durationLabel: `${nodes.length} turns · Custom`,
        hook: String(r.hook),
        isCustom: true,
        promptContext: String(r.prompt_context || ""),
        createdAt: String(r.created_at),
        nodes,
      });
    } catch {
      // skip malformed row
    }
  }
  return out;
}

export async function GET() {
  try {
    return NextResponse.json({
      sessions: listSessions(),
      customScenarios: listCustomScenarios(),
    });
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

    // Tailored local Ollama custom scenario generator (from a user situation or Soft Spot)
    if (body.action === "generate") {
      const dimension = (body.dimension || "non_reactive") as DimensionId;
      const dimensionLabel = String(body.dimensionLabel || "Non-Reactive");
      const situation = String(body.situation || "").trim().slice(0, 420);
      const softSpotTitle = String(body.softSpotTitle || "").trim().slice(0, 180);
      const softSpotAnchor = String(body.softSpotAnchor || "").trim().slice(0, 260);

      const health = await checkOllamaHealth();
      if (!health.reachable || !health.modelInstalled) {
        return NextResponse.json(
          { error: "Local Ollama is not running. Start Ollama to create custom scenarios." },
          { status: 503 }
        );
      }

      const settings = getLocalSettings();
      const focusContext = [
        situation ? `Specific real-life situation the user wants to rehearse: "${situation}"` : "",
        softSpotTitle ? `Pattern to handle calmly: "${softSpotTitle}"` : "",
        softSpotAnchor ? `User's calming anchor to weave into steady choices when helpful: "${softSpotAnchor}"` : "",
      ]
        .filter(Boolean)
        .join("\n");

      const prompt = `Create ONE realistic, natural, warm 3-turn interactive conversation scenario targeting the skill "${dimensionLabel}".
${focusContext || "Make it a relatable everyday interpersonal moment."}

Writing guidelines:
- Use natural, everyday human speech (never corporate jargon, never stiff therapy-speak, never em dashes - use regular hyphens or commas instead).
- Each turn flows logically from the previous turn so the 3 turns feel like one continuous conversation.
- Vary the order of the 3 choices on each turn so the grounded choice is not always in the same slot.
- Each turn has:
  - context: 1 short sentence setting the moment
  - speakerLine: 1 realistic sentence from the other person (in quotes)
  - choices: exactly 3 options (one "grounded" worth 100 points, one "mixed" worth 50 points, one "reactive" worth 0 points), each with a 1-sentence partnerReaction and a concise 1-sentence insight.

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
      const timer = setTimeout(() => controller.abort(), 75000);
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
          options: { temperature: 0.65 },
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
        return NextResponse.json({ error: "Model returned an empty scenario" }, { status: 502 });
      }

      const cleanText = (v: unknown) =>
        String(v || "")
          .replace(/—/g, " - ")
          .trim();

      const nodes: ScenarioNode[] = turns.map(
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
            context: cleanText(t.context),
            speakerLine: cleanText(t.speakerLine),
            choices: (t.choices || []).slice(0, 3).map((c, ci) => ({
              id: `c${ci}`,
              label: cleanText(c.label),
              quality:
                c.quality === "grounded" || c.quality === "mixed"
                  ? c.quality
                  : "reactive",
              points: c.points === 100 ? 100 : c.points === 50 ? 50 : 0,
              partnerReaction: cleanText(c.partnerReaction),
              insight: cleanText(c.insight),
              nextNodeId: nextId,
            })),
          };
        }
      );

      const id = `custom-${crypto.randomUUID().slice(0, 8)}`;
      const createdAt = new Date().toISOString();
      const title = cleanText(parsed.title || `${dimensionLabel} Moment`);
      const hook = cleanText(parsed.hook || situation || "Custom offline practice.");
      const promptContext = situation || softSpotTitle;

      const sqlite = ensureTables();
      sqlite
        .prepare(
          `
        INSERT INTO custom_scenarios (
          id, title, dimension, dimension_label, hook, prompt_context, nodes_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `
        )
        .run(
          id,
          title,
          dimension,
          dimensionLabel,
          hook,
          promptContext,
          JSON.stringify(nodes),
          createdAt
        );

      const scenario: ScenarioChain = {
        id,
        title,
        dimension,
        dimensionLabel,
        durationLabel: `${nodes.length} turns · Custom`,
        hook,
        isCustom: true,
        promptContext,
        createdAt,
        nodes,
      };

      return NextResponse.json({
        scenario,
        customScenarios: listCustomScenarios(),
      });
    }

    // Standard save of completed practice session
    const sqlite = ensureTables();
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
        String(body.scenarioTitle || "Practice"),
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
    const sqlite = ensureTables();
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

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const customScenarioId = searchParams.get("customScenarioId");
    if (!customScenarioId) {
      return NextResponse.json({ error: "Missing customScenarioId" }, { status: 400 });
    }
    const sqlite = ensureTables();
    sqlite.prepare("DELETE FROM custom_scenarios WHERE id = ?").run(customScenarioId);
    return NextResponse.json({
      deleted: true,
      customScenarios: listCustomScenarios(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete scenario" },
      { status: 500 }
    );
  }
}
