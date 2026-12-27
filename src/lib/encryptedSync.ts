"use client";

import { getPersonalNames, savePersonalNames, type PersonalNames } from "@/lib/appSpace";
import {
  collectWebCouplesSpacesForSync,
  loadCouplesData,
  mergeWebCouplesSpacesFromSync,
} from "@/lib/couplesStore";
import {
  isWebMode,
  webListAssessments,
  webListCheckIns,
  webListEpiphanies,
  webListPractice,
  webListSoftSpots,
  webListWins,
} from "@/lib/webStore";
import type { AssessmentAttempt } from "@/modules/assessment/types";
import type { CouplesDataBundle, CouplesSpaceSyncBundle } from "@/modules/couples/types";
import type { PracticeSessionRecord } from "@/modules/practice/types";
import type {
  CheckInRecord,
  EpiphanyRecord,
  SmallWinRecord,
  SoftSpotRecord,
} from "@/types/mirror";

export interface SyncPayload {
  version: 1;
  exportedAt: string;
  sourceRuntime: "local" | "web";
  personalNames: PersonalNames;
  myself: {
    checkIns: CheckInRecord[];
    assessments: AssessmentAttempt[];
    wins: SmallWinRecord[];
    epiphanies?: EpiphanyRecord[];
    patterns: SoftSpotRecord[];
    practiceSessions: PracticeSessionRecord[];
  };
  ourselves: CouplesDataBundle;
  ourselvesSpaces?: CouplesSpaceSyncBundle[];
  ourselvesHidden?: boolean;
}

export interface SyncMergeCounts {
  checkIns: number;
  assessments: number;
  wins: number;
  epiphanies: number;
  patterns: number;
  practiceSessions: number;
  couplesPulses: number;
  couplesAssessments: number;
  couplesAppreciations: number;
  couplesLoops: number;
  couplesPassReveals: number;
  couplesPractice: number;
}

interface EncryptedEnvelope {
  app: "lovemyself";
  version: 1;
  kdf: "PBKDF2-SHA256";
  iterations: number;
  cipher: "AES-256-GCM";
  saltB64: string;
  ivB64: string;
  ciphertextB64: string;
  createdAt: string;
}

const PBKDF2_ITERATIONS = 210_000;
const MIN_PBKDF2_ITERATIONS = 100_000;
const MAX_PBKDF2_ITERATIONS = 1_000_000;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesKey(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number
): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    enc.encode(passphrase),
    { name: "PBKDF2" },
    false,
    ["deriveKey"]
  );
  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt,
      iterations,
      hash: "SHA-256",
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function encryptSyncPayload(
  payload: SyncPayload,
  passphrase: string
): Promise<string> {
  if (!passphrase || passphrase.length < 8) {
    throw new Error("Please use a passphrase of at least 8 characters for strong encryption.");
  }
  const salt = new Uint8Array(new ArrayBuffer(16));
  const iv = new Uint8Array(new ArrayBuffer(12));
  crypto.getRandomValues(salt);
  crypto.getRandomValues(iv);

  const key = await deriveAesKey(passphrase, salt, PBKDF2_ITERATIONS);
  const plaintext = new TextEncoder().encode(JSON.stringify(payload));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext);

  const envelope: EncryptedEnvelope = {
    app: "lovemyself",
    version: 1,
    kdf: "PBKDF2-SHA256",
    iterations: PBKDF2_ITERATIONS,
    cipher: "AES-256-GCM",
    saltB64: bytesToBase64(salt),
    ivB64: bytesToBase64(iv),
    ciphertextB64: bytesToBase64(new Uint8Array(encrypted)),
    createdAt: new Date().toISOString(),
  };

  return JSON.stringify(envelope, null, 2);
}

export async function decryptSyncPayload(
  rawText: string,
  passphrase: string
): Promise<SyncPayload> {
  let envelope: Partial<EncryptedEnvelope>;
  try {
    envelope = JSON.parse(rawText) as Partial<EncryptedEnvelope>;
  } catch {
    throw new Error("This doesn't look like a valid .lovemyself encrypted file.");
  }

  if (
    envelope.app !== "lovemyself" ||
    envelope.cipher !== "AES-256-GCM" ||
    !envelope.saltB64 ||
    !envelope.ivB64 ||
    !envelope.ciphertextB64
  ) {
    throw new Error("Unsupported or unrecognized .lovemyself file format.");
  }

  const salt = base64ToBytes(envelope.saltB64);
  const iv = base64ToBytes(envelope.ivB64);
  const ciphertext = base64ToBytes(envelope.ciphertextB64);
  const iterations = Number(envelope.iterations) || PBKDF2_ITERATIONS;
  if (
    !Number.isFinite(iterations) ||
    iterations < MIN_PBKDF2_ITERATIONS ||
    iterations > MAX_PBKDF2_ITERATIONS
  ) {
    throw new Error("Encrypted file has unsupported key derivation parameters.");
  }

  try {
    const key = await deriveAesKey(passphrase, salt, iterations);
    const decrypted = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext);
    const jsonText = new TextDecoder().decode(decrypted);
    const parsed = JSON.parse(jsonText) as SyncPayload;
    if (!parsed || parsed.version !== 1 || !parsed.myself) {
      throw new Error("Decrypted file is missing expected LoveMyself sections.");
    }
    return parsed;
  } catch (err) {
    if (err instanceof Error && err.message.includes("missing expected")) {
      throw err;
    }
    throw new Error("Wrong passphrase or the encrypted file was modified.");
  }
}

export async function collectSyncPayloadForCurrentRuntime(): Promise<SyncPayload> {
  if (!isWebMode()) {
    const res = await fetch("/api/sovereignty/sync", { cache: "no-store" });
    if (!res.ok) {
      throw new Error("Could not read local vault for encrypted sync.");
    }
    return (await res.json()) as SyncPayload;
  }

  const ourselves = await loadCouplesData();
  const { spaces: ourselvesSpaces, ourselvesHidden } = collectWebCouplesSpacesForSync();
  const names = getPersonalNames();
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    sourceRuntime: "web",
    personalNames: names,
    myself: {
      checkIns: webListCheckIns(500),
      assessments: webListAssessments(),
      wins: webListWins(),
      epiphanies: webListEpiphanies(),
      patterns: webListSoftSpots(),
      practiceSessions: webListPractice(),
    },
    ourselves,
    ourselvesSpaces,
    ourselvesHidden,
  };
}

function mergeById<T extends { id: string }>(
  existing: T[],
  incoming: T[]
): { merged: T[]; added: number } {
  const seen = new Set(existing.map((item) => item.id));
  const toAdd = incoming.filter((item) => item && item.id && !seen.has(item.id));
  return {
    merged: [...toAdd, ...existing],
    added: toAdd.length,
  };
}

export async function mergeSyncPayloadIntoCurrentRuntime(
  payload: SyncPayload
): Promise<SyncMergeCounts> {
  if (payload.personalNames && (payload.personalNames.myName || payload.personalNames.partnerName)) {
    const curr = getPersonalNames();
    savePersonalNames({
      myName: curr.myName || payload.personalNames.myName || "",
      partnerName: curr.partnerName || payload.personalNames.partnerName || "",
    });
  }

  if (!isWebMode()) {
    const res = await fetch("/api/sovereignty/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Could not merge encrypted file into local vault.");
    }
    return data.added as SyncMergeCounts;
  }

  // Hosted web localStorage non-destructive merge by ID
  const ci = mergeById(webListCheckIns(500), payload.myself.checkIns || []);
  ci.merged.sort(
    (a, b) => b.entryDate.localeCompare(a.entryDate) || b.createdAt.localeCompare(a.createdAt)
  );
  window.localStorage.setItem("lovemyself_checkins_v1", JSON.stringify(ci.merged));

  const as = mergeById(webListAssessments(), payload.myself.assessments || []);
  as.merged.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  window.localStorage.setItem("lovemyself_assessments_v1", JSON.stringify(as.merged));

  const wn = mergeById(webListWins(), payload.myself.wins || []);
  wn.merged.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  window.localStorage.setItem("lovemyself_wins_v1", JSON.stringify(wn.merged));

  const ep = mergeById(webListEpiphanies(), payload.myself.epiphanies || []);
  ep.merged.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  window.localStorage.setItem("lovemyself_epiphanies_v1", JSON.stringify(ep.merged));

  const pt = mergeById(webListSoftSpots(), payload.myself.patterns || []);
  pt.merged.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  window.localStorage.setItem("lovemyself_soft_spots_v1", JSON.stringify(pt.merged));

  const pr = mergeById(webListPractice(), payload.myself.practiceSessions || []);
  pr.merged.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  window.localStorage.setItem("lovemyself_practice_v1", JSON.stringify(pr.merged));

  let cCounts = {
    couplesPulses: 0,
    couplesAssessments: 0,
    couplesAppreciations: 0,
    couplesLoops: 0,
    couplesPassReveals: 0,
    couplesPractice: 0,
  };

  if (Array.isArray(payload.ourselvesSpaces) && payload.ourselvesSpaces.length > 0) {
    cCounts = mergeWebCouplesSpacesFromSync(payload.ourselvesSpaces);
  } else if (payload.ourselves) {
    const now = new Date().toISOString();
    const sid = payload.ourselves.spaceId || "default";
    cCounts = mergeWebCouplesSpacesFromSync([
      {
        space: payload.ourselves.space ?? {
          id: sid,
          partnerName: payload.ourselves.profile?.partnerName || payload.personalNames?.partnerName || "",
          label: "",
          status: "active",
          createdAt: now,
          archivedAt: null,
          updatedAt: now,
        },
        pulses: payload.ourselves.pulses || [],
        assessments: payload.ourselves.assessments || [],
        appreciations: payload.ourselves.appreciations || [],
        loops: payload.ourselves.loops || [],
        practiceSessions: payload.ourselves.practiceSessions || [],
        passReveals: payload.ourselves.passReveals || [],
      },
    ]);
  }

  return {
    checkIns: ci.added,
    assessments: as.added,
    wins: wn.added,
    epiphanies: ep.added,
    patterns: pt.added,
    practiceSessions: pr.added,
    ...cCounts,
  };
}
