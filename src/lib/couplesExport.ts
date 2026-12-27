import type {
  CouplesDataBundle,
  CouplesSpaceRecord,
} from "@/modules/couples/types";

export function formatCouplesSpaceExport(
  bundle: CouplesDataBundle,
  space: CouplesSpaceRecord | null | undefined,
  format: "json" | "markdown"
): { filename: string; mime: string; content: string } {
  const me = bundle.profile.myName?.trim() || "Partner A";
  const partner = (space?.partnerName || bundle.profile.partnerName || "").trim() || "Partner B";
  const pairTitle = `${me} & ${partner}`;
  const slug = partner
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "chapter";
  const stamp = new Date().toISOString().slice(0, 10);

  if (format === "json") {
    return {
      filename: `loveourselves-${slug}-${stamp}.json`,
      mime: "application/json;charset=utf-8",
      content: JSON.stringify(
        {
          app: "LoveOurselves",
          exportedAt: new Date().toISOString(),
          space: space ?? {
            id: bundle.spaceId || "default",
            partnerName: bundle.profile.partnerName || "",
            label: "",
            status: "active",
            createdAt: new Date().toISOString(),
            archivedAt: null,
            updatedAt: new Date().toISOString(),
          },
          myName: bundle.profile.myName || "",
          pulses: bundle.pulses,
          assessments: bundle.assessments,
          appreciations: bundle.appreciations,
          loops: bundle.loops,
          practiceSessions: bundle.practiceSessions,
          passReveals: bundle.passReveals,
        },
        null,
        2
      ),
    };
  }

  const speakerName = (speaker: string) => {
    if (speaker === "partner_a") return me;
    if (speaker === "partner_b") return partner;
    return "Together";
  };

  const lines: string[] = [
    `# LoveOurselves - ${pairTitle}`,
    `Exported: ${new Date().toISOString()}`,
  ];
  if (space?.label) {
    lines.push(`Label: ${space.label}`);
  }
  if (space?.status === "archived" && space.archivedAt) {
    lines.push(`Chapter status: Archived (${space.archivedAt.slice(0, 10)})`);
  }
  lines.push("");

  lines.push(`## Our Loops (${bundle.loops.length})`);
  if (bundle.loops.length === 0) {
    lines.push("_No loops recorded._");
  } else {
    for (const l of bundle.loops) {
      lines.push(`### ${l.title} (${l.stage})`);
      if (l.pauseSignal) lines.push(`- **Pause signal:** ${l.pauseSignal}`);
      if (l.partnerAFeels) lines.push(`- **${me} feels:** ${l.partnerAFeels}`);
      if (l.partnerBFeels) lines.push(`- **${partner} feels:** ${l.partnerBFeels}`);
      if (l.repairRitual) lines.push(`- **Repair ritual:** ${l.repairRitual}`);
      lines.push(`- Came up ${l.cameUpCount}x · Repaired ${l.repairedCount}x`);
      lines.push("");
    }
  }
  lines.push("");

  lines.push(`## Appreciations (${bundle.appreciations.length})`);
  if (bundle.appreciations.length === 0) {
    lines.push("_No appreciations recorded._");
  } else {
    for (const a of bundle.appreciations) {
      lines.push(
        `- **${a.entryDate}** (${speakerName(a.author)}): ${a.title}${a.note ? ` - ${a.note}` : ""}`
      );
    }
  }
  lines.push("");

  lines.push(`## Pass & Reveal (${bundle.passReveals.length})`);
  if (bundle.passReveals.length === 0) {
    lines.push("_No Pass & Reveal prompts saved._");
  } else {
    for (const r of bundle.passReveals) {
      lines.push(`### ${r.entryDate} - "${r.promptText}"`);
      lines.push(`- **${me}:** ${r.partnerAAnswer}`);
      lines.push(`- **${partner}:** ${r.partnerBAnswer}`);
      lines.push("");
    }
  }
  lines.push("");

  lines.push(`## Together Pulses (${bundle.pulses.length})`);
  if (bundle.pulses.length === 0) {
    lines.push("_No pulses logged._");
  } else {
    for (const p of bundle.pulses) {
      const notes = [
        p.gratitudeNote ? `Appreciated: ${p.gratitudeNote}` : "",
        p.needNote ? `Need: ${p.needNote}` : "",
      ]
        .filter(Boolean)
        .join(" | ");
      lines.push(
        `- **${p.entryDate}** (${speakerName(p.speaker)}) - Connection ${p.connectionScore}/5${
          p.tags.length ? ` [${p.tags.join(", ")}]` : ""
        }${notes ? ` - ${notes}` : ""}`
      );
    }
  }
  lines.push("");

  lines.push(`## Couples Deep Reflections (${bundle.assessments.length})`);
  if (bundle.assessments.length === 0) {
    lines.push("_No self-checks recorded._");
  } else {
    for (const a of bundle.assessments) {
      lines.push(
        `- **${a.createdAt.slice(0, 10)}** (${speakerName(a.speaker)}): ${a.overallScore}% - ${a.archetypeName}`
      );
    }
  }
  lines.push("");

  lines.push(`## Repair Practice (${bundle.practiceSessions.length})`);
  if (bundle.practiceSessions.length === 0) {
    lines.push("_No practice sessions recorded._");
  } else {
    for (const pr of bundle.practiceSessions) {
      lines.push(
        `- **${pr.createdAt.slice(0, 10)}**: ${pr.scenarioTitle} (${pr.score}%)${
          pr.feeling ? ` · Felt: ${pr.feeling}` : ""
        }`
      );
    }
  }

  return {
    filename: `loveourselves-${slug}-${stamp}.md`,
    mime: "text/markdown;charset=utf-8",
    content: lines.join("\n"),
  };
}
