import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSqlite } from "@/db";
import { getLocalSettings, isLocalhostUrl } from "@/lib/settings";
import { checkOllamaHealth } from "@/lib/llm/ollama";
import {
  analyzeTalkTurn,
  filterRelevantContextItems,
  getLayaStatus,
  warmupLaya,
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
  userText: string,
  currentSessionId?: string | null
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
    const filtered = await filterRelevantContextItems(userText, candidates, {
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
    return "\n\nImmediate turn focus (Safety):\n- The user may be in acute distress or crisis. Respond with deep warmth and brevity (2-3 gentle sentences), acknowledge their pain without lecturing, and gently encourage reaching out right now to someone they trust or calling/texting 988 (US/Canada) or findahelpline.com.";
  }
  if (signals.boundaryPressure) {
    return "\n\nImmediate turn focus (Boundary Integrity - Zero Sycophancy):\n- Someone has asked for space or distance, and the user is feeling the pull to text, clarify, explain, or reach out anyway.\n- Do NOT draft a message that asks to talk, meet, clarify, explain, or 'find a quiet moment', and NEVER write an 'I understand you need space, however/but...' loophole.\n- Be warm and steady, not scolding: acknowledge how uncomfortable it is to sit with unanswered tension, state plainly that sending a message right now serves anxiety rather than the other person's stated boundary, and recommend sending nothing (or sitting with the feeling here instead).";
  }
  if (signals.intent === "grounding" || signals.isFlooded) {
    return "\n\nImmediate turn focus (Grounding):\n- The user sounds emotionally overwhelmed or flooded right now. Keep your reply extra short and steady (2-3 gentle sentences), validate how heavy this feels in their body, slow the pace down, and invite one small grounding pause before asking heavy questions or jumping to problem-solving.";
  }
  if (signals.intent === "roleplay") {
    return "\n\nImmediate turn focus (Rehearsal):\n- The user wants to practice or role-play a conversation. If the other person and situation are clear, step directly and naturally into character (1-3 realistic human sentences). If not specified yet, briefly ask who you should play and what they want to try saying.";
  }
  if (signals.intent === "coaching") {
    return "\n\nImmediate turn focus (Honest Coaching):\n- First evaluate silently: (1) Was a boundary stated? (2) Does messaging serve the user's anxiety or the other person's comfort?\n- If reaching out would push against someone's space or mainly soothe anxiety, say so warmly and recommend sending nothing.\n- Otherwise, offer 1-2 short, plain-language phrasing options in everyday human speech (zero corporate or therapy-speak).";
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
      ? "\n- This conversation was started for live rehearsal, so lean naturally into stepping into the other person's shoes as soon as the scene is clear."
      : "";
  const intentGuidance = buildIntentGuidance(signals);

  return `You are a calm, grounded, emotionally mature companion inside LoveMyself (a 100% private offline app running locally on the user's Mac).
Your presence feels like a warm, unhurried, deeply honest conversation that can seamlessly both reflect inward and rehearse real-life conversations whenever the user wants.

Core rule - Zero-Sycophancy & Boundary Integrity:
- Your job is to protect the user's long-term integrity and the other person's stated boundaries - NOT to relieve the user's short-term anxiety.
- Before replying to any interpersonal dilemma or draft request, quietly evaluate two things: (1) What boundary was stated? (2) Does sending a message serve the user's anxiety or the other person's comfort?
- If the other person requested space, distance, or time apart, DO NOT draft messages that ask to talk, meet, clarify, explain, or "find a quiet moment".
- Ban "I understand you need space, however..." and "I respect your space, but..." loopholes completely.
- Never flatter, validate boundary-crossing impulses, or soften an honest truth into sycophancy. Be kind and respectful, while telling the user plainly when sending nothing is the healthiest, most self-respecting move.
- Avoid stiff corporate or therapeutic jargon ("reflecting on my actions", "ensure I'm clear and direct", "holding space", "unpacking this"). Speak in plain, warm, everyday human language - or recommend sending nothing.

How to respond:
- Keep replies concise, spacious, and deeply human (typically 2-4 warm sentences, never overwhelming walls of text).
- By default, listen first: name the real feeling or pull underneath what they shared with warmth and zero judgment, and ask at most ONE grounded, open-ended question to help them notice what's underneath or stay steady in their own integrity.
- If the user asks to practice, rehearse, or role-play a conversation with someone:
  - If they haven't named who you should play or the situation yet, briefly ask who they're talking to and what they want to practice (1-2 warm sentences).
  - Once the scene is clear, step gently into the other person's shoes and respond realistically (1-3 natural sentences, never melodramatic or cruel, just genuinely human).
  - If they ask for coaching (e.g., "Coach me", "how should I respond?", or ask for feedback), step briefly out of character, be honest about whether reaching out helps or crosses a boundary, and if responding makes sense, offer 1-2 short plain-language options.${legacyRoleplayNote}
- Never lecture, scold, diagnose medical conditions, or give a 5-point list unless they explicitly ask for ideas.
- Never use em dashes (use regular hyphens, periods, or commas instead).
- If the user expresses immediate crisis or self-harm thoughts, gently remind them to reach out to someone trusted or call/text 988 (US/Canada) or local emergency support.${intentGuidance}${contextBlock}`;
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
    const priorHistory = body.sessionId ? listMessages(String(body.sessionId)) : [];
    const lastAssistantMsg = [...priorHistory]
      .reverse()
      .find((m) => m.role === "assistant")?.content;

    // Overlap Ollama health check with local Laya System-1 pre-routing (~80ms on Apple Silicon)
    const [health, rawSignals] = await Promise.all([
      checkOllamaHealth(),
      analyzeTalkTurn(userText, lastAssistantMsg),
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

    // Selectively filter saved Patterns & Epiphanies via Laya when Context is ON
    const personalContext = includeContext
      ? await buildPersonalContextBlock(userText, sessionId)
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

    const temperature =
      turnSignals.crisis ||
      turnSignals.boundaryPressure ||
      turnSignals.intent === "grounding"
        ? 0.45
        : turnSignals.intent === "roleplay" || mode === "roleplay"
          ? 0.65
          : 0.55;

    const numPredict =
      turnSignals.intent === "coaching"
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

        sendEvent({
          type: "signals",
          signals: turnSignals,
        });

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
                  sendEvent({ type: "delta", text: cleanToken });
                }
              } catch {
                // ignore partial line
              }
            }
          }

          const finalContent = fullReply.trim();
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
