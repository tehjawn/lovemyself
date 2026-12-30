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
import {
  cleanScenarioText,
  extractValidGeneratedTurns,
  formatTurnCountLabel,
  normalizeGeneratedTurnsToNodes,
} from "@/modules/practice/scenarioUtils";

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
        durationLabel: formatTurnCountLabel(nodes, "Custom"),
        hook: String(r.hook),
        proactive: Boolean(nodes[0]?.initiating),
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

Strict requirements:
- You MUST return EXACTLY 3 sequential turns inside "turns" (Turn 1: the opening moment, Turn 2: their follow-up or hesitation as the conversation continues, Turn 3: the turning point toward clarity, repair, or a steady close).
- Use natural, everyday human speech (never corporate jargon, never stiff therapy-speak, never em dashes - use regular hyphens or commas instead).
- For EVERY turn:
  - "context": 1 short scene-setting sentence describing what just happened.
  - "speakerLine": 1 realistic sentence spoken OUT LOUD by the OTHER person, wrapped in double quotes (never narrate what "You" do in speakerLine). EXCEPTION: if the user's situation is proactive (bringing up a desire, asking for closeness or help, setting an expectation ahead of time, expressing appreciation, or initiating a talk before the other person speaks), you may set "initiating": true and "speakerLine": "" on Turn 1 ONLY so the user opens the conversation first; Turns 2 and 3 MUST still have a quoted "speakerLine" from the other person.
  - "choices": EXACTLY 3 spoken first-person replies YOU could say back, wrapped in double quotes (never third-person instructions like "Ask them..." or "Let the quiet sit."). Include one "grounded" (100), one "mixed" (50), and one "reactive" (0), varying their slot order across the 3 turns.
  - Each choice includes a 1-sentence "partnerReaction" and a concise 1-sentence "insight".

Return ONLY valid JSON matching this exact 3-turn structure:
{
  "title": "3-5 word title",
  "hook": "1 short sentence describing the moment",
  "turns": [
    {
      "context": "Turn 1 scene-setting sentence.",
      "speakerLine": "\\"What the other person says first.\\"",
      "choices": [
        { "label": "\\"First spoken reply.\\"", "quality": "reactive", "points": 0, "partnerReaction": "string", "insight": "string" },
        { "label": "\\"Second spoken reply.\\"", "quality": "grounded", "points": 100, "partnerReaction": "string", "insight": "string" },
        { "label": "\\"Third spoken reply.\\"", "quality": "mixed", "points": 50, "partnerReaction": "string", "insight": "string" }
      ]
    },
    {
      "context": "Turn 2 continuation as the conversation deepens.",
      "speakerLine": "\\"What the other person says next.\\"",
      "choices": [
        { "label": "\\"First spoken reply.\\"", "quality": "mixed", "points": 50, "partnerReaction": "string", "insight": "string" },
        { "label": "\\"Second spoken reply.\\"", "quality": "reactive", "points": 0, "partnerReaction": "string", "insight": "string" },
        { "label": "\\"Third spoken reply.\\"", "quality": "grounded", "points": 100, "partnerReaction": "string", "insight": "string" }
      ]
    },
    {
      "context": "Turn 3 closing beat toward repair or steady clarity.",
      "speakerLine": "\\"What the other person says near the end.\\"",
      "choices": [
        { "label": "\\"First spoken reply.\\"", "quality": "grounded", "points": 100, "partnerReaction": "string", "insight": "string" },
        { "label": "\\"Second spoken reply.\\"", "quality": "mixed", "points": 50, "partnerReaction": "string", "insight": "string" },
        { "label": "\\"Third spoken reply.\\"", "quality": "reactive", "points": 0, "partnerReaction": "string", "insight": "string" }
      ]
    }
  ]
}`;

      const callOllamaJson = async (userPrompt: string, timeoutMs = 75000) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
          const res = await fetch(`${settings.ollamaBaseUrl}/api/generate`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: controller.signal,
            body: JSON.stringify({
              model: settings.ollamaModel,
              prompt: userPrompt,
              format: "json",
              stream: false,
              keep_alive: "15m",
              options: { temperature: 0.65, num_ctx: 4096 },
            }),
          });
          if (!res.ok) return null;
          const payload = (await res.json()) as { response?: string };
          return JSON.parse(payload.response || "{}");
        } catch {
          return null;
        } finally {
          clearTimeout(timer);
        }
      };

      const parsed = await callOllamaJson(prompt, 75000);
      if (!parsed) {
        return NextResponse.json({ error: "Ollama generation failed" }, { status: 502 });
      }

      let validTurns = extractValidGeneratedTurns(parsed.turns, 3);
      if (validTurns.length === 0) {
        return NextResponse.json({ error: "Model returned an empty scenario" }, { status: 502 });
      }

      // Guarantee a real multi-step (3-turn) rehearsal if the local model stopped early at 1 or 2 turns
      if (validTurns.length < 3) {
        const missingCount = 3 - validTurns.length;
        const priorSummary = validTurns
          .map(
            (t, idx) =>
              `Turn ${idx + 1}: Context: ${cleanScenarioText(t.context)} | Other person said: ${cleanScenarioText(t.speakerLine)}`
          )
          .join("\n");

        const continuationPrompt = `Continue this realistic conversation targeting the skill "${dimensionLabel}" with EXACTLY ${missingCount} more sequential ${missingCount === 1 ? "turn" : "turns"} so the full scenario reaches 3 turns total.
${focusContext || ""}

Conversation so far:
${priorSummary}

Rules:
- Each turn's "speakerLine" MUST be spoken out loud by the OTHER person in double quotes.
- Each turn's "choices" MUST have EXACTLY 3 spoken first-person replies in double quotes: one "grounded" (100), one "mixed" (50), one "reactive" (0), in varied order.
- Never use em dashes (use hyphens or commas instead).

Return ONLY valid JSON:
{
  "turns": [
    ${Array.from({ length: missingCount })
      .map(
        (_, i) => `{
      "context": "Turn ${validTurns.length + i + 1} continuation context.",
      "speakerLine": "\\"What the other person says next.\\"",
      "choices": [
        { "label": "\\"Spoken reply 1.\\"", "quality": "grounded", "points": 100, "partnerReaction": "string", "insight": "string" },
        { "label": "\\"Spoken reply 2.\\"", "quality": "mixed", "points": 50, "partnerReaction": "string", "insight": "string" },
        { "label": "\\"Spoken reply 3.\\"", "quality": "reactive", "points": 0, "partnerReaction": "string", "insight": "string" }
      ]
    }`
      )
      .join(",\n    ")}
  ]
}`;

        const extraParsed = await callOllamaJson(continuationPrompt, 45000);
        if (extraParsed) {
          const extraTurns = extractValidGeneratedTurns(extraParsed.turns, missingCount);
          validTurns = [...validTurns, ...extraTurns].slice(0, 3);
        }
      }

      const nodes = normalizeGeneratedTurnsToNodes(validTurns);

      const id = `custom-${crypto.randomUUID().slice(0, 8)}`;
      const createdAt = new Date().toISOString();
      const title = cleanScenarioText(parsed.title || `${dimensionLabel} Moment`);
      const hook = cleanScenarioText(parsed.hook || situation || "Custom offline practice.");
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
        durationLabel: formatTurnCountLabel(nodes, "Custom"),
        hook,
        proactive: Boolean(nodes[0]?.initiating),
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
