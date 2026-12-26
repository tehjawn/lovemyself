export type DistillKind = "epiphanies" | "patterns";

export interface DistillInputItem {
  id: string;
  text: string;
  secondary?: string;
  category?: string;
  tendedCount: number;
  pinned?: boolean;
}

export interface DistillClusterProposal {
  id: string;
  sourceIds: string[];
  proposedText: string;
  proposedSecondary?: string;
  category?: string;
  rationale: string;
  combinedTendedCount: number;
  preservePinned: boolean;
}

export interface DistillResponsePayload {
  engine: string;
  clusters: DistillClusterProposal[];
  untouchedCount: number;
  note?: string;
}

const STOP_WORDS = new Set([
  "about",
  "after",
  "again",
  "against",
  "always",
  "around",
  "because",
  "before",
  "being",
  "between",
  "cannot",
  "could",
  "doesnt",
  "doing",
  "don't",
  "every",
  "feels",
  "feeling",
  "from",
  "going",
  "have",
  "having",
  "into",
  "just",
  "keep",
  "like",
  "make",
  "more",
  "much",
  "myself",
  "need",
  "never",
  "often",
  "only",
  "other",
  "over",
  "really",
  "right",
  "same",
  "should",
  "some",
  "something",
  "still",
  "that",
  "their",
  "them",
  "then",
  "there",
  "these",
  "they",
  "thing",
  "things",
  "think",
  "this",
  "through",
  "time",
  "want",
  "what",
  "when",
  "where",
  "which",
  "while",
  "will",
  "with",
  "without",
  "would",
  "your",
  "yourself",
]);

function tokenize(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 4 && !STOP_WORDS.has(w))
    .map((w) => (w.endsWith("ing") && w.length > 6 ? w.slice(0, -3) : w.endsWith("s") && w.length > 5 ? w.slice(0, -1) : w));
  return new Set(words);
}

function similarity(a: DistillInputItem, b: DistillInputItem): number {
  const ta = tokenize(`${a.text} ${a.secondary || ""}`);
  const tb = tokenize(`${b.text} ${b.secondary || ""}`);
  let overlap = 0;
  for (const w of ta) {
    if (tb.has(w)) overlap++;
  }
  const union = ta.size + tb.size - overlap;
  const jaccard = union > 0 ? overlap / union : 0;
  const sameCategoryBonus =
    a.category && b.category && a.category === b.category ? 0.14 : 0;
  return jaccard + sameCategoryBonus;
}

/**
 * Deterministic, 100% offline browser/server fallback for distilling overlapping
 * epiphanies or patterns when local Ollama is unavailable (or in Hosted Web Mode).
 */
export function distillItemsHeuristically(
  kind: DistillKind,
  items: DistillInputItem[]
): DistillResponsePayload {
  if (items.length < 2) {
    return {
      engine: "local-grouping",
      clusters: [],
      untouchedCount: items.length,
      note: "Add a few more items before distilling.",
    };
  }

  const assigned = new Set<string>();
  const rawGroups: DistillInputItem[][] = [];

  for (let i = 0; i < items.length; i++) {
    const seed = items[i];
    if (assigned.has(seed.id)) continue;

    const group: DistillInputItem[] = [seed];
    for (let j = i + 1; j < items.length; j++) {
      const candidate = items[j];
      if (assigned.has(candidate.id)) continue;
      if (similarity(seed, candidate) >= 0.24 && group.length < 4) {
        group.push(candidate);
      }
    }

    if (group.length >= 2) {
      for (const m of group) assigned.add(m.id);
      rawGroups.push(group);
    }
  }

  // Secondary pass: group remaining items that share the exact same theme/category (if 2+)
  const byCategory = new Map<string, DistillInputItem[]>();
  for (const item of items) {
    if (assigned.has(item.id) || !item.category) continue;
    const list = byCategory.get(item.category) || [];
    list.push(item);
    byCategory.set(item.category, list);
  }
  for (const list of byCategory.values()) {
    if (list.length >= 2) {
      const slice = list.slice(0, 4);
      for (const m of slice) assigned.add(m.id);
      rawGroups.push(slice);
    }
  }

  const clusters: DistillClusterProposal[] = rawGroups.map((group, idx) => {
    // Pick the clearest / most-tended item as the anchor phrasing for the user to refine
    const sorted = [...group].sort(
      (a, b) =>
        (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) ||
        b.tendedCount - a.tendedCount ||
        a.text.length - b.text.length
    );
    const primary = sorted[0];
    const combinedTendedCount = group.reduce((s, x) => s + (x.tendedCount || 0), 0);
    const preservePinned = group.some((x) => Boolean(x.pinned));

    const mergedSecondary = group
      .map((g) => (g.secondary || "").trim())
      .filter(Boolean)
      .slice(0, 2)
      .join(" / ");

    const proposedText =
      kind === "epiphanies"
        ? primary.text
        : primary.text;

    const rationale =
      group.every((g) => g.category && g.category === primary.category)
        ? `These ${group.length} share the same theme and closely related ideas - edit the combined phrasing below to make it yours.`
        : `These ${group.length} orbit a similar core idea - refine the combined wording below if it feels cleaner as one.`;

    return {
      id: `cluster-${idx + 1}`,
      sourceIds: group.map((g) => g.id),
      proposedText,
      proposedSecondary: mergedSecondary || undefined,
      category: primary.category,
      rationale,
      combinedTendedCount,
      preservePinned,
    };
  });

  const mergedCount = clusters.reduce((s, c) => s + c.sourceIds.length, 0);
  return {
    engine: "local-grouping",
    clusters,
    untouchedCount: Math.max(0, items.length - mergedCount),
    note:
      clusters.length === 0
        ? "Each of your items already feels distinct - nothing needs merging right now."
        : undefined,
  };
}
