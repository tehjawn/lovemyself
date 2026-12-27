"use client";

import React, { useMemo } from "react";
import { GlossaryTerm } from "@/components/TermTooltip";

interface PhraseMapping {
  phrase: string;
  conceptId: string;
}

/**
 * Natural everyday phrases that map cleanly to Appendix dictionary concepts.
 * Sorted longest-first before compiling into a single whole-word regex.
 */
const GLOSSARY_PHRASES: PhraseMapping[] = [
  { phrase: "window of tolerance", conceptId: "window_of_tolerance" },
  { phrase: "nervous system reset", conceptId: "nervous_system_reset" },
  { phrase: "emotional granularity", conceptId: "emotional_granularity" },
  { phrase: "emotional regulation", conceptId: "emotional_regulation" },
  { phrase: "emotional reasoning", conceptId: "emotional_reasoning" },
  { phrase: "emotional flooding", conceptId: "flooding" },
  { phrase: "emotional maturity", conceptId: "emotional_maturity" },
  { phrase: "emotional space", conceptId: "emotional_space" },
  { phrase: "self-differentiation", conceptId: "differentiation" },
  { phrase: "self-compassion", conceptId: "self_compassion" },
  { phrase: "distress tolerance", conceptId: "distress_tolerance" },
  { phrase: "protective parts", conceptId: "protective_parts" },
  { phrase: "protective part", conceptId: "protective_parts" },
  { phrase: "pursue-withdraw", conceptId: "pursue_withdraw" },
  { phrase: "pursue/withdraw", conceptId: "pursue_withdraw" },
  { phrase: "earned security", conceptId: "earned_security" },
  { phrase: "active listening", conceptId: "active_listening" },
  { phrase: "affect labeling", conceptId: "affect_labeling" },
  { phrase: "people-pleasing", conceptId: "people_pleasing" },
  { phrase: "support groups", conceptId: "support_group" },
  { phrase: "support group", conceptId: "support_group" },
  { phrase: "support circle", conceptId: "support_circle" },
  { phrase: "sliding scale", conceptId: "sliding_scale" },
  { phrase: "co-regulation", conceptId: "co_regulation" },
  { phrase: "co-regulate", conceptId: "co_regulation" },
  { phrase: "soft start-up", conceptId: "soft_startup" },
  { phrase: "soft startup", conceptId: "soft_startup" },
  { phrase: "mind-reading", conceptId: "mind_reading" },
  { phrase: "mind reading", conceptId: "mind_reading" },
  { phrase: "repair bids", conceptId: "repair_bid" },
  { phrase: "repair bid", conceptId: "repair_bid" },
  { phrase: "soft spots", conceptId: "triggers_soft_spots" },
  { phrase: "soft spot", conceptId: "triggers_soft_spots" },
  { phrase: "vulnerability", conceptId: "vulnerability" },
  { phrase: "vulnerable", conceptId: "vulnerability" },
  { phrase: "differentiation", conceptId: "differentiation" },
  { phrase: "accountability", conceptId: "accountability_vs_shame" },
  { phrase: "boundaries", conceptId: "boundaries_vs_control" },
  { phrase: "boundary", conceptId: "boundaries_vs_control" },
  { phrase: "rumination", conceptId: "rumination" },
  { phrase: "ruminating", conceptId: "rumination" },
  { phrase: "grounding", conceptId: "grounding" },
  { phrase: "flooding", conceptId: "flooding" },
  { phrase: "fawning", conceptId: "people_pleasing" },
];

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const PHRASE_TO_ID = new Map<string, string>();
const SORTED_PHRASES = [...GLOSSARY_PHRASES].sort(
  (a, b) => b.phrase.length - a.phrase.length
);
for (const entry of SORTED_PHRASES) {
  PHRASE_TO_ID.set(entry.phrase.toLowerCase(), entry.conceptId);
}

const GLOSSARY_REGEX = new RegExp(
  `\\b(${SORTED_PHRASES.map((p) => escapeRegex(p.phrase)).join("|")})\\b`,
  "gi"
);

/**
 * Renders prose with subtle dotted-underline Appendix tooltips for emotional maturity terms.
 * Restraint rules: at most 1 tooltip per concept and at most `maxTooltips` per message
 * so responses stay calm and effortless to read.
 */
export const GlossaryRichText = React.memo(function GlossaryRichText({
  text,
  maxTooltips = 4,
}: {
  text: string;
  maxTooltips?: number;
}) {
  const nodes = useMemo(() => {
    if (!text) return text;
    GLOSSARY_REGEX.lastIndex = 0;

    const result: React.ReactNode[] = [];
    const seenConcepts = new Set<string>();
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = GLOSSARY_REGEX.exec(text)) !== null) {
      if (seenConcepts.size >= maxTooltips) break;
      const matchedText = match[0];
      const conceptId = PHRASE_TO_ID.get(matchedText.toLowerCase());
      if (!conceptId || seenConcepts.has(conceptId)) continue;

      if (match.index > lastIndex) {
        result.push(text.slice(lastIndex, match.index));
      }

      seenConcepts.add(conceptId);
      result.push(
        <GlossaryTerm
          key={`${conceptId}-${match.index}`}
          id={conceptId}
          className="decoration-zinc-500/60 hover:decoration-emerald-300/80"
        >
          {matchedText}
        </GlossaryTerm>
      );
      lastIndex = match.index + matchedText.length;
    }

    if (result.length === 0) return text;
    if (lastIndex < text.length) {
      result.push(text.slice(lastIndex));
    }
    return result;
  }, [text, maxTooltips]);

  return <>{nodes}</>;
});
