import crypto from "crypto";
import type Database from "better-sqlite3";

function daysAgoIso(days: number, hour = 20): { date: string; iso: string } {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, 15, 0, 0);
  const date = d.toISOString().slice(0, 10);
  return { date, iso: d.toISOString() };
}

/**
 * Seeds realistic 14-day local demo data so the user can immediately explore
 * longitudinal charts, Oura correlations, linguistic quotes, and pattern reviews.
 * Marked with is_demo = 1 so it can be cleanly removed in one click.
 */
export function seedDemoDataset(sqlite: Database.Database) {
  const existing = sqlite
    .prepare("SELECT COUNT(*) as count FROM check_ins")
    .get() as { count: number };
  if (existing.count > 0) return { seeded: false, reason: "Data already exists" };

  const entries = [
    {
      daysAgo: 13,
      anxiety: 7,
      mood: 4,
      tension: [
        { region: "jaw", intensity: 3 },
        { region: "chest", intensity: 2 },
        { region: "stomach", intensity: 2 },
      ],
      trigger: "Unanswered text for 6 hours after a vulnerable conversation",
      fear: "That I said too much and they are quietly pulling away",
      restraint: "Put phone in another room for 90 minutes instead of sending a follow-up paragraph",
      journal:
        "I noticed myself drafting three different explanations to clarify what I meant last night. Honestly, I guess I just didn't want them to misread my tone, though maybe they were just busy at work. Part of me wanted to blame them for leaving me hanging, but I caught the old urgency rising in my chest and went for a walk instead.",
      tags: ["caffeine", "poor_sleep", "social_stress"],
      markers: [2, 18, 19],
      sleep: 64,
      readiness: 62,
      hrv: 34,
      rhr: 61,
      sleepHrs: 5.9,
      scores: { def: 58, hedge: 64, over: 72, blame: 38, rest: 61, mat: 56 },
      evidence: [
        {
          dimension: "over_explaining",
          quote: "drafting three different explanations to clarify what I meant last night",
          rationale: "Urge to pre-emptively manage another person's interpretation to reduce anxiety.",
        },
        {
          dimension: "hedging",
          quote: "Honestly, I guess I just didn't want them to misread my tone",
          rationale: "Softening qualifiers ('I guess', 'just') masking a plain relational need.",
        },
        {
          dimension: "restraint",
          quote: "caught the old urgency rising in my chest and went for a walk instead",
          rationale: "Somatic awareness followed by physical interruption of a reactive texting impulse.",
        },
      ],
    },
    {
      daysAgo: 11,
      anxiety: 6,
      mood: 5,
      tension: [
        { region: "neck_shoulders", intensity: 3 },
        { region: "head", intensity: 2 },
      ],
      trigger: "Direct critical feedback on a design review from a senior peer",
      fear: "Being exposed as sloppy or not good enough",
      restraint: "Listened all the way through without interrupting or justifying my constraints",
      journal:
        "My first reflex was to explain how little time I had, because technically the spec kept changing. I felt the heat in my shoulders, paused, and just wrote down their notes. Afterward I thanked them cleanly. The perfectionism voice tried to spiral afterward, telling me I failed, so I reminded myself good enough shipped is better than armored perfection.",
      tags: ["work_pressure", "caffeine"],
      markers: [8, 17, 3],
      sleep: 71,
      readiness: 70,
      hrv: 42,
      rhr: 58,
      sleepHrs: 6.7,
      scores: { def: 44, hedge: 35, over: 48, blame: 28, rest: 76, mat: 68 },
      evidence: [
        {
          dimension: "defensiveness",
          quote: "My first reflex was to explain how little time I had, because technically the spec kept changing",
          rationale: "Initial protective impulse to attribute critique to external constraints.",
        },
        {
          dimension: "restraint",
          quote: "paused, and just wrote down their notes. Afterward I thanked them cleanly",
          rationale: "Replaced reactive justification with grounded listening and clean ownership.",
        },
      ],
    },
    {
      daysAgo: 9,
      anxiety: 8,
      mood: 4,
      tension: [
        { region: "stomach", intensity: 3 },
        { region: "chest", intensity: 3 },
        { region: "hands", intensity: 2 },
      ],
      trigger: "Late-night drinks followed by a sharp misunderstanding with a close friend",
      fear: "Losing closeness if I hold a boundary",
      restraint: "Called a pause at 11pm and agreed to talk after breakfast instead of texting through it",
      journal:
        "After two drinks and barely 6 hours of sleep I was way too raw. I almost sent a sharp message because it felt like they never listen when I bring up something small. Thankfully I remembered rule #6 - wait until sober, rested, fed, and calm. Morning me was completely glad I did not hit send.",
      tags: ["alcohol", "poor_sleep", "conflict"],
      markers: [6, 18, 7],
      sleep: 58,
      readiness: 54,
      hrv: 29,
      rhr: 65,
      sleepHrs: 5.5,
      scores: { def: 62, hedge: 29, over: 41, blame: 54, rest: 72, mat: 60 },
      evidence: [
        {
          dimension: "blame_shifting",
          quote: "it felt like they never listen when I bring up something small",
          rationale: "Absolutist framing ('never listen') emerging under fatigue and alcohol.",
        },
        {
          dimension: "restraint",
          quote: "remembered rule #6 - wait until sober, rested, fed, and calm",
          rationale: "Explicit invocation of somatic regulation before engaging in conflict.",
        },
      ],
    },
    {
      daysAgo: 7,
      anxiety: 4,
      mood: 7,
      tension: [{ region: "neck_shoulders", intensity: 1 }],
      trigger: "Follow-up conversation with friend after sleeping well",
      fear: "Awkwardness or being misunderstood",
      restraint: "Stated what I wanted in two plain sentences without mind-reading their motives",
      journal:
        "I said plainly: 'When plans shift last minute I feel unanchored, and I'd appreciate a quick heads up.' Zero sulking, zero guessing what they secretly thought. They apologized warmly. It amazed me how fast tension dissolves when I use plain words instead of rehearsing arguments in my head.",
      tags: ["boundary_held", "exercise"],
      markers: [2, 7, 15],
      sleep: 84,
      readiness: 82,
      hrv: 56,
      rhr: 54,
      sleepHrs: 7.8,
      scores: { def: 18, hedge: 16, over: 20, blame: 12, rest: 88, mat: 84 },
      evidence: [
        {
          dimension: "restraint",
          quote: "Stated what I wanted in two plain sentences without mind-reading their motives",
          rationale: "Direct, concise, non-defensive boundary expression.",
        },
      ],
    },
    {
      daysAgo: 5,
      anxiety: 5,
      mood: 6,
      tension: [
        { region: "jaw", intensity: 2 },
        { region: "stomach", intensity: 2 },
      ],
      trigger: "Therapy session touching on family expectations and old guilt",
      fear: "Repeating old patterns of self-punishment",
      restraint: "Stayed present with the grief instead of intellectualizing or changing the subject",
      journal:
        "Hard session today. Noticed how quickly I turn accountability into self-punishment - still confusing owning a past mistake with beating myself up forever. Leaving space for inner-child work without rushing to 'fix' it by next Tuesday. Grabbed a quiet coffee in the sun afterward and actually tasted it.",
      tags: ["therapy", "solitude"],
      markers: [5, 13, 14, 15],
      sleep: 77,
      readiness: 76,
      hrv: 49,
      rhr: 56,
      sleepHrs: 7.2,
      scores: { def: 24, hedge: 31, over: 29, blame: 14, rest: 80, mat: 77 },
      evidence: [
        {
          dimension: "restraint",
          quote: "Leaving space for inner-child work without rushing to 'fix' it by next Tuesday",
          rationale: "Tolerating ambiguity and emotional pace instead of perfectionistic urgency.",
        },
      ],
    },
    {
      daysAgo: 3,
      anxiety: 5,
      mood: 7,
      tension: [{ region: "chest", intensity: 2 }],
      trigger: "High-chemistry first few dates; noticed urge to fast-forward intimacy",
      fear: "Mistaking intensity for safety and overlooking real compatibility",
      restraint: "Kept my normal weekly rhythm and sleep schedule instead of over-investing overnight",
      journal:
        "Really liked the spark tonight, and caught myself already imagining six months out. Instead of feeding the rush, I slowed the pace. Reminded myself that stability reveals itself slowly over ordinary weeks, not electric evenings.",
      tags: ["social_stress", "solitude"],
      markers: [11, 9, 18],
      sleep: 80,
      readiness: 79,
      hrv: 52,
      rhr: 55,
      sleepHrs: 7.5,
      scores: { def: 20, hedge: 22, over: 25, blame: 10, rest: 86, mat: 82 },
      evidence: [
        {
          dimension: "restraint",
          quote: "Instead of feeding the rush, I slowed the pace",
          rationale: "Deliberate pacing when emotional intensity spikes.",
        },
      ],
    },
    {
      daysAgo: 1,
      anxiety: 3,
      mood: 8,
      tension: [{ region: "neck_shoulders", intensity: 1 }],
      trigger: "Minor scheduling friction with a coworker who seemed snappy",
      fear: "Absorbing their mood as my fault",
      restraint: "Saw their stress behind the tone without absorbing the heat or over-apologizing",
      journal:
        "They snapped briefly in Slack. Normally I'd over-explain and check if they're mad at me. Today I noticed they had three deadlines back-to-back, kept my reply crisp and warm, and stepped outside for ten minutes of fresh air. Sleep and HRV have been solid all week and the difference in my baseline reactivity is unmistakable.",
      tags: ["exercise", "boundary_held", "solitude"],
      markers: [1, 4, 16, 18],
      sleep: 88,
      readiness: 87,
      hrv: 61,
      rhr: 53,
      sleepHrs: 8.1,
      scores: { def: 14, hedge: 15, over: 18, blame: 8, rest: 92, mat: 89 },
      evidence: [
        {
          dimension: "restraint",
          quote: "kept my reply crisp and warm, and stepped outside for ten minutes of fresh air",
          rationale: "Empathetic perspective-taking paired with clean emotional boundaries.",
        },
      ],
    },
  ];

  const insertCheckIn = sqlite.prepare(`
    INSERT INTO check_ins (
      id, entry_date, created_at, updated_at, anxiety_score, mood_score,
      tension_map_json, trigger_text, underlying_fear, restraint_win,
      journal_text, context_tags_json, linked_marker_ids_json,
      transcript_source, prosody_json, is_demo
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);

  const insertAnalysis = sqlite.prepare(`
    INSERT INTO linguistic_analyses (
      id, check_in_id, created_at, engine, defensiveness, hedging,
      over_explaining, blame_shifting, restraint, emotional_maturity_signal,
      evidence_json, summary, suggested_markers_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertBiometric = sqlite.prepare(`
    INSERT OR IGNORE INTO biometrics (
      id, date, source, sleep_score, readiness_score, activity_score,
      hrv_ms, resting_hr, sleep_duration_hours, deep_sleep_minutes,
      rem_sleep_minutes, temp_deviation_c, imported_at, is_demo
    ) VALUES (?, ?, 'demo', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);

  const insertHistory = sqlite.prepare(`
    INSERT INTO marker_history (marker_id, previous_status, new_status, note, recorded_at)
    VALUES (?, ?, ?, ?, ?)
  `);

  const tx = sqlite.transaction(() => {
    for (const e of entries) {
      const { date, iso } = daysAgoIso(e.daysAgo);
      const checkInId = crypto.randomUUID();
      const prosody = {
        speechRateWpm: 122 + e.anxiety * 6,
        pauseRatio: Number((0.14 + (10 - e.anxiety) * 0.015).toFixed(2)),
        longPauseCount: e.anxiety >= 7 ? 1 : 3,
        pitchMeanHz: 132 + e.anxiety * 3,
        pitchVarianceHz: 14 + e.anxiety * 2.5,
        energyVariance: Number((0.18 + e.anxiety * 0.04).toFixed(2)),
        facialTensionIndex: Math.min(95, e.anxiety * 10 + 8),
        gazeStabilityIndex: Math.max(35, 92 - e.anxiety * 5),
        stressCorrelateScore: Math.min(95, Math.round(e.anxiety * 9.2)),
        durationSec: 68,
      };

      insertCheckIn.run(
        checkInId,
        date,
        iso,
        iso,
        e.anxiety,
        e.mood,
        JSON.stringify(e.tension),
        e.trigger,
        e.fear,
        e.restraint,
        e.journal,
        JSON.stringify(e.tags),
        JSON.stringify(e.markers),
        "none",
        JSON.stringify(prosody)
      );

      insertAnalysis.run(
        crypto.randomUUID(),
        checkInId,
        iso,
        "local-heuristic (demo)",
        e.scores.def,
        e.scores.hedge,
        e.scores.over,
        e.scores.blame,
        e.scores.rest,
        e.scores.mat,
        JSON.stringify(e.evidence),
        e.scores.rest >= 80
          ? "High restraint and clear somatic awareness; minimal armor or mind-reading."
          : "Noticeable initial reactivity or over-explaining impulse, interrupted by deliberate pause.",
        JSON.stringify(
          e.markers.slice(0, 2).map((id) => ({
            markerId: id,
            reason: "Directly surfaced in check-in reflection and restraint log.",
          }))
        )
      );

      insertBiometric.run(
        crypto.randomUUID(),
        date,
        e.sleep,
        e.readiness,
        75 + (e.sleep > 75 ? 10 : -5),
        e.hrv,
        e.rhr,
        e.sleepHrs,
        Math.round(e.sleepHrs * 12),
        Math.round(e.sleepHrs * 15),
        e.sleep < 65 ? 0.3 : -0.1,
        iso
      );
    }

    // Add a couple of intermediate biometric days for richer correlation scatter
    const extraBioDays = [
      { daysAgo: 12, sleep: 68, readiness: 66, hrv: 38, rhr: 60, hrs: 6.4 },
      { daysAgo: 10, sleep: 61, readiness: 58, hrv: 31, rhr: 63, hrs: 5.8 },
      { daysAgo: 8, sleep: 74, readiness: 73, hrv: 46, rhr: 57, hrs: 7.1 },
      { daysAgo: 6, sleep: 81, readiness: 80, hrv: 54, rhr: 55, hrs: 7.6 },
      { daysAgo: 4, sleep: 79, readiness: 78, hrv: 51, rhr: 55, hrs: 7.4 },
      { daysAgo: 2, sleep: 85, readiness: 84, hrv: 58, rhr: 54, hrs: 7.9 },
    ];
    for (const b of extraBioDays) {
      const { date, iso } = daysAgoIso(b.daysAgo, 8);
      insertBiometric.run(
        crypto.randomUUID(),
        date,
        b.sleep,
        b.readiness,
        78,
        b.hrv,
        b.rhr,
        b.hrs,
        85,
        102,
        0.0,
        iso
      );
    }

    // Seed a few historical marker transitions so the Maturity Timeline has history
    const h1 = daysAgoIso(21).iso;
    const h2 = daysAgoIso(14).iso;
    const h3 = daysAgoIso(6).iso;
    insertHistory.run(17, "building", "strong", "Took critical design feedback cleanly without armor.", h2);
    insertHistory.run(6, "building", "strong", "Consistently pausing tough conversations until rested & sober.", h1);
    insertHistory.run(1, "focus", "building", "Recognizing stress behind others' tone without absorbing it.", h3);

    // Seed one sample weekly pattern review
    const reviewEnd = daysAgoIso(1).date;
    const reviewStart = daysAgoIso(13).date;
    sqlite
      .prepare(
        `
      INSERT INTO pattern_reviews (
        id, period_type, start_date, end_date, created_at, engine, check_in_count,
        headline, blind_spots_json, progress_markers_json, skill_reps_json,
        biometric_insight, markdown_report, is_demo
      ) VALUES (?, 'weekly', ?, ?, ?, 'local-heuristic (demo)', ?, ?, ?, ?, ?, ?, ?, 1)
    `
      )
      .run(
        crypto.randomUUID(),
        reviewStart,
        reviewEnd,
        daysAgoIso(1, 21).iso,
        entries.length,
        "Restraint climbed +31 pts as sleep crossed 7.5h; over-explaining spikes primarily under low HRV.",
        JSON.stringify([
          {
            title: "Pre-emptive Over-Explaining Under Ambiguity",
            detail:
              "When replies are delayed or tone feels ambiguous, your reflex is to draft multi-paragraph clarifications to manage how the other person sees you.",
            evidenceQuote: "drafting three different explanations to clarify what I meant last night",
          },
          {
            title: "Late-Night Fatigue + Alcohol Reactivity Window",
            detail:
              "Your sharpest blame-shifting spike (54/100) coincided with alcohol, 5.5h sleep, and your lowest HRV (29 ms).",
            evidenceQuote: "it felt like they never listen when I bring up something small",
          },
        ]),
        JSON.stringify([
          {
            title: "Clean Accountability Without Armor (Marker #17)",
            detail:
              "Held steady during direct peer criticism - wrote down feedback and thanked them without justifying constraints.",
            markerId: 17,
          },
          {
            title: "Plain Direct Requests (Marker #2)",
            detail:
              "Shifted from mind-reading to a two-sentence plain request with your friend, dissolving tension immediately.",
            markerId: 2,
          },
        ]),
        JSON.stringify([
          {
            title: "Two-Sentence Cap When Anxious",
            protocol:
              "When anxiety is >= 6 and you want to text/clarify, cap your message to 2 plain sentences - or delay 90 minutes until jaw/chest tension drops.",
            targetMarkerId: 2,
          },
          {
            title: "Low-HRV Guardrail (< 38 ms)",
            protocol:
              "On mornings where Oura HRV is below 38 ms or sleep < 6.5h, treat all interpersonal tension as 'defer until rested' by default.",
            targetMarkerId: 18,
          },
          {
            title: "Pacing High-Intensity Connections",
            protocol:
              "Keep your baseline weekly anchor habits intact for the first 6 weeks of any new high-chemistry connection.",
            targetMarkerId: 11,
          },
        ]),
        "Strong inverse correlation detected: on days with Sleep Score >= 78 and HRV >= 48 ms, average Anxiety dropped from 7.0 to 4.2 and Restraint rose from 64 to 86.",
        "# Mirror Weekly Synthesis\n\nRestraint climbed steadily across the last two weeks while over-explaining fell from 72 to 18. Your highest-leverage variable is physiological baseline: low HRV + alcohol created the only blame-shifting spike of the fortnight.",
      );
  });

  tx();
  return { seeded: true, count: entries.length };
}
