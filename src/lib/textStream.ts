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
