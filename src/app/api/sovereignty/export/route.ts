import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { ensureDataDirectories } from "@/db";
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

    if (format === "markdown") {
      const lines: string[] = [
        `# Mirror — Local Psyche & Emotional Maturity Export`,
        `Exported: ${new Date().toISOString()}`,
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
          `### ${r.periodType.toUpperCase()} (${r.startDate} to ${r.endDate}) — ${r.engine}`,
          `**${r.headline}**`,
          ``,
          r.markdownReport,
          ``,
        ]),
        `## Daily Check-Ins (${checkIns.length})`,
        ...checkIns.flatMap((c) => [
          `### ${c.entryDate} — Anxiety ${c.anxietyScore}/10 · Groundedness ${c.moodScore}/10`,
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
      const filename = `mirror-export-${stamp}.md`;
      fs.writeFileSync(path.join(paths.exportsDir, filename), md, { mode: 0o600 });

      return new NextResponse(md, {
        status: 200,
        headers: {
          "Content-Type": "text/markdown; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
        },
      });
    }

    const bundle = {
      app: "Mirror",
      exportedAt: new Date().toISOString(),
      schemaVersion: 1,
      markers,
      markerHistory,
      checkIns,
      biometrics,
      reviews,
    };

    const json = JSON.stringify(bundle, null, 2);
    const filename = `mirror-backup-${stamp}.json`;
    fs.writeFileSync(path.join(paths.exportsDir, filename), json, { mode: 0o600 });

    return new NextResponse(json, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Export failed" },
      { status: 500 }
    );
  }
}
