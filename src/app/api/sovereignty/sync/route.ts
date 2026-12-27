import { NextResponse } from "next/server";
import { getSqlite } from "@/db";
import {
  ensureCouplesTables,
  getCouplesProfileDb,
  getCouplesSettingsDb,
  listAllCouplesSpacesForSyncDb,
  listCouplesBundleDb,
  saveCouplesProfileDb,
} from "@/lib/couplesDb";
import { listCheckIns } from "@/lib/repo";
import { listSoftSpots } from "@/lib/softSpotsDb";
import type { SyncMergeCounts, SyncPayload } from "@/lib/encryptedSync";
import type { AssessmentAttempt, DimensionId, LikertValue } from "@/modules/assessment/types";
import type { PracticeFeeling, PracticeSessionRecord } from "@/modules/practice/types";
import type { EpiphanyRecord, EpiphanyThemeId, SmallWinRecord } from "@/types/mirror";

export const dynamic = "force-dynamic";

function safeParse<T>(raw: unknown, fallback: T): T {
  try {
    return JSON.parse(String(raw || "")) as T;
  } catch {
    return fallback;
  }
}

export async function GET() {
  try {
    const sqlite = getSqlite();
    ensureCouplesTables();

    const checkIns = listCheckIns({ limit: 500 });
    const patterns = listSoftSpots();

    const assessmentRows = sqlite
      .prepare("SELECT * FROM maturity_assessments ORDER BY created_at DESC LIMIT 100")
      .all() as Record<string, unknown>[];
    const assessments: AssessmentAttempt[] = assessmentRows.map((r) => ({
      id: String(r.id),
      createdAt: String(r.created_at),
      overallScore: Number(r.overall_score) || 0,
      dimensionScores: safeParse<Record<DimensionId, number>>(
        r.dimension_scores_json,
        {} as Record<DimensionId, number>
      ),
      answers: safeParse<Record<number, LikertValue>>(
        r.answers_json,
        {} as Record<number, LikertValue>
      ),
      archetypeName: String(r.archetype_name || ""),
    }));

    const winRows = sqlite
      .prepare("SELECT * FROM small_wins ORDER BY pinned DESC, win_date DESC, created_at DESC LIMIT 200")
      .all() as Record<string, unknown>[];
    const wins: SmallWinRecord[] = winRows.map((r) => ({
      id: String(r.id),
      title: String(r.title),
      note: String(r.note || ""),
      sticker: (String(r.sticker || "daisy") as SmallWinRecord["sticker"]) || "daisy",
      winDate: String(r.win_date),
      pinned: Number(r.pinned) === 1,
      createdAt: String(r.created_at),
    }));

    const epiphanyRows = sqlite
      .prepare(
        "SELECT * FROM epiphanies ORDER BY pinned DESC, entry_date DESC, created_at DESC LIMIT 500"
      )
      .all() as Record<string, unknown>[];
    const epiphanies: EpiphanyRecord[] = epiphanyRows.map((r) => ({
      id: String(r.id),
      insight: String(r.insight),
      context: String(r.context || ""),
      theme: (String(r.theme || "perspective") as EpiphanyThemeId) || "perspective",
      sourceAuthor: r.source_author ? String(r.source_author) : null,
      sourceLibraryId: r.source_library_id ? String(r.source_library_id) : null,
      entryDate: String(r.entry_date),
      pinned: Number(r.pinned) === 1,
      createdAt: String(r.created_at),
    }));

    const practiceRows = sqlite
      .prepare("SELECT * FROM practice_sessions ORDER BY created_at DESC LIMIT 120")
      .all() as Record<string, unknown>[];
    const practiceSessions: PracticeSessionRecord[] = practiceRows.map((r) => ({
      id: String(r.id),
      scenarioId: String(r.scenario_id),
      scenarioTitle: String(r.scenario_title),
      dimension: String(r.dimension) as DimensionId,
      score: Number(r.score) || 0,
      groundedChoices: Number(r.grounded_choices) || 0,
      totalSteps: Number(r.total_steps) || 0,
      feeling: r.feeling ? (String(r.feeling) as PracticeFeeling) : null,
      createdAt: String(r.created_at),
    }));

    const ourselves = listCouplesBundleDb();
    const ourselvesSpaces = listAllCouplesSpacesForSyncDb();
    const settings = getCouplesSettingsDb();
    const personalNames = getCouplesProfileDb();

    const payload: SyncPayload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      sourceRuntime: "local",
      personalNames,
      myself: {
        checkIns,
        assessments,
        wins,
        epiphanies,
        patterns,
        practiceSessions,
      },
      ourselves,
      ourselvesSpaces,
      ourselvesHidden: settings.ourselvesHidden,
    };

    return NextResponse.json(payload);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to prepare encrypted sync payload" },
      { status: 500 }
    );
  }
}

const MAX_SYNC_BYTES = 20 * 1024 * 1024; // 20 MB safety cap
const MAX_RECORDS_PER_TABLE = 2000;

function capArray<T>(items: T[] | undefined | null): T[] {
  return Array.isArray(items) ? items.slice(0, MAX_RECORDS_PER_TABLE) : [];
}

function capStr(val: unknown, maxLen: number): string {
  return String(val ?? "").slice(0, maxLen);
}

export async function POST(request: Request) {
  try {
    const contentLength = Number(request.headers.get("content-length") || 0);
    if (contentLength > MAX_SYNC_BYTES) {
      return NextResponse.json(
        { error: "Sync snapshot exceeds 20 MB safety limit." },
        { status: 413 }
      );
    }

    const rawBody = await request.text();
    if (Buffer.byteLength(rawBody, "utf8") > MAX_SYNC_BYTES) {
      return NextResponse.json(
        { error: "Sync snapshot exceeds 20 MB safety limit." },
        { status: 413 }
      );
    }

    const payload = JSON.parse(rawBody) as SyncPayload;
    if (!payload || payload.version !== 1 || !payload.myself) {
      return NextResponse.json({ error: "Invalid sync payload" }, { status: 400 });
    }

    const sqlite = getSqlite();
    ensureCouplesTables();

    const added: SyncMergeCounts = {
      checkIns: 0,
      assessments: 0,
      wins: 0,
      epiphanies: 0,
      patterns: 0,
      practiceSessions: 0,
      couplesPulses: 0,
      couplesAssessments: 0,
      couplesAppreciations: 0,
      couplesLoops: 0,
      couplesPassReveals: 0,
      couplesPractice: 0,
    };

    const tx = sqlite.transaction(() => {
      // Fill missing personal names without overwriting existing local ones
      if (payload.personalNames) {
        const curr = getCouplesProfileDb();
        const nextMy = curr.myName || String(payload.personalNames.myName || "").trim();
        const nextPartner =
          curr.partnerName || String(payload.personalNames.partnerName || "").trim();
        if (nextMy !== curr.myName || nextPartner !== curr.partnerName) {
          saveCouplesProfileDb({ myName: nextMy, partnerName: nextPartner });
        }
      }

      const insertCheckIn = sqlite.prepare(`
        INSERT OR IGNORE INTO check_ins (
          id, entry_date, created_at, updated_at, anxiety_score, mood_score,
          tension_map_json, trigger_text, underlying_fear, restraint_win,
          journal_text, context_tags_json, feeling_words_json, linked_marker_ids_json,
          media_path, media_type, media_duration_sec, transcript, transcript_source,
          prosody_json, is_demo
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
      `);
      const insertAnalysis = sqlite.prepare(`
        INSERT OR IGNORE INTO linguistic_analyses (
          id, check_in_id, created_at, engine, defensiveness, hedging,
          over_explaining, blame_shifting, restraint, emotional_maturity_signal,
          evidence_json, summary, suggested_markers_json, raw_response
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
      `);

      for (const c of capArray(payload.myself.checkIns)) {
        if (!c?.id) continue;
        const r = insertCheckIn.run(
          capStr(c.id, 128),
          capStr(c.entryDate, 32),
          capStr(c.createdAt, 64),
          capStr(c.updatedAt || c.createdAt, 64),
          Math.max(1, Math.min(10, Math.round(Number(c.anxietyScore ?? 5)))),
          Math.max(1, Math.min(10, Math.round(Number(c.moodScore ?? 6)))),
          JSON.stringify(c.tensionMap || []),
          capStr(c.triggerText, 4000),
          capStr(c.underlyingFear, 4000),
          capStr(c.restraintWin, 4000),
          capStr(c.journalText, 20000),
          JSON.stringify(c.contextTags || []),
          JSON.stringify(c.feelingWords || []),
          JSON.stringify(c.linkedMarkerIds || []),
          null,
          c.mediaType === "audio" || c.mediaType === "video" ? c.mediaType : null,
          c.mediaDurationSec ?? null,
          c.transcript ? capStr(c.transcript, 30000) : null,
          c.transcriptSource || "none",
          c.prosody ? JSON.stringify(c.prosody) : null
        );
        if (r.changes > 0) {
          added.checkIns++;
          if (c.analysis?.id) {
            insertAnalysis.run(
              c.analysis.id,
              c.id,
              c.analysis.createdAt || c.createdAt,
              c.analysis.engine || "synced",
              Number(c.analysis.defensiveness ?? 20),
              Number(c.analysis.hedging ?? 20),
              Number(c.analysis.overExplaining ?? 20),
              Number(c.analysis.blameShifting ?? 15),
              Number(c.analysis.restraint ?? 65),
              Number(c.analysis.emotionalMaturitySignal ?? 65),
              JSON.stringify(c.analysis.evidence || []),
              c.analysis.summary || "",
              JSON.stringify(c.analysis.suggestedMarkers || [])
            );
          }
        }
      }

      const insertAssessment = sqlite.prepare(`
        INSERT OR IGNORE INTO maturity_assessments (
          id, created_at, overall_score, dimension_scores_json, answers_json, archetype_name
        ) VALUES (?, ?, ?, ?, ?, ?)
      `);
      for (const a of capArray(payload.myself.assessments)) {
        if (!a?.id) continue;
        const r = insertAssessment.run(
          a.id,
          a.createdAt,
          Math.round(Number(a.overallScore ?? 0)),
          JSON.stringify(a.dimensionScores || {}),
          JSON.stringify(a.answers || {}),
          a.archetypeName || ""
        );
        if (r.changes > 0) added.assessments++;
      }

      const insertWin = sqlite.prepare(`
        INSERT OR IGNORE INTO small_wins (
          id, title, note, sticker, win_date, pinned, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      for (const w of capArray(payload.myself.wins)) {
        if (!w?.id) continue;
        const r = insertWin.run(
          w.id,
          w.title || "",
          w.note || "",
          w.sticker || "daisy",
          w.winDate || new Date().toISOString().slice(0, 10),
          w.pinned ? 1 : 0,
          w.createdAt || new Date().toISOString()
        );
        if (r.changes > 0) added.wins++;
      }

      const insertEpiphany = sqlite.prepare(`
        INSERT OR IGNORE INTO epiphanies (
          id, insight, context, theme, source_author, source_library_id, entry_date, pinned, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const e of capArray(payload.myself.epiphanies)) {
        if (!e?.id) continue;
        const r = insertEpiphany.run(
          capStr(e.id, 128),
          capStr(e.insight, 420),
          capStr(e.context, 800),
          capStr(e.theme || "perspective", 32),
          e.sourceAuthor ? capStr(e.sourceAuthor, 120) : null,
          e.sourceLibraryId ? capStr(e.sourceLibraryId, 64) : null,
          capStr(e.entryDate || new Date().toISOString().slice(0, 10), 32),
          e.pinned ? 1 : 0,
          capStr(e.createdAt || new Date().toISOString(), 64)
        );
        if (r.changes > 0) added.epiphanies++;
      }

      const insertPattern = sqlite.prepare(`
        INSERT OR IGNORE INTO soft_spots (
          id, title, emblem, stage, gentle_anchor, protecting, body_cues_json,
          old_reflexes_json, dimension, visited_count, handled_count,
          last_visited_at, last_handled_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const p of capArray(payload.myself.patterns)) {
        if (!p?.id) continue;
        const r = insertPattern.run(
          p.id,
          p.title || "",
          p.emblem || "pebble",
          p.stage || "tender",
          p.gentleAnchor || "",
          p.protecting || "",
          JSON.stringify(p.bodyCues || []),
          JSON.stringify(p.oldReflexes || []),
          p.dimension || null,
          Number(p.visitedCount || 0),
          Number(p.handledCount || 0),
          p.lastVisitedAt || null,
          p.lastHandledAt || null,
          p.createdAt || new Date().toISOString(),
          p.updatedAt || new Date().toISOString()
        );
        if (r.changes > 0) added.patterns++;
      }

      const insertPractice = sqlite.prepare(`
        INSERT OR IGNORE INTO practice_sessions (
          id, scenario_id, scenario_title, dimension, score, grounded_choices, total_steps, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const s of capArray(payload.myself.practiceSessions)) {
        if (!s?.id) continue;
        const r = insertPractice.run(
          s.id,
          s.scenarioId || "",
          s.scenarioTitle || "",
          s.dimension || "ownership",
          Number(s.score || 0),
          Number(s.groundedChoices || 0),
          Number(s.totalSteps || 0),
          s.createdAt || new Date().toISOString()
        );
        if (r.changes > 0) added.practiceSessions++;
      }

      // LoveOurselves non-destructive merge (supports both multi-space and legacy v1 payloads)
      const insSpace = sqlite.prepare(`
        INSERT OR IGNORE INTO couples_spaces (
          id, partner_name, label, status, created_at, archived_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      const insPulse = sqlite.prepare(`
        INSERT OR IGNORE INTO couples_pulses (
          id, space_id, entry_date, created_at, speaker, connection_score, tags_json,
          gratitude_note, need_note, loop_ids_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const insAssess = sqlite.prepare(`
        INSERT OR IGNORE INTO couples_assessments (
          id, space_id, created_at, speaker, overall_score, pillar_scores_json, answers_json, archetype_name
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const insApp = sqlite.prepare(`
        INSERT OR IGNORE INTO couples_appreciations (
          id, space_id, author, title, note, sticker, entry_date, pinned, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const insLoop = sqlite.prepare(`
        INSERT OR IGNORE INTO couples_loops (
          id, space_id, title, emblem, stage, pause_signal, partner_a_feels, partner_b_feels,
          repair_ritual, pillar, came_up_count, repaired_count, last_repaired_at,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const insRev = sqlite.prepare(`
        INSERT OR IGNORE INTO couples_pass_reveals (
          id, space_id, entry_date, prompt_id, prompt_text, partner_a_answer, partner_b_answer, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const insPrac = sqlite.prepare(`
        INSERT OR IGNORE INTO couples_practice (
          id, space_id, scenario_id, scenario_title, pillar, score, feeling, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const mergeSpaceSlice = (
        spaceId: string,
        slice: {
          pulses?: typeof payload.ourselves.pulses;
          assessments?: typeof payload.ourselves.assessments;
          appreciations?: typeof payload.ourselves.appreciations;
          loops?: typeof payload.ourselves.loops;
          passReveals?: typeof payload.ourselves.passReveals;
          practiceSessions?: typeof payload.ourselves.practiceSessions;
        }
      ) => {
        for (const p of capArray(slice.pulses)) {
          if (!p?.id) continue;
          const r = insPulse.run(
            p.id,
            spaceId,
            p.entryDate,
            p.createdAt,
            p.speaker || "together",
            Number(p.connectionScore ?? 3),
            JSON.stringify(p.tags || []),
            p.gratitudeNote || "",
            p.needNote || "",
            JSON.stringify(p.loopIds || [])
          );
          if (r.changes > 0) added.couplesPulses++;
        }

        for (const a of capArray(slice.assessments)) {
          if (!a?.id) continue;
          const r = insAssess.run(
            a.id,
            spaceId,
            a.createdAt,
            a.speaker || "together",
            Number(a.overallScore ?? 0),
            JSON.stringify(a.pillarScores || {}),
            JSON.stringify(a.answers || {}),
            a.archetypeName || ""
          );
          if (r.changes > 0) added.couplesAssessments++;
        }

        for (const a of capArray(slice.appreciations)) {
          if (!a?.id) continue;
          const r = insApp.run(
            a.id,
            spaceId,
            a.author || "together",
            a.title || "",
            a.note || "",
            a.sticker || "daisy",
            a.entryDate,
            a.pinned ? 1 : 0,
            a.createdAt
          );
          if (r.changes > 0) added.couplesAppreciations++;
        }

        for (const l of capArray(slice.loops)) {
          if (!l?.id) continue;
          const r = insLoop.run(
            l.id,
            spaceId,
            l.title || "",
            l.emblem || "pebble",
            l.stage || "active",
            l.pauseSignal || "",
            l.partnerAFeels || "",
            l.partnerBFeels || "",
            l.repairRitual || "",
            l.pillar || null,
            Number(l.cameUpCount || 0),
            Number(l.repairedCount || 0),
            l.lastRepairedAt || null,
            l.createdAt,
            l.updatedAt || l.createdAt
          );
          if (r.changes > 0) added.couplesLoops++;
        }

        for (const rev of capArray(slice.passReveals)) {
          if (!rev?.id) continue;
          const r = insRev.run(
            rev.id,
            spaceId,
            rev.entryDate,
            rev.promptId || "custom",
            rev.promptText || "",
            rev.partnerAAnswer || "",
            rev.partnerBAnswer || "",
            rev.createdAt
          );
          if (r.changes > 0) added.couplesPassReveals++;
        }

        for (const pr of capArray(slice.practiceSessions)) {
          if (!pr?.id) continue;
          const r = insPrac.run(
            pr.id,
            spaceId,
            pr.scenarioId || "",
            pr.scenarioTitle || "",
            pr.pillar || "repair",
            Number(pr.score || 0),
            pr.feeling || null,
            pr.createdAt
          );
          if (r.changes > 0) added.couplesPractice++;
        }
      };

      if (Array.isArray(payload.ourselvesSpaces) && payload.ourselvesSpaces.length > 0) {
        const now = new Date().toISOString();
        for (const spBundle of payload.ourselvesSpaces.slice(0, 50)) {
          if (!spBundle?.space?.id) continue;
          const sp = spBundle.space;
          insSpace.run(
            capStr(sp.id, 128),
            capStr(sp.partnerName, 32),
            capStr(sp.label, 32),
            sp.status === "archived" ? "archived" : "active",
            capStr(sp.createdAt || now, 64),
            sp.archivedAt ? capStr(sp.archivedAt, 64) : null,
            capStr(sp.updatedAt || now, 64)
          );
          mergeSpaceSlice(sp.id, spBundle);
        }
      } else if (payload.ourselves) {
        const targetSpaceId = payload.ourselves.spaceId || "default";
        mergeSpaceSlice(targetSpaceId, payload.ourselves);
      }
    });

    tx();
    return NextResponse.json({ merged: true, added });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Merge failed" },
      { status: 500 }
    );
  }
}
