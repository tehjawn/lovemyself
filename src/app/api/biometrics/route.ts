import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSqlite } from "@/db";
import { listBiometrics } from "@/lib/repo";
import {
  parseOuraCsv,
  parseOuraJson,
  SAMPLE_OURA_CSV,
  type ParsedBiometricDay,
} from "@/lib/oura/parser";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json({
      biometrics: listBiometrics(90),
      sampleCsv: SAMPLE_OURA_CSV,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load biometrics" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      format: "csv" | "json" | "manual";
      content?: string;
      manual?: {
        date: string;
        sleepScore?: number | null;
        readinessScore?: number | null;
        hrvMs?: number | null;
        restingHr?: number | null;
        sleepDurationHours?: number | null;
      };
    };

    let records: ParsedBiometricDay[] = [];
    if (body.format === "csv") {
      records = parseOuraCsv(body.content || "");
    } else if (body.format === "json") {
      records = parseOuraJson(body.content || "{}");
    } else if (body.format === "manual" && body.manual?.date) {
      records = [
        {
          date: body.manual.date,
          source: "manual" as const,
          sleepScore: body.manual.sleepScore ?? null,
          readinessScore: body.manual.readinessScore ?? null,
          activityScore: null,
          hrvMs: body.manual.hrvMs ?? null,
          restingHr: body.manual.restingHr ?? null,
          sleepDurationHours: body.manual.sleepDurationHours ?? null,
          deepSleepMinutes: null,
          remSleepMinutes: null,
          tempDeviationC: null,
          rawJson: JSON.stringify(body.manual),
        },
      ];
    }

    if (records.length === 0) {
      return NextResponse.json(
        { error: "No valid Oura/biometric rows found. Check date column and headers." },
        { status: 400 }
      );
    }

    const sqlite = getSqlite();
    const now = new Date().toISOString();
    const upsert = sqlite.prepare(`
      INSERT INTO biometrics (
        id, date, source, sleep_score, readiness_score, activity_score,
        hrv_ms, resting_hr, sleep_duration_hours, deep_sleep_minutes,
        rem_sleep_minutes, temp_deviation_c, raw_json, imported_at, is_demo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
      ON CONFLICT(date) DO UPDATE SET
        source = excluded.source,
        sleep_score = COALESCE(excluded.sleep_score, biometrics.sleep_score),
        readiness_score = COALESCE(excluded.readiness_score, biometrics.readiness_score),
        activity_score = COALESCE(excluded.activity_score, biometrics.activity_score),
        hrv_ms = COALESCE(excluded.hrv_ms, biometrics.hrv_ms),
        resting_hr = COALESCE(excluded.resting_hr, biometrics.resting_hr),
        sleep_duration_hours = COALESCE(excluded.sleep_duration_hours, biometrics.sleep_duration_hours),
        deep_sleep_minutes = COALESCE(excluded.deep_sleep_minutes, biometrics.deep_sleep_minutes),
        rem_sleep_minutes = COALESCE(excluded.rem_sleep_minutes, biometrics.rem_sleep_minutes),
        temp_deviation_c = COALESCE(excluded.temp_deviation_c, biometrics.temp_deviation_c),
        raw_json = excluded.raw_json,
        imported_at = excluded.imported_at,
        is_demo = 0
    `);

    const tx = sqlite.transaction(() => {
      for (const r of records) {
        upsert.run(
          crypto.randomUUID(),
          r.date,
          r.source,
          r.sleepScore,
          r.readinessScore,
          r.activityScore,
          r.hrvMs,
          r.restingHr,
          r.sleepDurationHours,
          r.deepSleepMinutes,
          r.remSleepMinutes,
          r.tempDeviationC,
          r.rawJson,
          now
        );
      }
    });
    tx();

    return NextResponse.json({
      importedCount: records.length,
      biometrics: listBiometrics(90),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to import biometrics" },
      { status: 500 }
    );
  }
}
