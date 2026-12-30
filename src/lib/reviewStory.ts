import {
  BODY_REGIONS,
  FEELING_WORD_PALETTE,
  type CheckInRecord,
  type PatternReviewRecord,
  type SmallWinRecord,
} from "@/types/mirror";

export type FeelingTone = "still" | "steady" | "stirred" | "heavy" | "flooded";

export interface FeelingFrequency {
  word: string;
  count: number;
  tone: FeelingTone;
}

export interface MoodWavePoint {
  date: string;
  shortDate: string;
  tone: FeelingTone;
  feeling: string | null;
}

export interface BodyEchoSummary {
  regionId: string;
  label: string;
  cue: string;
}

export interface EmotionalWeather {
  label: string;
  poeticLine: string;
  tone: FeelingTone;
}

export interface EmotionalSnapshot {
  windowDays: number;
  hasEntries: boolean;
  entryCount: number;
  weather: EmotionalWeather;
  topFeelings: FeelingFrequency[];
  moodWave: MoodWavePoint[];
  bodyEcho: BodyEchoSummary | null;
  featuredWin: SmallWinRecord | null;
  calmMoment: string | null;
  tenderQuote: string | null;
  startDate: string;
  endDate: string;
}

export type StorySlideTone = "sage" | "oat" | "clay" | "slate";

export type StorySlide =
  | {
      id: string;
      kind: "cover";
      tone: StorySlideTone;
      kicker: string;
      weatherLabel: string;
      headline: string;
      subtitle: string;
      feelingsPreview: FeelingFrequency[];
    }
  | {
      id: string;
      kind: "feelings";
      tone: StorySlideTone;
      kicker: string;
      leadWord: string;
      feelings: FeelingFrequency[];
      reflection: string;
    }
  | {
      id: string;
      kind: "rhythm";
      tone: StorySlideTone;
      kicker: string;
      title: string;
      wave: MoodWavePoint[];
      bodyEcho: BodyEchoSummary | null;
      note: string;
    }
  | {
      id: string;
      kind: "steadying";
      tone: StorySlideTone;
      kicker: string;
      title: string;
      detail: string;
    }
  | {
      id: string;
      kind: "tender";
      tone: StorySlideTone;
      kicker: string;
      title: string;
      detail: string;
      quote?: string;
    }
  | {
      id: string;
      kind: "win";
      tone: StorySlideTone;
      kicker: string;
      title: string;
      note: string;
      sticker?: SmallWinRecord["sticker"];
    }
  | {
      id: string;
      kind: "thread";
      tone: StorySlideTone;
      kicker: string;
      title: string;
      invitation: string;
    }
  | {
      id: string;
      kind: "closing";
      tone: StorySlideTone;
      kicker: string;
      headline: string;
      subtitle: string;
      biometricNote?: string;
    }
  | {
      id: string;
      kind: "yearbook_cover";
      tone: StorySlideTone;
      year: number;
      kicker: string;
      themeWord?: string;
      headline: string;
      metaLine: string;
    }
  | {
      id: string;
      kind: "yearbook_memory";
      tone: StorySlideTone;
      kicker: string;
      memory: string;
      caption: string;
    }
  | {
      id: string;
      kind: "yearbook_reflection";
      tone: StorySlideTone;
      chapterNumber: number;
      chapterTitle: string;
      chapterSubtitle: string;
      isBonus: boolean;
      question: string;
      answer: string;
    }
  | {
      id: string;
      kind: "yearbook_anchors";
      tone: StorySlideTone;
      kicker: string;
      headline: string;
      items: { label: string; value: string }[];
    }
  | {
      id: string;
      kind: "yearbook_closing";
      tone: StorySlideTone;
      kicker: string;
      headline: string;
      leavingBehind?: string;
      carryingForward?: string;
      subtitle?: string;
    };

const WORD_TO_TONE = new Map<string, FeelingTone>();
for (const [tone, words] of Object.entries(FEELING_WORD_PALETTE) as [
  FeelingTone,
  string[],
][]) {
  for (const w of words) {
    WORD_TO_TONE.set(w.toLowerCase(), tone);
  }
}

const REGION_META = new Map(BODY_REGIONS.map((r) => [r.id, r]));

export function getFeelingTone(word: string): FeelingTone {
  return WORD_TO_TONE.get(word.trim().toLowerCase()) ?? "stirred";
}

export function toneToVisualClass(tone: FeelingTone): {
  pill: string;
  dot: string;
  glow: string;
  text: string;
} {
  switch (tone) {
    case "still":
      return {
        pill: "border-emerald-300/25 bg-emerald-400/10 text-emerald-100",
        dot: "bg-emerald-300/85",
        glow: "rgba(153, 167, 141, 0.24)",
        text: "text-emerald-200",
      };
    case "steady":
      return {
        pill: "border-emerald-300/20 bg-emerald-500/[0.08] text-zinc-100",
        dot: "bg-emerald-300/65",
        glow: "rgba(153, 167, 141, 0.18)",
        text: "text-emerald-200/90",
      };
    case "stirred":
      return {
        pill: "border-amber-300/22 bg-amber-300/[0.08] text-amber-100",
        dot: "bg-amber-200/80",
        glow: "rgba(212, 189, 160, 0.2)",
        text: "text-amber-200",
      };
    case "heavy":
      return {
        pill: "border-rose-300/22 bg-rose-400/[0.08] text-rose-100",
        dot: "bg-rose-300/75",
        glow: "rgba(207, 163, 151, 0.2)",
        text: "text-rose-200",
      };
    case "flooded":
      return {
        pill: "border-rose-300/28 bg-rose-500/[0.11] text-rose-100",
        dot: "bg-rose-300/90",
        glow: "rgba(194, 142, 128, 0.24)",
        text: "text-rose-200",
      };
  }
}

export function formatShortEditorialDate(raw: string): string {
  if (!raw) return "";
  const iso = raw.length === 10 ? `${raw}T12:00:00` : raw;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function formatChapterDateRange(start: string, end: string): string {
  const s = formatShortEditorialDate(start);
  const e = formatShortEditorialDate(end);
  if (s && e && s !== e) return `${s} - ${e}`;
  return e || s || "Recent chapter";
}

/** Gently strips legacy numeric report-card clutter from older saved reviews */
export function softenClinicalText(text: string): string {
  if (!text) return "";
  return text
    .replace(/\s*\((?:avg|average)?\s*\d+(?:\.\d+)?\s*\/\s*\d+\)/gi, "")
    .replace(/\s*\(Anxiety\s+\d+(?:\.\d+)?\/10\)/gi, "")
    .replace(/\s*\(>=\s*\d+(?:\.\d+)?(?:\/10)?\)/gi, "")
    .replace(/\s*\(<\s*\d+\)/gi, "")
    .replace(/\s*for #\d+:\s*/gi, ": ")
    .replace(/#\d+\s*/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function classifyEntryTone(entry: CheckInRecord): FeelingTone {
  const words = entry.feelingWords || [];
  if (words.length > 0) {
    return getFeelingTone(words[0]);
  }
  const steadiness =
    typeof entry.moodScore === "number"
      ? entry.moodScore
      : Math.max(1, 10 - (entry.anxietyScore ?? 5));
  if (steadiness >= 8) return "still";
  if (steadiness >= 6) return "steady";
  if (steadiness >= 5) return "stirred";
  if (steadiness >= 3) return "heavy";
  return "flooded";
}

function isLegacyNumericHeadline(headline: string): boolean {
  return /\/\s*100|\/\s*10|averaged\s+\d+/i.test(headline);
}

export function computeEmotionalSnapshot(
  allCheckIns: CheckInRecord[],
  allWins: SmallWinRecord[],
  windowDays: number
): EmotionalSnapshot {
  const toLocalKey = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  };
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - windowDays);
  const startDate = toLocalKey(start);
  const endDate = toLocalKey(end);

  const inWindowCheckIns = allCheckIns.filter(
    (c) => c.entryDate >= startDate && c.entryDate <= endDate
  );
  const scopedCheckIns =
    inWindowCheckIns.length > 0
      ? inWindowCheckIns
      : allCheckIns.slice(0, windowDays === 30 ? 20 : 12);

  const inWindowWins = allWins.filter(
    (w) => w.winDate >= startDate && w.winDate <= endDate
  );
  const featuredWin = inWindowWins[0] ?? allWins[0] ?? null;

  // Feeling word counts
  const feelingMap = new Map<string, { word: string; count: number; tone: FeelingTone }>();
  for (const c of scopedCheckIns) {
    for (const rawWord of c.feelingWords || []) {
      const cleaned = rawWord.trim();
      if (!cleaned) continue;
      const key = cleaned.toLowerCase();
      const prev = feelingMap.get(key);
      if (prev) {
        prev.count += 1;
      } else {
        feelingMap.set(key, {
          word: cleaned,
          count: 1,
          tone: getFeelingTone(cleaned),
        });
      }
    }
  }

  const topFeelings = [...feelingMap.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  // Mood wave (chronological, up to 14 moments)
  const chronological = [...scopedCheckIns]
    .sort((a, b) => a.entryDate.localeCompare(b.entryDate))
    .slice(-14);

  const moodWave: MoodWavePoint[] = chronological.map((c) => ({
    date: c.entryDate,
    shortDate: formatShortEditorialDate(c.entryDate),
    tone: classifyEntryTone(c),
    feeling: c.feelingWords?.[0] ?? null,
  }));

  // Dominant somatic body region
  const regionWeight = new Map<string, number>();
  for (const c of scopedCheckIns) {
    for (const pt of c.tensionMap || []) {
      regionWeight.set(pt.region, (regionWeight.get(pt.region) || 0) + pt.intensity);
    }
  }
  const topRegionEntry = [...regionWeight.entries()].sort((a, b) => b[1] - a[1])[0];
  const regionMeta = topRegionEntry ? REGION_META.get(topRegionEntry[0] as never) : null;
  const bodyEcho: BodyEchoSummary | null = regionMeta
    ? {
        regionId: regionMeta.id,
        label: regionMeta.label,
        cue: regionMeta.cue,
      }
    : null;

  // Overall emotional weather (feeling-led, zero scores)
  let weather: EmotionalWeather = {
    label: "Quietly Beginning",
    poeticLine: "A few gentle check-ins will let your emotional weather take shape.",
    tone: "steady",
  };

  if (scopedCheckIns.length > 0) {
    const toneScores: Record<FeelingTone, number> = {
      still: 2,
      steady: 1,
      stirred: 0,
      heavy: -1,
      flooded: -2,
    };
    const avgTone =
      moodWave.reduce((acc, m) => acc + toneScores[m.tone], 0) /
      Math.max(1, moodWave.length);
    const hasHeavy = moodWave.some((m) => m.tone === "heavy" || m.tone === "flooded");
    const hasCalm = moodWave.some((m) => m.tone === "still" || m.tone === "steady");
    const leadWords = topFeelings.slice(0, 2).map((f) => f.word.toLowerCase());

    if (avgTone >= 1.15) {
      weather = {
        label: "Still & Grounded",
        poeticLine:
          leadWords.length >= 2
            ? `Mostly ${leadWords[0]} and ${leadWords[1]} lately - a quiet steadiness you can feel.`
            : "A noticeably calm, grounded stretch with room to breathe.",
        tone: "still",
      };
    } else if (avgTone >= 0.35) {
      weather = {
        label: hasHeavy ? "Steady Through Waves" : "Quietly Steady",
        poeticLine:
          leadWords.length >= 2
            ? `You moved through ${leadWords[0]} and ${leadWords[1]} moments while keeping your footing.`
            : "Even when days felt full, you kept finding your way back to center.",
        tone: "steady",
      };
    } else if (avgTone >= -0.45) {
      weather = {
        label: hasCalm ? "Tender & Shifting" : "Softly Stirred",
        poeticLine:
          leadWords.length >= 2
            ? `A mix of ${leadWords[0]} and ${leadWords[1]} - honest, reflective weather.`
            : "Some tender feelings surfaced lately, and you stayed curious instead of rushing past them.",
        tone: "stirred",
      };
    } else {
      weather = {
        label: "Carrying Heavy Weather",
        poeticLine:
          leadWords.length >= 1
            ? `You've been holding a lot of ${leadWords[0]} feelings lately - pausing to name them already takes real care.`
            : "Things have felt heavy lately. Showing up here gently still counts for a lot.",
        tone: "heavy",
      };
    }
  }

  // Calm moment & tender quote
  const calmWithWin = scopedCheckIns.find((c) => c.restraintWin?.trim());
  const calmestEntry = [...scopedCheckIns].sort(
    (a, b) => (b.moodScore ?? 5) - (a.moodScore ?? 5)
  )[0];
  const calmMoment =
    calmWithWin?.restraintWin?.trim() ||
    (calmestEntry?.journalText?.trim()
      ? calmestEntry.journalText.trim().slice(0, 150)
      : null);

  const tenderEntry = [...scopedCheckIns].sort(
    (a, b) => (b.anxietyScore ?? 5) - (a.anxietyScore ?? 5)
  )[0];
  const tenderQuote =
    tenderEntry?.journalText?.trim()
      ? tenderEntry.journalText.trim().slice(0, 150)
      : tenderEntry?.triggerText?.trim() || null;

  return {
    windowDays,
    hasEntries: scopedCheckIns.length > 0,
    entryCount: scopedCheckIns.length,
    weather,
    topFeelings,
    moodWave,
    bodyEcho,
    featuredWin,
    calmMoment,
    tenderQuote,
    startDate:
      chronological[0]?.entryDate || startDate,
    endDate:
      chronological[chronological.length - 1]?.entryDate || endDate,
  };
}

export function buildStorySlides(
  review: PatternReviewRecord | null,
  snapshot: EmotionalSnapshot,
  ouraEnabled: boolean
): StorySlide[] {
  const periodLabel =
    snapshot.windowDays === 30 ? "Your last 30 days" : "Your last two weeks";
  const rangeLabel = formatChapterDateRange(
    review?.startDate || snapshot.startDate,
    review?.endDate || snapshot.endDate
  );

  const rawHeadline = review?.headline ? softenClinicalText(review.headline) : "";
  const coverHeadline =
    rawHeadline && !isLegacyNumericHeadline(rawHeadline)
      ? rawHeadline
      : snapshot.weather.poeticLine;

  const slides: StorySlide[] = [
    {
      id: "cover",
      kind: "cover",
      tone:
        snapshot.weather.tone === "heavy" || snapshot.weather.tone === "flooded"
          ? "clay"
          : snapshot.weather.tone === "stirred"
            ? "oat"
            : "sage",
      kicker: `${periodLabel} · ${rangeLabel}`,
      weatherLabel: snapshot.weather.label,
      headline: coverHeadline,
      subtitle: "Take a slow breath and step through what stood out.",
      feelingsPreview: snapshot.topFeelings.slice(0, 3),
    },
  ];

  // Slide 2: Feelings constellation
  if (snapshot.topFeelings.length > 0) {
    const lead = snapshot.topFeelings[0];
    const others = snapshot.topFeelings.slice(1, 3).map((f) => f.word.toLowerCase());
    const reflection =
      others.length >= 2
        ? `${lead.word} visited most often, alongside ${others[0]} and ${others[1]} moments. Naming how you feel without rushing to fix it is where steadiness starts.`
        : others.length === 1
          ? `You moved mostly between ${lead.word.toLowerCase()} and ${others[0]} - both belong in an honest stretch.`
          : `${lead.word} was the clearest emotional thread you noticed lately.`;

    slides.push({
      id: "feelings",
      kind: "feelings",
      tone:
        lead.tone === "heavy" || lead.tone === "flooded"
          ? "clay"
          : lead.tone === "stirred"
            ? "oat"
            : "sage",
      kicker: "What you felt most",
      leadWord: lead.word,
      feelings: snapshot.topFeelings,
      reflection,
    });
  }

  // Slide 3: Emotional rhythm + body echo
  if (snapshot.moodWave.length > 0 || snapshot.bodyEcho) {
    const note = snapshot.bodyEcho
      ? `Your body spoke loudest in your ${snapshot.bodyEcho.label.toLowerCase()} - often linked to ${snapshot.bodyEcho.cue.toLowerCase()}.`
      : "Your body stayed mostly at ease across these moments, with space to soften and reset.";

    slides.push({
      id: "rhythm",
      kind: "rhythm",
      tone: snapshot.bodyEcho ? "oat" : "sage",
      kicker: "How your days moved",
      title: snapshot.bodyEcho
        ? `Where your body held the story`
        : "Your emotional rhythm",
      wave: snapshot.moodWave,
      bodyEcho: snapshot.bodyEcho,
      note,
    });
  }

  // Slide 4: Steadying moments (up to 2 crisp slides from review, or calmMoment fallback)
  const cleanProgress = (review?.progressMarkers || [])
    .map((p) => ({
      title: softenClinicalText(p.title),
      detail: softenClinicalText(p.detail),
    }))
    .filter((p) => p.title && !/\d+\s+Strong/i.test(p.title))
    .slice(0, 2);

  if (cleanProgress.length > 0) {
    cleanProgress.forEach((p, idx) => {
      slides.push({
        id: `steadying-${idx}`,
        kind: "steadying",
        tone: "sage",
        kicker: idx === 0 ? "What's been steadying" : "Another quiet strength",
        title: p.title,
        detail: p.detail,
      });
    });
  } else if (snapshot.calmMoment) {
    slides.push({
      id: "steadying-fallback",
      kind: "steadying",
      tone: "sage",
      kicker: "A steady pause",
      title: "You gave yourself room to breathe",
      detail: snapshot.calmMoment,
    });
  }

  // Slide 5: Tender moments / observations (up to 2 crisp slides)
  const cleanTender = (review?.blindSpots || [])
    .map((b) => ({
      title: softenClinicalText(b.title),
      detail: softenClinicalText(b.detail),
      quote: b.evidenceQuote?.trim(),
    }))
    .filter((b) => b.title)
    .slice(0, 2);

  if (cleanTender.length > 0) {
    cleanTender.forEach((b, idx) => {
      slides.push({
        id: `tender-${idx}`,
        kind: "tender",
        tone: "clay",
        kicker: idx === 0 ? "Where things felt tender" : "Also worth noticing gently",
        title: b.title,
        detail: b.detail,
        quote: b.quote,
      });
    });
  } else if (snapshot.tenderQuote) {
    slides.push({
      id: "tender-fallback",
      kind: "tender",
      tone: "clay",
      kicker: "A tender moment you noticed",
      title: "Even hard days leave something honest behind",
      detail: "Noticing when you feel stretched helps you meet the next moment with a softer pace.",
      quote: snapshot.tenderQuote,
    });
  }

  // Slide 6: Featured Small Win
  if (snapshot.featuredWin) {
    slides.push({
      id: "win",
      kind: "win",
      tone: "oat",
      kicker: "A moment worth keeping",
      title: snapshot.featuredWin.title,
      note:
        snapshot.featuredWin.note ||
        "Small moments of showing up for yourself add up quietly.",
      sticker: snapshot.featuredWin.sticker,
    });
  }

  // Slide 7: One gentle thread to carry forward
  const leadRep = review?.skillReps?.[0];
  slides.push({
    id: "thread",
    kind: "thread",
    tone: "slate",
    kicker: "One thread to carry forward",
    title: leadRep
      ? softenClinicalText(leadRep.title)
      : "One slow exhale before answering",
    invitation: leadRep
      ? softenClinicalText(leadRep.protocol)
      : "When something feels urgent or sharp, let one full breath land before you reach for words.",
  });

  // Slide 8: Warm closing
  const cleanBiometric =
    ouraEnabled &&
    review?.biometricInsight &&
    !/Import (?:more )?Oura/i.test(review.biometricInsight)
      ? softenClinicalText(review.biometricInsight)
      : undefined;

  slides.push({
    id: "closing",
    kind: "closing",
    tone: "sage",
    kicker: rangeLabel,
    headline: "You kept showing up gently.",
    subtitle: "Nothing to grade or prove - just notice what felt true and carry it softly.",
    biometricNote: cleanBiometric,
  });

  return slides;
}
