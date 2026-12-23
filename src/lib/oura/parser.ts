export interface ParsedBiometricDay {
  date: string;
  source: "oura_csv" | "oura_json" | "manual";
  sleepScore: number | null;
  readinessScore: number | null;
  activityScore: number | null;
  hrvMs: number | null;
  restingHr: number | null;
  sleepDurationHours: number | null;
  deepSleepMinutes: number | null;
  remSleepMinutes: number | null;
  tempDeviationC: number | null;
  rawJson: string;
}

function toNumber(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function normalizeDate(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const m = raw.trim().match(/(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : null;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

/**
 * Parses Oura Ring CSV exports (Oura Web / Trends CSV or custom local CSV).
 */
export function parseOuraCsv(csvText: string): ParsedBiometricDay[] {
  const lines = csvText
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) return [];

  const headers = parseCsvLine(lines[0]).map((h) =>
    h.toLowerCase().replace(/[^a-z0-9]+/g, "_")
  );

  const byDate = new Map<string, ParsedBiometricDay>();

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => {
      row[h] = cols[idx] ?? "";
    });

    const date = normalizeDate(
      row.date || row.day || row.summary_date || row.bedtime_end || row.timestamp
    );
    if (!date) continue;

    const sleepDurationRaw = toNumber(
      row.sleep_duration_hours ||
        row.total_sleep_hours ||
        row.total_sleep_duration ||
        row.total_sleep_time
    );
    // Oura sometimes exports total sleep duration in seconds (> 1000) or minutes (> 40)
    let sleepDurationHours: number | null = sleepDurationRaw;
    if (sleepDurationRaw !== null) {
      if (sleepDurationRaw > 1000) {
        sleepDurationHours = Number((sleepDurationRaw / 3600).toFixed(2));
      } else if (sleepDurationRaw > 24) {
        sleepDurationHours = Number((sleepDurationRaw / 60).toFixed(2));
      }
    }

    const deepRaw = toNumber(row.deep_sleep_minutes || row.deep_sleep_duration);
    const remRaw = toNumber(row.rem_sleep_minutes || row.rem_sleep_duration);

    const record: ParsedBiometricDay = {
      date,
      source: "oura_csv",
      sleepScore: toNumber(row.sleep_score ?? row.score_sleep),
      readinessScore: toNumber(row.readiness_score ?? row.score_readiness),
      activityScore: toNumber(row.activity_score ?? row.score_activity),
      hrvMs: toNumber(row.hrv_ms ?? row.average_hrv ?? row.hrv ?? row.rmssd),
      restingHr: toNumber(
        row.resting_hr ?? row.lowest_heart_rate ?? row.average_heart_rate ?? row.rhr
      ),
      sleepDurationHours,
      deepSleepMinutes:
        deepRaw !== null ? Math.round(deepRaw > 400 ? deepRaw / 60 : deepRaw) : null,
      remSleepMinutes:
        remRaw !== null ? Math.round(remRaw > 400 ? remRaw / 60 : remRaw) : null,
      tempDeviationC: toNumber(
        row.temp_deviation_c ?? row.temperature_deviation ?? row.temp_delta
      ),
      rawJson: JSON.stringify(row),
    };

    const existing = byDate.get(date);
    if (existing) {
      byDate.set(date, {
        ...existing,
        sleepScore: record.sleepScore ?? existing.sleepScore,
        readinessScore: record.readinessScore ?? existing.readinessScore,
        activityScore: record.activityScore ?? existing.activityScore,
        hrvMs: record.hrvMs ?? existing.hrvMs,
        restingHr: record.restingHr ?? existing.restingHr,
        sleepDurationHours: record.sleepDurationHours ?? existing.sleepDurationHours,
        deepSleepMinutes: record.deepSleepMinutes ?? existing.deepSleepMinutes,
        remSleepMinutes: record.remSleepMinutes ?? existing.remSleepMinutes,
        tempDeviationC: record.tempDeviationC ?? existing.tempDeviationC,
      });
    } else {
      byDate.set(date, record);
    }
  }

  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Parses Oura Ring JSON exports (Oura API v2 dump with daily_sleep/daily_readiness/sleep
 * OR flat JSON arrays of daily biometric summaries).
 */
export function parseOuraJson(jsonText: string): ParsedBiometricDay[] {
  const parsed = JSON.parse(jsonText);
  const byDate = new Map<string, ParsedBiometricDay>();

  const ensureDay = (date: string): ParsedBiometricDay => {
    let existing = byDate.get(date);
    if (!existing) {
      existing = {
        date,
        source: "oura_json",
        sleepScore: null,
        readinessScore: null,
        activityScore: null,
        hrvMs: null,
        restingHr: null,
        sleepDurationHours: null,
        deepSleepMinutes: null,
        remSleepMinutes: null,
        tempDeviationC: null,
        rawJson: "{}",
      };
      byDate.set(date, existing);
    }
    return existing;
  };

  if (Array.isArray(parsed)) {
    for (const item of parsed) {
      const date = normalizeDate(item.date || item.day || item.summary_date);
      if (!date) continue;
      const d = ensureDay(date);
      d.sleepScore = toNumber(item.sleep_score ?? item.sleepScore) ?? d.sleepScore;
      d.readinessScore =
        toNumber(item.readiness_score ?? item.readinessScore) ?? d.readinessScore;
      d.activityScore =
        toNumber(item.activity_score ?? item.activityScore) ?? d.activityScore;
      d.hrvMs = toNumber(item.hrv_ms ?? item.average_hrv ?? item.hrv) ?? d.hrvMs;
      d.restingHr =
        toNumber(item.resting_hr ?? item.lowest_heart_rate ?? item.restingHr) ??
        d.restingHr;
      const dur = toNumber(item.sleep_duration_hours ?? item.total_sleep_duration);
      if (dur !== null) {
        d.sleepDurationHours = dur > 1000 ? Number((dur / 3600).toFixed(2)) : dur;
      }
      d.tempDeviationC =
        toNumber(item.temperature_deviation ?? item.tempDeviationC) ?? d.tempDeviationC;
      d.rawJson = JSON.stringify(item);
    }
  } else if (parsed && typeof parsed === "object") {
    const dailySleep = Array.isArray(parsed.daily_sleep) ? parsed.daily_sleep : [];
    const dailyReadiness = Array.isArray(parsed.daily_readiness)
      ? parsed.daily_readiness
      : [];
    const dailyActivity = Array.isArray(parsed.daily_activity)
      ? parsed.daily_activity
      : [];
    const sleepSessions = Array.isArray(parsed.sleep) ? parsed.sleep : [];

    for (const s of dailySleep) {
      const date = normalizeDate(s.day || s.date);
      if (!date) continue;
      ensureDay(date).sleepScore = toNumber(s.score);
    }
    for (const r of dailyReadiness) {
      const date = normalizeDate(r.day || r.date);
      if (!date) continue;
      const d = ensureDay(date);
      d.readinessScore = toNumber(r.score);
      d.tempDeviationC = toNumber(r.temperature_deviation) ?? d.tempDeviationC;
    }
    for (const a of dailyActivity) {
      const date = normalizeDate(a.day || a.date);
      if (!date) continue;
      ensureDay(date).activityScore = toNumber(a.score);
    }
    for (const sess of sleepSessions) {
      const date = normalizeDate(sess.day || sess.date);
      if (!date) continue;
      const d = ensureDay(date);
      d.hrvMs = toNumber(sess.average_hrv) ?? d.hrvMs;
      d.restingHr = toNumber(sess.lowest_heart_rate ?? sess.average_heart_rate) ?? d.restingHr;
      const totalSec = toNumber(sess.total_sleep_duration);
      if (totalSec !== null) d.sleepDurationHours = Number((totalSec / 3600).toFixed(2));
      const deepSec = toNumber(sess.deep_sleep_duration);
      if (deepSec !== null) d.deepSleepMinutes = Math.round(deepSec / 60);
      const remSec = toNumber(sess.rem_sleep_duration);
      if (remSec !== null) d.remSleepMinutes = Math.round(remSec / 60);
      d.rawJson = JSON.stringify(sess);
    }
  }

  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export const SAMPLE_OURA_CSV = `date,sleep_score,readiness_score,activity_score,average_hrv,lowest_heart_rate,sleep_duration_hours,deep_sleep_minutes,rem_sleep_minutes,temperature_deviation
2026-12-15,74,73,80,45,57,7.1,82,98,0.0
2026-12-16,62,59,68,32,63,5.8,54,74,0.3
2026-12-17,81,79,84,53,55,7.6,95,112,-0.1
2026-12-18,86,85,88,59,53,8.0,104,118,-0.1
2026-12-19,78,77,81,49,56,7.3,88,101,0.0
2026-12-20,89,88,90,62,52,8.2,108,125,-0.2`;
