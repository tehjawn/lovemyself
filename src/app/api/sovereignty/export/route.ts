import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { ensureDataDirectories, getSqlite } from "@/db";
import {
  listBiometrics,
  listCheckIns,
  listMarkerHistory,
  listMarkers,
  listPatternReviews,
} from "@/lib/repo";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const format = searchParams.get("format") === "markdown" ? "markdown" : "json";
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    const paths = ensureDataDirectories();

    const markers = listMarkers();
    const markerHistory = listMarkerHistory();
    const checkIns = listCheckIns({ limit: 1000 });
    const biometrics = listBiometrics(1000);
    const reviews = listPatternReviews();
    let wins: { title: string; note: string; sticker: string; winDate: string; pinned: boolean }[] = [];
    try {
      const rows = getSqlite()
        .prepare("SELECT title, note, sticker, win_date, pinned FROM small_wins ORDER BY pinned DESC, win_date DESC")
        .all() as Record<string, unknown>[];
      wins = rows.map((r) => ({
        title: String(r.title),
        note: String(r.note || ""),
        sticker: String(r.sticker || "daisy"),
        winDate: String(r.win_date),
        pinned: Number(r.pinned) === 1,
      }));
    } catch {
      // ignore if table not created yet
    }

    let softSpots: {
      title: string;
      stage: string;
      gentleAnchor: string;
      protecting: string;
      visitedCount: number;
      handledCount: number;
    }[] = [];
    try {
      const rows = getSqlite()
        .prepare(
          "SELECT title, stage, gentle_anchor, protecting, visited_count, handled_count FROM soft_spots ORDER BY updated_at DESC"
        )
        .all() as Record<string, unknown>[];
      softSpots = rows.map((r) => ({
        title: String(r.title),
        stage: String(r.stage || "tender"),
        gentleAnchor: String(r.gentle_anchor || ""),
        protecting: String(r.protecting || ""),
        visitedCount: Number(r.visited_count) || 0,
        handledCount: Number(r.handled_count) || 0,
      }));
    } catch {
      // ignore if table not created yet
    }

    let epiphanies: {
      insight: string;
      context: string;
      theme: string;
      sourceAuthor: string | null;
      entryDate: string;
      pinned: boolean;
    }[] = [];
    try {
      const rows = getSqlite()
        .prepare(
          "SELECT insight, context, theme, source_author, entry_date, pinned FROM epiphanies ORDER BY pinned DESC, entry_date DESC"
        )
        .all() as Record<string, unknown>[];
      epiphanies = rows.map((r) => ({
        insight: String(r.insight),
        context: String(r.context || ""),
        theme: String(r.theme || "perspective"),
        sourceAuthor: r.source_author ? String(r.source_author) : null,
        entryDate: String(r.entry_date),
        pinned: Number(r.pinned) === 1,
      }));
    } catch {
      // ignore if table not created yet
    }

    if (format === "markdown") {
      const lines: string[] = [
        `# LoveMyself - Local Psyche & Emotional Maturity Export`,
        `Exported: ${new Date().toISOString()}`,
        ``,
        `## My Epiphanies (${epiphanies.length})`,
        ...epiphanies.map(
          (e) =>
            `- **${e.entryDate}** - ${e.insight}${e.sourceAuthor ? ` (${e.sourceAuthor})` : ""}${e.context ? ` _(${e.context})_` : ""}`
        ),
        ``,
        `## My Small Wins (${wins.length})`,
        ...wins.map(
          (w) => `- **${w.winDate}** - ${w.title}${w.note ? ` _(${w.note})_` : ""}`
        ),
        ``,
        `## Patterns (${softSpots.length})`,
        ...softSpots.map(
          (s) =>
            `- **${s.title}** [${s.stage}]${s.gentleAnchor ? ` - What helps: ${s.gentleAnchor}` : ""}${s.protecting ? ` _(${s.protecting})_` : ""}`
        ),
        ``,
        `## 20 Signs of Emotional Maturity`,
        `| # | Sign | Status | Quick Takeaway |`,
        `|---|------|--------|----------------|`,
        ...markers.map(
          (m) => `| ${m.number} | ${m.sign} | ${m.status.toUpperCase()} | ${m.takeaway} |`
        ),
        ``,
        `## Pattern Reviews (${reviews.length})`,
        ...reviews.flatMap((r) => [
          `### ${r.periodType.toUpperCase()} (${r.startDate} to ${r.endDate}) - ${r.engine}`,
          `**${r.headline}**`,
          ``,
          r.markdownReport,
          ``,
        ]),
        `## Daily Check-Ins (${checkIns.length})`,
        ...checkIns.flatMap((c) => [
          `### ${c.entryDate} - Anxiety ${c.anxietyScore}/10 · Groundedness ${c.moodScore}/10`,
          c.contextTags.length ? `Tags: ${c.contextTags.join(", ")}` : "",
          c.triggerText ? `- **Trigger:** ${c.triggerText}` : "",
          c.underlyingFear ? `- **Underlying Fear:** ${c.underlyingFear}` : "",
          c.restraintWin ? `- **Restraint Win:** ${c.restraintWin}` : "",
          c.journalText ? `\n${c.journalText}\n` : "",
          c.transcript ? `> **Transcript (${c.transcriptSource}):** ${c.transcript}\n` : "",
          c.analysis
            ? `**Linguistic Scores (${c.analysis.engine}):** Restraint ${c.analysis.restraint} | Defensiveness ${c.analysis.defensiveness} | Hedging ${c.analysis.hedging} | Over-explaining ${c.analysis.overExplaining} | Blame-shifting ${c.analysis.blameShifting}\n`
            : "",
          `---`,
        ]),
      ];

      const md = lines.filter((l) => l !== undefined).join("\n");
      const filename = `lovemyself-export-${stamp}.md`;
      fs.writeFileSync(path.join(paths.exportsDir, filename), md, { mode: 0o600 });

      return new NextResponse(md, {
        status: 200,
        headers: {
          "Content-Type": "text/markdown; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    const bundle = {
      app: "LoveMyself",
      exportedAt: new Date().toISOString(),
      schemaVersion: 1,
      markers,
      markerHistory,
      checkIns,
      biometrics,
      reviews,
      wins,
      epiphanies,
      softSpots,
    };

    const json = JSON.stringify(bundle, null, 2);
    const filename = `lovemyself-backup-${stamp}.json`;
    fs.writeFileSync(path.join(paths.exportsDir, filename), json, { mode: 0o600 });

    return new NextResponse(json, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Export failed" },
      { status: 500 }
    );
  }
}
