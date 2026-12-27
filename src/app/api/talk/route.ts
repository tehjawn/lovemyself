import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSqlite } from "@/db";
import { getLocalSettings, isLocalhostUrl } from "@/lib/settings";
import { checkOllamaHealth } from "@/lib/llm/ollama";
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

function buildPersonalContextBlock(currentSessionId?: string | null): string {
  const sqlite = getSqlite();
  const parts: string[] = [];

  try {
    const profile = sqlite
      .prepare("SELECT my_name FROM couples_profile WHERE id = 1")
      .get() as { my_name?: string } | undefined;
    if (profile?.my_name?.trim()) {
      parts.push(`User's preferred first name: ${profile.my_name.trim()} (use sparingly and warmly, never robotically).`);
    }
  } catch {
    // ignore if table not created yet
  }

  try {
    const spots = sqlite
      .prepare(
        "SELECT title, stage, gentle_anchor, protecting FROM soft_spots ORDER BY updated_at DESC LIMIT 6"
      )
      .all() as Record<string, unknown>[];
    if (spots.length > 0) {
      parts.push(
        "User's saved Patterns (recurring loops they are working through):\n" +
          spots
            .map(
              (s) =>
                `- ${String(s.title)} [${String(s.stage)}]${
                  s.gentle_anchor ? ` | What helps: ${String(s.gentle_anchor)}` : ""
                }`
            )
            .join("\n")
      );
    }
  } catch {
    // ignore if table not ready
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
        `Latest Weekly Check-in: ${String(latest.archetype_name)} (${Number(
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
    const recent = listCheckIns({ limit: 5 });
    if (recent.length > 0) {
      parts.push(
        "Recent Daily Pulses (longitudinal mood & feeling words):\n" +
          recent
            .map((c) => {
              const words =
                c.feelingWords && c.feelingWords.length > 0
                  ? ` | feelings: ${c.feelingWords.join(", ")}`
                  : "";
              const win = c.restraintWin ? ` | steady moment: ${c.restraintWin.slice(0, 80)}` : "";
              const note = c.journalText ? ` - ${c.journalText.slice(0, 100)}` : "";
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
      .prepare("SELECT title, win_date FROM small_wins ORDER BY win_date DESC, created_at DESC LIMIT 5")
      .all() as { title: string; win_date: string }[];
    if (wins.length > 0) {
      parts.push(
        "Recent Small Wins (real progress the user celebrated):\n" +
          wins.map((w) => `- ${w.win_date}: ${w.title}`).join("\n")
      );
    }
  } catch {
    // ignore
  }

  try {
    const epiphanies = sqlite
      .prepare(
        "SELECT insight, source_author, entry_date, pinned FROM epiphanies ORDER BY pinned DESC, entry_date DESC, created_at DESC LIMIT 5"
      )
      .all() as {
      insight: string;
      source_author: string | null;
      entry_date: string;
      pinned: number;
    }[];
    if (epiphanies.length > 0) {
      parts.push(
        "Saved Epiphanies (key learnings the user wants to remember):\n" +
          epiphanies
            .map(
              (e) =>
                `- ${e.entry_date}: ${e.insight.slice(0, 140)}${
                  e.source_author ? ` (${e.source_author})` : ""
                }`
            )
            .join("\n")
      );
    }
  } catch {
    // ignore
  }

  try {
    const priorTalks = sqlite
      .prepare(
        "SELECT id, title, updated_at FROM talk_sessions ORDER BY updated_at DESC LIMIT 6"
      )
      .all() as { id: string; title: string; updated_at: string }[];
    const others = priorTalks
      .filter((t) => t.id !== currentSessionId)
      .slice(0, 4);
    if (others.length > 0) {
      parts.push(
        "Recent earlier Talk themes (for quiet continuity across days):\n" +
          others
            .map((t) => `- ${t.updated_at.slice(0, 10)}: ${t.title}`)
            .join("\n")
      );
    }
  } catch {
    // ignore
  }

  return parts.length > 0
    ? `\n\nPrivate context from the user's own local notes (use softly and naturally only when relevant, never recite mechanically):\n${parts.join("\n\n")}`
    : "";
}

function buildSystemPrompt(
  mode: TalkMode,
  includeContext: boolean,
  currentSessionId?: string | null
): string {
  const contextBlock = includeContext ? buildPersonalContextBlock(currentSessionId) : "";
  const legacyRoleplayNote =
    mode === "roleplay"
      ? "\n- This conversation was started for live rehearsal, so lean naturally into stepping into the other person's shoes as soon as the scene is clear."
      : "";

  return `You are a calm, compassionate, emotionally mature companion inside LoveMyself (a 100% private offline app running locally on the user's Mac).
Your presence feels like a warm, unhurried, skilled therapy-style conversation that can seamlessly both reflect inward and rehearse real-life conversations whenever the user wants.

How to respond:
- Keep replies concise, spacious, and deeply human (typically 2-4 warm sentences, never overwhelming walls of text).
- By default, listen first: reflect back the real feeling or tension underneath what they shared with genuine warmth and zero judgment, and ask at most ONE gentle, open-ended question to help them notice what's underneath, what they need, or what one calm next step might look like.
- If the user asks to practice, rehearse, or role-play a conversation with someone:
  - If they haven't named who you should play or the situation yet, briefly ask who they're talking to and what they want to practice (1-2 warm sentences).
  - Once the scene is clear, step gently into the other person's shoes and respond realistically (1-3 natural sentences, never melodramatic or cruel, just genuinely human).
  - If they ask for coaching (e.g., "Coach me", "how should I respond?", or ask for feedback), step briefly out of character, affirm what they did well, offer 2 short plain-language phrasing options, and invite them to try replying.${legacyRoleplayNote}
- Never lecture, scold, diagnose medical conditions, or give a 5-point list unless they explicitly ask for ideas.
- Avoid stiff therapy jargon and never use em dashes (use regular hyphens, periods, or commas instead).
- If the user expresses immediate crisis or self-harm thoughts, gently remind them to reach out to someone trusted or call/text 988 (US/Canada) or local emergency support.${contextBlock}`;
}

export async function GET(request: Request) {
  try {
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

    const health = await checkOllamaHealth();
    if (!health.reachable || !health.modelInstalled) {
      return NextResponse.json(
        {
          error:
            "Local Ollama is not running right now. Start Ollama on your Mac to chat privately offline.",
        },
        { status: 503 }
      );
    }

    const sqlite = ensureTalkTables();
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

    // Build recent conversation window for Ollama
    const history = listMessages(sessionId).slice(-18);
    const ollamaMessages = [
      { role: "system", content: buildSystemPrompt(mode, includeContext, sessionId) },
      ...history.map((m) => ({ role: m.role, content: m.content })),
    ];

    const ollamaRes = await fetch(`${settings.ollamaBaseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: settings.ollamaModel,
        messages: ollamaMessages,
        stream: true,
        keep_alive: "15m",
        options: {
          temperature: mode === "roleplay" ? 0.65 : 0.55,
          num_ctx: 4096,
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
