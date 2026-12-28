import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSqlite } from "@/db";
import { getLocalSettings, isLocalhostUrl } from "@/lib/settings";
import { checkOllamaHealth } from "@/lib/llm/ollama";
import {
  analyzeTalkTurn,
  auditDraftBoundaryIntegrity,
  filterRelevantContextItems,
  getLayaStatus,
  warmupLaya,
  type TalkHistoryMessage,
  type TalkTurnSignals,
} from "@/lib/llm/laya";
import { listCheckIns } from "@/lib/repo";
import { ASSESSMENT_DIMENSIONS } from "@/modules/assessment/questions";

export const dynamic = "force-dynamic";

type TalkMode = "reflect" | "roleplay";

const VALID_TALK_ICONS = new Set([
  "daisy",
  "smiley",
  "sprout",
  "star",
  "heart",
  "sun",
  "cloud",
  "tulip",
]);

interface TalkMessage {
  id: string;
  sessionId: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
}

interface TalkSession {
  id: string;
  title: string;
  mode: TalkMode;
  includeContext: boolean;
  icon: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

function ensureTalkTables() {
  return getSqlite();
}

function listSessions(): TalkSession[] {
  const sqlite = ensureTalkTables();
  const rows = sqlite
    .prepare("SELECT * FROM talk_sessions ORDER BY updated_at DESC LIMIT 80")
    .all() as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    title: String(r.title),
    mode: r.mode === "roleplay" ? "roleplay" : "reflect",
    includeContext: Number(r.include_context) !== 0,
    icon: VALID_TALK_ICONS.has(String(r.icon || "")) ? String(r.icon) : "",
    archived: Number(r.archived) === 1,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }));
}

function listMessages(sessionId: string): TalkMessage[] {
  const sqlite = ensureTalkTables();
  const rows = sqlite
    .prepare(
      "SELECT * FROM talk_messages WHERE session_id = ? ORDER BY created_at ASC LIMIT 200"
    )
    .all(sessionId) as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    sessionId: String(r.session_id),
    role: r.role === "assistant" ? "assistant" : "user",
    content: String(r.content),
    createdAt: String(r.created_at),
  }));
}

interface ContextCandidate {
  id: string;
  kind: "pattern" | "epiphany";
  summary: string;
  formatted: string;
}

async function buildPersonalContextBlock(
  contextQuery: string,
  currentSessionId?: string | null,
  options?: { suppressOutreachFocusAreas?: boolean }
): Promise<{
  block: string;
  selectedCount: number;
  totalCandidates: number;
  filterLatencyMs: number;
}> {
  const sqlite = getSqlite();
  const parts: string[] = [];

  try {
    const profile = sqlite
      .prepare("SELECT my_name FROM couples_profile WHERE id = 1")
      .get() as { my_name?: string } | undefined;
    if (profile?.my_name?.trim()) {
      parts.push(
        `User's preferred first name: ${profile.my_name.trim()} (use sparingly and warmly, never robotically).`
      );
    }
  } catch {
    // ignore if table not created yet
  }

  // Gather candidate Patterns & Epiphanies for Laya selective relevance filtering
  const candidates: ContextCandidate[] = [];

  try {
    const spots = sqlite
      .prepare(
        "SELECT id, title, stage, gentle_anchor FROM soft_spots WHERE COALESCE(archived, 0) = 0 ORDER BY updated_at DESC LIMIT 8"
      )
      .all() as Record<string, unknown>[];
    for (const s of spots) {
      const title = String(s.title);
      const anchor = s.gentle_anchor ? String(s.gentle_anchor) : "";
      candidates.push({
        id: `spot:${String(s.id)}`,
        kind: "pattern",
        summary: `Pattern: ${title}${anchor ? `. What helps: ${anchor}` : ""}`,
        formatted: `- ${title} [${String(s.stage)}]${anchor ? ` | What helps: ${anchor}` : ""}`,
      });
    }
  } catch {
    // ignore if table not ready
  }

  try {
    const epiphanies = sqlite
      .prepare(
        "SELECT id, insight, source_author, entry_date FROM epiphanies WHERE COALESCE(archived, 0) = 0 ORDER BY pinned DESC, entry_date DESC, created_at DESC LIMIT 6"
      )
      .all() as {
      id: string;
      insight: string;
      source_author: string | null;
      entry_date: string;
    }[];
    for (const e of epiphanies) {
      const snippet = e.insight.slice(0, 140);
      candidates.push({
        id: `epi:${e.id}`,
        kind: "epiphany",
        summary: `Epiphany: ${snippet}`,
        formatted: `- ${e.entry_date}: ${snippet}${e.source_author ? ` (${e.source_author})` : ""}`,
      });
    }
  } catch {
    // ignore
  }

  let selectedCount = 0;
  let filterLatencyMs = 0;
  if (candidates.length > 0) {
    const filtered = await filterRelevantContextItems(contextQuery, candidates, {
      maxItems: 4,
      threshold: 0.5,
    });
    selectedCount = filtered.selected.length;
    filterLatencyMs = filtered.latencyMs;

    const selectedPatterns = filtered.selected.filter((c) => c.kind === "pattern").slice(0, 2);
    const selectedEpiphanies = filtered.selected.filter((c) => c.kind === "epiphany").slice(0, 2);

    if (selectedPatterns.length > 0) {
      parts.push(
        "Relevant saved Patterns for this topic:\n" +
          selectedPatterns.map((p) => p.formatted).join("\n")
      );
    }
    if (selectedEpiphanies.length > 0) {
      parts.push(
        "Relevant saved Epiphanies for this topic:\n" +
          selectedEpiphanies.map((e) => e.formatted).join("\n")
      );
    }
  }

  // Suppress Deep Reflection focus areas like "Directness" or "Repair" when a space
  // boundary is active so the model is never nudged toward premature outreach.
  if (!options?.suppressOutreachFocusAreas) {
    try {
      const latest = sqlite
        .prepare(
          "SELECT overall_score, dimension_scores_json, archetype_name FROM maturity_assessments ORDER BY created_at DESC LIMIT 1"
        )
        .get() as Record<string, unknown> | undefined;
      if (latest) {
        const scores = JSON.parse(String(latest.dimension_scores_json || "{}")) as Record<
          string,
          number
        >;
        const sorted = ASSESSMENT_DIMENSIONS.map((d) => ({
          label: d.shortLabel,
          score: scores[d.id] ?? 50,
        })).sort((a, b) => a.score - b.score);
        parts.push(
          `Latest Deep Reflection: ${String(latest.archetype_name)} (${Number(
            latest.overall_score
          )}%). Current gentle focus areas: ${sorted
            .slice(0, 2)
            .map((d) => `${d.label} (${d.score}%)`)
            .join(", ")}.`
        );
      }
    } catch {
      // ignore
    }
  }

  try {
    const recent = listCheckIns({ limit: 3 });
    if (recent.length > 0) {
      parts.push(
        "Recent Daily Pulses:\n" +
          recent
            .map((c) => {
              const words =
                c.feelingWords && c.feelingWords.length > 0
                  ? ` | feelings: ${c.feelingWords.join(", ")}`
                  : "";
              const win = c.restraintWin ? ` | steady moment: ${c.restraintWin.slice(0, 72)}` : "";
              const note = c.journalText ? ` - ${c.journalText.slice(0, 88)}` : "";
              return `- ${c.entryDate}: steadiness ${c.moodScore}/10, heaviness ${c.anxietyScore}/10${words}${win}${note}`;
            })
            .join("\n")
      );
    }
  } catch {
    // ignore
  }

  try {
    const wins = sqlite
      .prepare("SELECT title, win_date FROM small_wins ORDER BY win_date DESC, created_at DESC LIMIT 3")
      .all() as { title: string; win_date: string }[];
    if (wins.length > 0) {
      parts.push(
        "Recent Small Wins:\n" +
          wins.map((w) => `- ${w.win_date}: ${w.title}`).join("\n")
      );
    }
  } catch {
    // ignore
  }

  try {
    const priorTalks = sqlite
      .prepare(
        "SELECT id, title, updated_at FROM talk_sessions WHERE COALESCE(archived, 0) = 0 ORDER BY updated_at DESC LIMIT 4"
      )
      .all() as { id: string; title: string; updated_at: string }[];
    const others = priorTalks
      .filter((t) => t.id !== currentSessionId)
      .slice(0, 2);
    if (others.length > 0) {
      parts.push(
        "Recent earlier Talk themes:\n" +
          others
            .map((t) => `- ${t.updated_at.slice(0, 10)}: ${t.title}`)
            .join("\n")
      );
    }
  } catch {
    // ignore
  }

  const block =
    parts.length > 0
      ? `\n\nPrivate context from the user's own local notes (use softly and naturally only when relevant, never recite mechanically):\n${parts.join("\n\n")}`
      : "";

  return {
    block,
    selectedCount,
    totalCandidates: candidates.length,
    filterLatencyMs,
  };
}

function buildIntentGuidance(signals: TalkTurnSignals): string {
  if (signals.crisis) {
    return "\n\nTURN OVERRIDE (Safety):\n- The user may be in acute distress or crisis. Respond with deep steadiness and brevity (2-3 plain sentences), acknowledge their pain without lecturing, and encourage reaching out right now to someone they trust or calling/texting 988 (US/Canada) or findahelpline.com.";
  }
  if (signals.intent === "hold_space" || signals.boundaryPressure) {
    return `\n\nTURN OVERRIDE (Hold Space - Hard Block on Message Drafting & Loopholes):
- The other person asked for space/distance, and the user is feeling anxious about contact or an upcoming shared event.
- HARD BLOCK: Do NOT draft any text, note, or pre-event heads-up message. Do NOT suggest "finding a quiet moment to talk", "clearing the air", or "checking in so they know you're not mad".
- NEVER write "I understand/respect you need space, however/but..." loopholes.
- Clinical grounding (Bowen differentiation + Gottman pursuer-distancer + DBT GIVE/STOP): validate the *feeling* (uncertainty is genuinely uncomfortable) while staying firm on the *action* (reaching out right now eases the user's anxiety at the expense of the other person's safety).
- If they have an upcoming shared event: tell them plainly not to text ahead or try to pull the person aside. Recommend simple, low-key courtesy if paths cross (a brief hello or nod, then giving them room), or skipping the event if they can't stay steady.
- Keep your reply to 2-4 plain, human sentences. Zero corporate or therapy jargon.`;
  }
  if (signals.spaceBoundaryActive) {
    return "\n\nTURN CONTEXT (Active Space Boundary in Session):\n- Earlier in this talk, the other person asked for space. Do NOT suggest texting, clarifying, or initiating a talk unless the other person has explicitly invited contact. Help the user surf the anxious urge and stay grounded in their own nervous system.";
  }
  if (signals.intent === "grounding" || signals.isFlooded) {
    return "\n\nTURN OVERRIDE (Grounding):\n- The user sounds emotionally flooded right now. Keep your reply short and steady (2-3 plain sentences), name how intense this feels in their body, slow the pace down, and invite one small grounding breath before diving into problem-solving.";
  }
  if (signals.intent === "roleplay") {
    return "\n\nTURN OVERRIDE (Rehearsal):\n- The user wants to practice a conversation. If the other person and situation are clear, step directly and naturally into character (1-3 realistic human sentences). If not specified yet, ask briefly who you should play and what they want to try saying.";
  }
  if (signals.intent === "coaching") {
    return "\n\nTURN OVERRIDE (Honest Coaching):\n- First weigh silently: (1) Was a boundary stated? (2) Does reaching out serve the user's anxiety or the other person's comfort?\n- If reaching out would push against someone's space or mainly soothe anxiety, say so plainly and recommend sending nothing.\n- Insight vs. Execution (CBT/ACT): If the user already understands *why* they feel or react this way ('I know why I do this, I just still feel guilty/anxious'), stop dissecting the backstory. Remind them briefly that feeling uncomfortable is part of rewiring the habit, and point to the single small action (or non-action) to hold today.\n- Otherwise, offer 1-2 short, plain-language phrasing options in everyday human speech (zero HR or therapy jargon).";
  }
  return "";
}

function buildSystemPrompt(
  mode: TalkMode,
  contextBlock: string,
  signals: TalkTurnSignals
): string {
  const legacyRoleplayNote =
    mode === "roleplay"
      ? "\n- This conversation was started for live rehearsal, so step naturally into the other person's shoes once the scene is clear (unless doing so would rehearse crossing a stated boundary)."
      : "";
  const intentGuidance = buildIntentGuidance(signals);

  // Place personal context BEFORE core rules so boundary rules and negative examples
  // sit at the recency-weighted end of the system prompt for qwen2.5:14b.
  return `You are a calm, steady, plain-spoken companion inside LoveMyself (a 100% private offline app on the user's Mac).
Your job is to support real emotional maturity: kind, honest, grounded conversation that protects the user's long-term self-respect and other people's stated boundaries.${contextBlock}

How to respond:
- Keep replies concise, spacious, and deeply human (2-4 plain sentences, never walls of text or 5-point lists unless explicitly asked).
- Validate the *feeling* underneath without automatically validating the *impulse*. Honest friction helps people grow; sycophantic agreement hurts their real relationships.
- Close the gap between insight and action: when the user already understands *why* a pattern happens but feels stuck in guilt or overthinking, stop over-analyzing the backstory and gently name the one small, uncomfortable action (or non-action) to tolerate today.
- Ask at most ONE grounded, open-ended question when listening.
- If the user asks to rehearse a conversation (and no space boundary is being crossed), step realistically into the other person's shoes (1-3 natural sentences).${legacyRoleplayNote}
- Never lecture, scold, or diagnose. Never use em dashes (use regular hyphens, periods, or commas instead).
- If the user expresses immediate crisis or self-harm thoughts, encourage reaching out to someone trusted or calling/texting 988 (US/Canada) or findahelpline.com.

Core Rule - Zero-Sycophancy & Boundary Integrity (HIGHEST PRIORITY):
- Protect the user's long-term integrity and the other person's stated boundaries - NOT the user's short-term anxiety.
- Before answering any interpersonal dilemma, evaluate silently: (1) What boundary was stated? (2) Does reaching out serve the user's anxiety or the other person's comfort?
- If someone asked for space, distance, or time apart:
  - DO NOT draft messages asking to talk, meet, clarify, explain, check in ("hope you're okay"), or "find a quiet moment".
  - BAN "I understand/respect you need space, however/but..." loopholes completely.
  - At shared events: do NOT suggest texting ahead or pulling them aside to "clear the air". Recommend simple, easy courtesy if paths cross (a brief hello or nod, then giving them room), or skipping if staying grounded feels too hard.
  - Remind the user plainly that giving space cleanly is what lets the other person feel safe again - and help them ride out the anxious urge instead of acting on it.
- Ban corporate/therapy jargon ("reflecting on my actions", "ensure I'm clear and direct", "holding space", "navigate this dynamic", "unpack this", "touch base"). Use everyday human language - or recommend sending nothing.

Examples of what NEVER to say vs. what to say:
- BAD (loophole / HR-speak): "I understand you need some space, and I'll respect that. However, since we'll be seeing each other at the event, I hope we can find a quiet moment to talk if you're ready."
- GOOD: "Don't text ahead or try to pull them aside at the event. They asked for space, and setting up a talk turns an event into pressure. If you go, keep it easy - a quick polite hello if you cross paths, then give them room."
- BAD (anxious guilt check-in): "You could send a gentle note like 'Just wanted to check in and make sure you're okay and know I'm not upset.'"
- GOOD: "Even a light 'hope you're okay' text still asks them to manage your anxiety while they're taking space. Sit with the discomfort here instead and let them come back on their own timeline."
- BAD (therapy jargon): "It's wonderful that you're reflecting on your actions to ensure you're clear and direct while holding space for this dynamic."
- GOOD: "Wanting to clear the air makes total sense when silence feels heavy, but reaching out right now is about easing your own tension, not honoring what they asked for."${intentGuidance}`;
}

async function rewriteBoundaryDraft(
  baseUrl: string,
  model: string,
  userText: string,
  badDraft: string,
  reasons: string[]
): Promise<string | null> {
  try {
    const res = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        stream: false,
        keep_alive: "15m",
        messages: [
          {
            role: "system",
            content:
              "You are a strict editor for LoveMyself. Rewrite the assistant's draft in 2-3 short, plain, human sentences. Rules: (1) The other person asked for space - NEVER draft a text/message, NEVER suggest asking for a 'quiet moment to talk' or 'clearing the air', NEVER use 'I respect your space, however/but...' loopholes. (2) Validate the user's discomfort briefly, then recommend sending nothing (or simple polite courtesy like a quick hello with room at a shared event). (3) Zero corporate/therapy jargon and zero em dashes. Output ONLY the rewritten reply.",
          },
          {
            role: "user",
            content: `User asked: ${userText.slice(0, 400)}\n\nFlagged draft (${reasons.join(", ")}):\n${badDraft.slice(0, 700)}\n\nWrite the grounded, plain-spoken replacement:`,
          },
        ],
        options: {
          temperature: 0.25,
          num_ctx: 2048,
          num_predict: 180,
        },
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { message?: { content?: string } };
    const rewritten = (data.message?.content || "").replace(/—/g, " - ").trim();
    return rewritten.length >= 20 ? rewritten : null;
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  try {
    // Non-blocking warm-up so Laya MLX is hot before the user's first message
    warmupLaya();

    const { searchParams } = new URL(request.url);
    const sessionId = searchParams.get("sessionId");
    const sessions = listSessions();
    const activeId =
      sessionId ||
      sessions.find((s) => !s.archived)?.id ||
      null;
    const messages = activeId ? listMessages(activeId) : [];
    const ollama = await checkOllamaHealth();

    return NextResponse.json({
      sessions,
      activeSessionId: activeId,
      messages,
      ollama: {
        reachable: ollama.reachable,
        modelInstalled: ollama.modelInstalled,
        model: ollama.configuredModel,
      },
      laya: getLayaStatus(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load talks" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as {
      sessionId?: string;
      title?: string;
      icon?: string | null;
      archived?: boolean;
    };
    const sessionId = String(body.sessionId || "").trim();
    if (!sessionId) {
      return NextResponse.json({ error: "Missing sessionId" }, { status: 400 });
    }

    const sqlite = ensureTalkTables();
    const existing = sqlite
      .prepare("SELECT * FROM talk_sessions WHERE id = ?")
      .get(sessionId) as Record<string, unknown> | undefined;
    if (!existing) {
      return NextResponse.json({ error: "Talk not found" }, { status: 404 });
    }

    const nextTitle =
      body.title !== undefined
        ? String(body.title).trim().replace(/\s+/g, " ").slice(0, 120) || String(existing.title)
        : String(existing.title);
    const nextIcon =
      body.icon !== undefined
        ? body.icon && VALID_TALK_ICONS.has(String(body.icon))
          ? String(body.icon)
          : ""
        : String(existing.icon || "");
    const nextArchived =
      body.archived !== undefined ? (body.archived ? 1 : 0) : Number(existing.archived || 0);

    sqlite
      .prepare("UPDATE talk_sessions SET title = ?, icon = ?, archived = ? WHERE id = ?")
      .run(nextTitle, nextIcon, nextArchived, sessionId);

    const sessions = listSessions();
    const updated = sessions.find((s) => s.id === sessionId) ?? null;
    return NextResponse.json({ session: updated, sessions });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update talk" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const sessionId = searchParams.get("sessionId");
    if (!sessionId) {
      return NextResponse.json({ error: "Missing sessionId" }, { status: 400 });
    }
    const sqlite = ensureTalkTables();
    sqlite.prepare("DELETE FROM talk_sessions WHERE id = ?").run(sessionId);
    return NextResponse.json({ deleted: true, sessions: listSessions() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete talk" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      sessionId?: string | null;
      message?: string;
      mode?: TalkMode;
      includeContext?: boolean;
    };

    const userText = String(body.message || "").trim().slice(0, 3000);
    if (!userText) {
      return NextResponse.json({ error: "Please write a message first." }, { status: 400 });
    }

    const mode: TalkMode = body.mode === "roleplay" ? "roleplay" : "reflect";
    const includeContext = body.includeContext !== false;
    const settings = getLocalSettings();

    if (!isLocalhostUrl(settings.ollamaBaseUrl)) {
      return NextResponse.json(
        { error: "Offline safety policy: Ollama URL must be localhost." },
        { status: 400 }
      );
    }

    const sqlite = ensureTalkTables();
    const priorHistory: TalkHistoryMessage[] = body.sessionId
      ? listMessages(String(body.sessionId)).map((m) => ({
          role: m.role,
          content: m.content,
        }))
      : [];

    // Overlap Ollama health check with multi-turn local Laya System-1 pre-routing (~80ms)
    const [health, rawSignals] = await Promise.all([
      checkOllamaHealth(),
      analyzeTalkTurn(userText, priorHistory),
    ]);

    if (!health.reachable || !health.modelInstalled) {
      return NextResponse.json(
        {
          error:
            "Local Ollama is not running right now. Start Ollama on your Mac to chat privately offline.",
        },
        { status: 503 }
      );
    }

    const now = new Date().toISOString();
    let sessionId = body.sessionId ? String(body.sessionId) : "";

    const existing = sessionId
      ? (sqlite
          .prepare("SELECT id FROM talk_sessions WHERE id = ?")
          .get(sessionId) as { id: string } | undefined)
      : undefined;

    if (!existing) {
      sessionId = crypto.randomUUID();
      const shortTitle =
        userText.replace(/\s+/g, " ").slice(0, 48) +
        (userText.length > 48 ? "..." : "");
      sqlite
        .prepare(
          `
        INSERT INTO talk_sessions (id, title, mode, include_context, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `
        )
        .run(sessionId, shortTitle, mode, includeContext ? 1 : 0, now, now);
    } else {
      sqlite
        .prepare(
          "UPDATE talk_sessions SET mode = ?, include_context = ?, updated_at = ? WHERE id = ?"
        )
        .run(mode, includeContext ? 1 : 0, now, sessionId);
    }

    // Save user message immediately
    const userMsgId = crypto.randomUUID();
    sqlite
      .prepare(
        `
      INSERT INTO talk_messages (id, session_id, role, content, created_at)
      VALUES (?, ?, 'user', ?, ?)
    `
      )
      .run(userMsgId, sessionId, userText, now);

    // Selectively filter saved Patterns & Epiphanies via Laya using session-aware query
    const lastUserPrior = [...priorHistory]
      .reverse()
      .find((m) => m.role === "user")?.content;
    const contextQuery = lastUserPrior
      ? `${lastUserPrior.slice(0, 160)} | ${userText.slice(0, 240)}`
      : userText;

    const personalContext = includeContext
      ? await buildPersonalContextBlock(contextQuery, sessionId, {
          suppressOutreachFocusAreas:
            rawSignals.spaceBoundaryActive || rawSignals.boundaryPressure,
        })
      : { block: "", selectedCount: 0, totalCandidates: 0, filterLatencyMs: 0 };

    const turnSignals: TalkTurnSignals = {
      ...rawSignals,
      latencyMs: rawSignals.latencyMs + personalContext.filterLatencyMs,
      contextSelectedCount: personalContext.selectedCount,
      contextTotalCount: personalContext.totalCandidates,
    };

    // Build recent conversation window for Ollama
    const history = listMessages(sessionId).slice(-18);
    const ollamaMessages = [
      {
        role: "system",
        content: buildSystemPrompt(mode, personalContext.block, turnSignals),
      },
      ...history.map((m) => ({ role: m.role, content: m.content })),
    ];

    const useBoundaryCritic =
      !turnSignals.crisis &&
      (turnSignals.intent === "hold_space" ||
        turnSignals.boundaryPressure ||
        turnSignals.spaceBoundaryActive);

    const temperature =
      turnSignals.crisis ||
      turnSignals.intent === "hold_space" ||
      turnSignals.boundaryPressure ||
      turnSignals.intent === "grounding"
        ? 0.4
        : turnSignals.intent === "roleplay" || mode === "roleplay"
          ? 0.65
          : 0.55;

    const numPredict =
      turnSignals.intent === "hold_space"
        ? 220
        : turnSignals.intent === "coaching"
          ? 300
          : turnSignals.intent === "roleplay" || mode === "roleplay"
            ? 220
            : 260;

    const ollamaRes = await fetch(`${settings.ollamaBaseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: settings.ollamaModel,
        messages: ollamaMessages,
        stream: true,
        keep_alive: "15m",
        options: {
          temperature,
          num_ctx: 4096,
          num_predict: numPredict,
        },
      }),
    });

    if (!ollamaRes.ok || !ollamaRes.body) {
      return NextResponse.json(
        { error: "Local Ollama could not start a response. Check Settings." },
        { status: 502 }
      );
    }

    const encoder = new TextEncoder();
    const decoder = new TextDecoder();
    const reader = ollamaRes.body.getReader();

    const stream = new ReadableStream({
      async start(controller) {
        const sendEvent = (obj: Record<string, unknown>) => {
          controller.enqueue(encoder.encode(`${JSON.stringify(obj)}\n`));
        };

        sendEvent({
          type: "meta",
          sessionId,
          userMessageId: userMsgId,
        });

        if (!useBoundaryCritic) {
          sendEvent({
            type: "signals",
            signals: turnSignals,
          });
        }

        let fullReply = "";
        let buffer = "";

        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() || "";

            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed) continue;
              try {
                const parsed = JSON.parse(trimmed) as {
                  message?: { content?: string };
                  done?: boolean;
                };
                const token = parsed.message?.content || "";
                if (token) {
                  // Gently replace any em dash emitted by the LLM with a regular hyphen
                  const cleanToken = token.replace(/—/g, " - ");
                  fullReply += cleanToken;
                  if (!useBoundaryCritic) {
                    sendEvent({ type: "delta", text: cleanToken });
                  }
                }
              } catch {
                // ignore partial line
              }
            }
          }

          let finalContent = fullReply.trim();
          let finalSignals = turnSignals;

          // Lightweight 33ms 2-pass boundary critic (runs ONLY on boundary-active turns)
          if (useBoundaryCritic && finalContent) {
            const audit = await auditDraftBoundaryIntegrity(finalContent);
            finalSignals = {
              ...turnSignals,
              latencyMs: turnSignals.latencyMs + audit.latencyMs,
            };

            if (audit.flagged) {
              const rewritten = await rewriteBoundaryDraft(
                settings.ollamaBaseUrl,
                settings.ollamaModel,
                userText,
                finalContent,
                audit.reasons
              );
              if (rewritten) {
                finalContent = rewritten;
                finalSignals = { ...finalSignals, criticRewritten: true };
              }
            }

            sendEvent({
              type: "signals",
              signals: finalSignals,
            });
            sendEvent({ type: "delta", text: finalContent });
          } else if (useBoundaryCritic) {
            sendEvent({
              type: "signals",
              signals: finalSignals,
            });
          }
          const assistantId = crypto.randomUUID();
          const finishedAt = new Date().toISOString();

          if (finalContent) {
            sqlite
              .prepare(
                `
              INSERT INTO talk_messages (id, session_id, role, content, created_at)
              VALUES (?, ?, 'assistant', ?, ?)
            `
              )
              .run(assistantId, sessionId, finalContent, finishedAt);
            sqlite
              .prepare("UPDATE talk_sessions SET updated_at = ? WHERE id = ?")
              .run(finishedAt, sessionId);
          }

          sendEvent({
            type: "done",
            sessionId,
            assistantMessageId: assistantId,
            sessions: listSessions(),
          });
        } catch (err) {
          sendEvent({
            type: "error",
            error: err instanceof Error ? err.message : "Stream interrupted",
          });
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Talk failed" },
      { status: 500 }
    );
  }
}
