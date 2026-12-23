"use client";

import { isWebMode, webListAssessments, webSaveAssessment } from "@/lib/webStore";
import type { AssessmentAttempt, DimensionId, LikertValue } from "./types";

const LOCAL_STORAGE_KEY = "mirror_maturity_assessments_v1";

function readLocalCache(): AssessmentAttempt[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AssessmentAttempt[]) : [];
  } catch {
    return [];
  }
}

function writeLocalCache(attempts: AssessmentAttempt[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(attempts.slice(0, 50)));
  } catch {
    // ignore quota errors
  }
}

/**
 * Loads assessment history from Mirror's local SQLite API with automatic
 * localStorage fallback so attempts are always preserved.
 */
export async function loadAssessmentAttempts(): Promise<AssessmentAttempt[]> {
  if (isWebMode()) {
    return webListAssessments();
  }
  try {
    const res = await fetch("/api/assessments", { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { attempts?: AssessmentAttempt[] };
      const attempts = data.attempts || [];
      writeLocalCache(attempts);
      return attempts;
    }
  } catch {
    // fallback to localStorage
  }
  return readLocalCache();
}

export async function saveAssessmentAttempt(input: {
  overallScore: number;
  dimensionScores: Record<DimensionId, number>;
  answers: Record<number, LikertValue>;
  archetypeName: string;
}): Promise<{ attempt: AssessmentAttempt; attempts: AssessmentAttempt[] }> {
  if (isWebMode()) {
    return webSaveAssessment(input);
  }
  try {
    const res = await fetch("/api/assessments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        attempt: AssessmentAttempt;
        attempts: AssessmentAttempt[];
      };
      writeLocalCache(data.attempts);
      return data;
    }
  } catch {
    // fallback to localStorage
  }

  const localAttempt: AssessmentAttempt = {
    id: `local-${Date.now()}`,
    createdAt: new Date().toISOString(),
    ...input,
  };
  const updated = [localAttempt, ...readLocalCache()];
  writeLocalCache(updated);
  return { attempt: localAttempt, attempts: updated };
}
