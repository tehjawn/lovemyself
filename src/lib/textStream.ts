/**
 * Extracts completed sentences from a growing LLM text buffer for low-latency
 * streaming TTS, leaving any incomplete trailing clause in `rest`.
 */
export function popReadySentences(buffer: string): {
  sentences: string[];
  rest: string;
} {
  const sentences: string[] = [];
  let remaining = buffer;
  const sentenceRegex = /^([\s\S]*?[.!?](?:["')\]]+)?)(?:\s+|\n+)/;

  while (true) {
    const match = remaining.match(sentenceRegex);
    if (!match) break;
    const candidate = match[1].trim();
    const after = remaining.slice(match[0].length);
    if (candidate.length < 18 && after.length < 60) break;
    if (candidate) sentences.push(candidate);
    remaining = after;
  }

  return { sentences, rest: remaining };
}

/**
 * Extracts complete display segments (full sentences or paragraph breaks) from
 * a growing LLM buffer while preserving exact whitespace/newlines between them.
 * Optionally falls back to a natural clause break (comma/semicolon/colon/hyphen)
 * if a single sentence has been buffering for too long without ending.
 */
export function popDisplaySegments(
  buffer: string,
  options?: { allowClauseFallback?: boolean }
): {
  segments: string[];
  rest: string;
} {
  const segments: string[] = [];
  let remaining = buffer;

  // Match either a complete sentence followed by whitespace/newline, OR a paragraph break
  const completeRegex = /^([\s\S]*?(?:[.!?](?:["')\]]+)?(?:\s+|\n+)|\n{2,}))/;

  while (true) {
    const match = remaining.match(completeRegex);
    if (!match) break;
    const full = match[1];
    const trimmed = full.trim();
    const after = remaining.slice(full.length);

    // Avoid splitting tiny abbreviations/initials unless enough text follows
    if (trimmed.length < 12 && after.length < 28 && !full.includes("\n")) {
      break;
    }

    segments.push(full);
    remaining = after;
  }

  // Gentle safety valve: if a very long sentence stalls without punctuation,
  // release up to the latest natural clause boundary so the UI never feels frozen.
  if (
    segments.length === 0 &&
    options?.allowClauseFallback &&
    remaining.length >= 48
  ) {
    const clauseMatches = [...remaining.matchAll(/(?:,|;|:|\s-\s)\s+/g)];
    if (clauseMatches.length > 0) {
      const last = clauseMatches[clauseMatches.length - 1];
      const cutIdx = (last.index ?? 0) + last[0].length;
      if (cutIdx >= 24) {
        segments.push(remaining.slice(0, cutIdx));
        remaining = remaining.slice(cutIdx);
      }
    }
  }

  return { segments, rest: remaining };
}
