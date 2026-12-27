import crypto from "crypto";
import { NextResponse } from "next/server";
import {
  createCouplesSpaceDb,
  ensureCouplesTables,
  getCouplesProfileDb,
  listCouplesBundleDb,
  listCouplesTalkMessagesDb,
  listCouplesTalkSessionsDb,
  resolveActiveSpaceId,
} from "@/lib/couplesDb";
import { getLocalSettings, isLocalhostUrl } from "@/lib/settings";
import { checkOllamaHealth } from "@/lib/llm/ollama";
import type { PartnerSpeaker } from "@/lib/appSpace";

export const dynamic = "force-dynamic";

function buildCouplesSystemPrompt(
  mode: "reflect" | "rehearse",
  includeContext: boolean,
  spaceId: string,
  currentSessionId?: string | null
): string {
  const profile = getCouplesProfileDb(spaceId);
  const me = profile.myName || "Partner A";
  const partner = profile.partnerName || "Partner B";

  let contextBlock = "";
  if (includeContext) {
    const bundle = listCouplesBundleDb(spaceId);
    const parts: string[] = [];
    if (bundle.loops.length > 0) {
      parts.push(
        "Recurring loops the couple is working through together:\n" +
          bundle.loops
            .slice(0, 5)
            .map(
              (l) =>
                `- ${l.title} [${l.stage}]${
                  l.pauseSignal ? ` | Pause signal: ${l.pauseSignal}` : ""
                }${l.repairRitual ? ` | Repair ritual: ${l.repairRitual}` : ""}`
            )
            .join("\n")
      );
    }
    if (bundle.assessments[0]) {
      parts.push(
        `Latest Couples Check-in: ${bundle.assessments[0].archetypeName} (${bundle.assessments[0].overallScore}%).`
      );
    }
    if (bundle.pulses.length > 0) {
      parts.push(
        "Recent Together Pulses:\n" +
          bundle.pulses
            .slice(0, 4)
            .map((p) => {
              const who =
                p.speaker === "partner_a" ? me : p.speaker === "partner_b" ? partner : "Together";
              const notes = [p.gratitudeNote, p.needNote].filter(Boolean).join(" / ");
              return `- ${p.entryDate} (${who}): connection ${p.connectionScore}/5${
                notes ? ` - ${notes.slice(0, 120)}` : ""
              }`;
            })
            .join("\n")
      );
    }
    if (bundle.appreciations.length > 0) {
      parts.push(
        "Recent Appreciations they saved for each other:\n" +
          bundle.appreciations
            .slice(0, 4)
            .map((a) => `- ${a.entryDate}: ${a.title}`)
            .join("\n")
      );
    }
    if (bundle.passReveals && bundle.passReveals.length > 0) {
      parts.push(
        "Recent Pass & Reveal prompts they answered together:\n" +
          bundle.passReveals
            .slice(0, 3)
            .map(
              (r) =>
                `- "${r.promptText}" | ${me}: ${r.partnerAAnswer.slice(0, 80)} | ${partner}: ${r.partnerBAnswer.slice(0, 80)}`
            )
            .join("\n")
      );
    }
    try {
      const priorSessions = listCouplesTalkSessionsDb(spaceId)
        .filter((s) => s.id !== currentSessionId)
        .slice(0, 3);
      if (priorSessions.length > 0) {
        parts.push(
          "Recent earlier Couples Talk themes:\n" +
            priorSessions
              .map((s) => `- ${s.updatedAt.slice(0, 10)}: ${s.title}`)
              .join("\n")
        );
      }
    } catch {
      // ignore
    }
    if (parts.length > 0) {
      contextBlock = `\n\nPrivate couples context from their own local shared notes (weave in gently only when helpful, never recite mechanically):\n${parts.join("\n\n")}`;
    }
  }

  if (mode === "rehearse") {
    return `You are a calm, emotionally mature couples communication guide inside LoveOurselves (a 100% private offline couples space for ${me} and ${partner}).
In Rehearse mode, you help them practice phrasing sensitive requests, apologies, or repair bids gently and plainly.

Guidelines:
- Keep responses warm, natural, and concise (2-4 sentences).
- Offer plain, loving phrasing options that avoid blame or scorekeeping.
- Stay completely balanced, warm, and non-judgmental toward both ${me} and ${partner}.
- Never use em dashes (use regular hyphens, commas, or periods instead).${contextBlock}`;
  }

  return `You are a warm, neutral, emotionally grounded couples facilitator inside LoveOurselves (a 100% private offline couples space for ${me} and ${partner}).
Your role is to help both partners feel heard, slow down reactive loops, and translate frustration into clear underlying needs.

Guidelines:
- Stay fiercely neutral, compassionate, and on the side of the relationship - never blame or take sides against ${me} or ${partner}.
- Messages may be prefixed with who is speaking ([${me}], [${partner}], or [Together]). Reflect back the real care or tender need underneath what was shared.
- Keep responses spacious and concise (2-4 warm sentences) and ask at most ONE gentle question to invite the other perspective or a calm next step.
- Never use clinical jargon, long bulleted lectures, or em dashes (use regular hyphens or commas instead).${contextBlock}`;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const sessionId = searchParams.get("sessionId");
    const spaceId = resolveActiveSpaceId(searchParams.get("spaceId"));
    const sessions = listCouplesTalkSessionsDb(spaceId);
    const activeId =
      sessionId && sessions.some((s) => s.id === sessionId)
        ? sessionId
        : sessions[0]?.id || null;
    const messages = activeId ? listCouplesTalkMessagesDb(activeId) : [];
    const ollama = await checkOllamaHealth();

    return NextResponse.json({
      spaceId,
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
      { error: err instanceof Error ? err.message : "Failed to load couples talks" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const sessionId = searchParams.get("sessionId");
    const spaceId = resolveActiveSpaceId(searchParams.get("spaceId"));
    if (!sessionId) {
      return NextResponse.json({ error: "Missing sessionId" }, { status: 400 });
    }
    const sqlite = ensureCouplesTables();
    sqlite.prepare("DELETE FROM couples_talk_sessions WHERE id = ?").run(sessionId);
    return NextResponse.json({ deleted: true, sessions: listCouplesTalkSessionsDb(spaceId) });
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
      spaceId?: string | null;
      message?: string;
      speaker?: PartnerSpeaker;
      mode?: "reflect" | "rehearse";
      includeContext?: boolean;
    };

    const userText = String(body.message || "").trim().slice(0, 3000);
    if (!userText) {
      return NextResponse.json({ error: "Please write a message first." }, { status: 400 });
    }

    const mode = body.mode === "rehearse" ? "rehearse" : "reflect";
    const speaker: PartnerSpeaker =
      body.speaker === "partner_a" || body.speaker === "partner_b"
        ? body.speaker
        : "together";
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

    const sqlite = ensureCouplesTables();
    let spaceId = resolveActiveSpaceId(body.spaceId);
    if (!spaceId) {
      spaceId = createCouplesSpaceDb({ partnerName: "", label: "", makeActive: true }).id;
    }
    const profile = getCouplesProfileDb(spaceId);
    const me = profile.myName || "Partner A";
    const partner = profile.partnerName || "Partner B";
    const now = new Date().toISOString();
    let sessionId = body.sessionId ? String(body.sessionId) : "";

    const existing = sessionId
      ? (sqlite
          .prepare("SELECT id FROM couples_talk_sessions WHERE id = ? AND space_id = ?")
          .get(sessionId, spaceId) as { id: string } | undefined)
      : undefined;

    if (!existing) {
      sessionId = crypto.randomUUID();
      const shortTitle =
        userText.replace(/\s+/g, " ").slice(0, 48) +
        (userText.length > 48 ? "..." : "");
      sqlite
        .prepare(
          `
          INSERT INTO couples_talk_sessions (id, space_id, title, mode, include_context, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `
        )
        .run(sessionId, spaceId, shortTitle, mode, includeContext ? 1 : 0, now, now);
    } else {
      sqlite
        .prepare(
          "UPDATE couples_talk_sessions SET mode = ?, include_context = ?, updated_at = ? WHERE id = ?"
        )
        .run(mode, includeContext ? 1 : 0, now, sessionId);
    }

    const userMsgId = crypto.randomUUID();
    sqlite
      .prepare(
        `
        INSERT INTO couples_talk_messages (id, session_id, role, speaker, content, created_at)
        VALUES (?, ?, 'user', ?, ?, ?)
      `
      )
      .run(userMsgId, sessionId, speaker, userText, now);

    const speakerTag = (sp: PartnerSpeaker) =>
      sp === "partner_a" ? me : sp === "partner_b" ? partner : "Together";

    const history = listCouplesTalkMessagesDb(sessionId).slice(-18);
    const ollamaMessages = [
      { role: "system", content: buildCouplesSystemPrompt(mode, includeContext, spaceId, sessionId) },
      ...history.map((m) => ({
        role: m.role,
        content: m.role === "user" ? `[${speakerTag(m.speaker)}]: ${m.content}` : m.content,
      })),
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
          temperature: 0.55,
          num_ctx: 4096,
        },
      }),
    });

    if (!ollamaRes.ok || !ollamaRes.body) {
      return NextResponse.json(
        { error: "Local Ollama could not start a response." },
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

        sendEvent({ type: "meta", sessionId, userMessageId: userMsgId });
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
                const parsed = JSON.parse(trimmed) as { message?: { content?: string } };
                const token = parsed.message?.content || "";
                if (token) {
                  const cleanToken = token.replace(/—/g, " - ");
                  fullReply += cleanToken;
                  sendEvent({ type: "delta", text: cleanToken });
                }
              } catch {
                // ignore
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
                INSERT INTO couples_talk_messages (id, session_id, role, speaker, content, created_at)
                VALUES (?, ?, 'assistant', 'together', ?, ?)
              `
              )
              .run(assistantId, sessionId, finalContent, finishedAt);
            sqlite
              .prepare("UPDATE couples_talk_sessions SET updated_at = ? WHERE id = ?")
              .run(finishedAt, sessionId);
          }

          sendEvent({
            type: "done",
            sessionId,
            assistantMessageId: assistantId,
            sessions: listCouplesTalkSessionsDb(spaceId),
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
      { error: err instanceof Error ? err.message : "Couples talk failed" },
      { status: 500 }
    );
  }
}
