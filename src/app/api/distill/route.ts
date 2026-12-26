import { NextResponse } from "next/server";
import { getLocalSettings, isLocalhostUrl } from "@/lib/settings";
import {
  distillItemsHeuristically,
  type DistillClusterProposal,
  type DistillInputItem,
  type DistillKind,
} from "@/lib/distillHeuristic";

export const dynamic = "force-dynamic";

interface OllamaClusterRaw {
  sourceIds?: unknown;
  proposedText?: unknown;
  proposedSecondary?: unknown;
  category?: unknown;
  rationale?: unknown;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      kind?: DistillKind;
      items?: DistillInputItem[];
    };

    const kind: DistillKind = body.kind === "patterns" ? "patterns" : "epiphanies";
    const items = Array.isArray(body.items)
      ? body.items
          .filter((i) => i && typeof i.id === "string" && typeof i.text === "string" && i.text.trim())
          .slice(0, 40)
          .map((i) => ({
            id: String(i.id),
            text: String(i.text).trim().slice(0, 420),
            secondary: i.secondary ? String(i.secondary).trim().slice(0, 320) : undefined,
            category: i.category ? String(i.category).trim().slice(0, 48) : undefined,
            tendedCount: typeof i.tendedCount === "number" ? Math.max(0, i.tendedCount) : 0,
            pinned: Boolean(i.pinned),
          }))
      : [];

    if (items.length < 2) {
      return NextResponse.json(distillItemsHeuristically(kind, items));
    }

    const settings = getLocalSettings();
    if (!isLocalhostUrl(settings.ollamaBaseUrl)) {
      return NextResponse.json(distillItemsHeuristically(kind, items));
    }

    const itemById = new Map(items.map((i) => [i.id, i]));

    const systemPrompt =
      kind === "epiphanies"
        ? `You help a person gently distill overlapping personal epiphanies into fewer, clearer core truths.
Rules:
- Only group items that genuinely express the same or closely overlapping realization (2 to 4 items per group). Leave truly distinct items ungrouped.
- Write each proposedText in natural, warm, grounded first-person voice matching the user's own tone (max 240 chars). Never use em dashes; use hyphens or commas.
- Keep rationale to one brief, kind sentence explaining why they fit together.
- Return STRICT JSON only: {"clusters":[{"sourceIds":["id1","id2"],"proposedText":"...","proposedSecondary":"optional brief context","category":"keep best matching theme id","rationale":"..."}]}`
        : `You help a person gently consolidate overlapping emotional patterns/triggers into fewer, clearer core patterns.
Rules:
- Only group patterns that share the same underlying root or trigger loop (2 to 4 items per group). Leave distinct patterns ungrouped.
- Write each proposedText as a short, kind, plain pattern title (max 110 chars), and proposedSecondary as one calming reminder/anchor sentence (max 200 chars). Never use em dashes; use hyphens or commas.
- Keep rationale to one brief, kind sentence explaining the shared thread.
- Return STRICT JSON only: {"clusters":[{"sourceIds":["id1","id2"],"proposedText":"...","proposedSecondary":"gentle anchor sentence","category":"keep best matching dimension","rationale":"..."}]}`;

    const userPrompt = `Here are ${items.length} ${kind} to review for natural overlap:\n${JSON.stringify(
      items.map((i) => ({
        id: i.id,
        text: i.text,
        ...(i.secondary ? { note: i.secondary } : {}),
        ...(i.category ? { category: i.category } : {}),
      })),
      null,
      2
    )}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 35_000);

    try {
      const res = await fetch(`${settings.ollamaBaseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          model: settings.ollamaModel,
          stream: false,
          format: "json",
          options: { temperature: 0.35, num_ctx: 4096 },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        }),
      });
      clearTimeout(timer);

      if (!res.ok) {
        return NextResponse.json(distillItemsHeuristically(kind, items));
      }

      const data = (await res.json()) as { message?: { content?: string } };
      const content = data?.message?.content?.trim();
      if (!content) {
        return NextResponse.json(distillItemsHeuristically(kind, items));
      }

      const parsed = JSON.parse(content) as { clusters?: OllamaClusterRaw[] };
      const rawClusters = Array.isArray(parsed?.clusters) ? parsed.clusters : [];
      const usedIds = new Set<string>();
      const validClusters: DistillClusterProposal[] = [];

      for (let i = 0; i < rawClusters.length; i++) {
        const rc = rawClusters[i];
        const rawIds = Array.isArray(rc.sourceIds)
          ? rc.sourceIds.map(String).filter((id) => itemById.has(id) && !usedIds.has(id))
          : [];
        const uniqueIds = [...new Set(rawIds)];
        const proposedText = String(rc.proposedText || "")
          .replace(/\u2014/g, " - ")
          .trim()
          .slice(0, kind === "patterns" ? 160 : 380);

        if (uniqueIds.length < 2 || !proposedText) continue;

        for (const id of uniqueIds) usedIds.add(id);
        const members = uniqueIds.map((id) => itemById.get(id)!);
        const combinedTendedCount = members.reduce((s, m) => s + m.tendedCount, 0);
        const preservePinned = members.some((m) => Boolean(m.pinned));
        const fallbackCat = members.find((m) => m.category)?.category;

        validClusters.push({
          id: `ai-cluster-${i + 1}`,
          sourceIds: uniqueIds,
          proposedText,
          proposedSecondary: rc.proposedSecondary
            ? String(rc.proposedSecondary).replace(/\u2014/g, " - ").trim().slice(0, 320)
            : undefined,
          category:
            typeof rc.category === "string" && rc.category.trim()
              ? rc.category.trim()
              : fallbackCat,
          rationale: String(rc.rationale || "These share a closely related thread.")
            .replace(/\u2014/g, " - ")
            .trim()
            .slice(0, 220),
          combinedTendedCount,
          preservePinned,
        });
      }

      return NextResponse.json({
        engine: `ollama:${settings.ollamaModel}`,
        clusters: validClusters,
        untouchedCount: Math.max(0, items.length - usedIds.size),
        note:
          validClusters.length === 0
            ? "Each item already stands cleanly on its own - nothing needs merging right now."
            : undefined,
      });
    } catch {
      clearTimeout(timer);
      return NextResponse.json(distillItemsHeuristically(kind, items));
    }
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not distill items" },
      { status: 500 }
    );
  }
}
