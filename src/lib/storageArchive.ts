"use client";

import type { BiometricRecord, CheckInRecord } from "@/types/mirror";
import type { PracticeSessionRecord } from "@/modules/practice/types";
import type {
  CouplesPracticeRecord,
  CouplesPulseRecord,
} from "@/modules/couples/types";

const DB_NAME = "lovemyself_deep_archive_v1";
const DB_VERSION = 1;
const STORE_NAME = "blobs";
const DATA_KEY = "archive_bundle";
const META_KEY = "archive_meta";

export interface DeepArchivePayload {
  version: 1;
  updatedAt: string;
  checkIns: CheckInRecord[];
  practice: PracticeSessionRecord[];
  biometrics: BiometricRecord[];
  couplesPulses: CouplesPulseRecord[];
  couplesPractice: CouplesPracticeRecord[];
}

export interface DeepArchiveStats {
  supported: boolean;
  totalItems: number;
  checkInsCount: number;
  practiceCount: number;
  biometricsCount: number;
  couplesCount: number;
  rawBytes: number;
  compressedBytes: number;
  compressionRatio: number;
  updatedAt: string | null;
}

export interface BrowserStorageEstimate {
  supported: boolean;
  usageBytes: number;
  quotaBytes: number;
  persisted: boolean;
}

interface StoredArchiveRecord {
  id: string;
  encoding: "gzip" | "plain";
  data: Uint8Array | string;
  updatedAt: string;
}

function emptyPayload(): DeepArchivePayload {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    checkIns: [],
    practice: [],
    biometrics: [],
    couplesPulses: [],
    couplesPractice: [],
  };
}

export function isIndexedDbSupported(): boolean {
  return typeof window !== "undefined" && "indexedDB" in window;
}

function openArchiveDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isIndexedDbSupported()) {
      reject(new Error("IndexedDB is not available in this browser"));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Failed to open archive DB"));
  });
}

function idbGet<T>(db: IDBDatabase, key: string): Promise<T | null> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const req = tx.objectStore(STORE_NAME).get(key);
    req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
    req.onerror = () => reject(req.error);
  });
}

function idbPut(db: IDBDatabase, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function idbClear(db: IDBDatabase): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function compressText(text: string): Promise<{
  encoding: "gzip" | "plain";
  data: Uint8Array | string;
  rawBytes: number;
  compressedBytes: number;
}> {
  const rawBytes = new TextEncoder().encode(text).byteLength;
  if (typeof CompressionStream !== "undefined") {
    try {
      const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
      const buf = await new Response(stream).arrayBuffer();
      const bytes = new Uint8Array(buf);
      return {
        encoding: "gzip",
        data: bytes,
        rawBytes,
        compressedBytes: bytes.byteLength,
      };
    } catch {
      // fall back cleanly to plain storage
    }
  }
  return {
    encoding: "plain",
    data: text,
    rawBytes,
    compressedBytes: rawBytes,
  };
}

async function decompressRecord(rec: StoredArchiveRecord): Promise<DeepArchivePayload> {
  try {
    if (rec.encoding === "gzip" && rec.data instanceof Uint8Array && typeof DecompressionStream !== "undefined") {
      const copy = new Uint8Array(rec.data.byteLength);
      copy.set(rec.data);
      const stream = new Blob([copy.buffer])
        .stream()
        .pipeThrough(new DecompressionStream("gzip"));
      const text = await new Response(stream).text();
      return { ...emptyPayload(), ...(JSON.parse(text) as Partial<DeepArchivePayload>) };
    }
    if (typeof rec.data === "string") {
      return { ...emptyPayload(), ...(JSON.parse(rec.data) as Partial<DeepArchivePayload>) };
    }
  } catch {
    // fallback empty
  }
  return emptyPayload();
}

function dedupeById<T extends { id: string }>(existing: T[], incoming: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of existing) map.set(item.id, item);
  for (const item of incoming) map.set(item.id, item);
  return [...map.values()];
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.storage?.persist) return false;
  try {
    const already = navigator.storage.persisted ? await navigator.storage.persisted() : false;
    if (already) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function getBrowserStorageEstimate(): Promise<BrowserStorageEstimate> {
  if (typeof navigator === "undefined" || !navigator.storage?.estimate) {
    return { supported: false, usageBytes: 0, quotaBytes: 0, persisted: false };
  }
  try {
    const [est, persisted] = await Promise.all([
      navigator.storage.estimate(),
      navigator.storage.persisted ? navigator.storage.persisted() : Promise.resolve(false),
    ]);
    return {
      supported: true,
      usageBytes: est.usage ?? 0,
      quotaBytes: est.quota ?? 0,
      persisted,
    };
  } catch {
    return { supported: false, usageBytes: 0, quotaBytes: 0, persisted: false };
  }
}

export async function getDeepArchiveStats(): Promise<DeepArchiveStats> {
  if (!isIndexedDbSupported()) {
    return {
      supported: false,
      totalItems: 0,
      checkInsCount: 0,
      practiceCount: 0,
      biometricsCount: 0,
      couplesCount: 0,
      rawBytes: 0,
      compressedBytes: 0,
      compressionRatio: 0,
      updatedAt: null,
    };
  }
  let db: IDBDatabase | null = null;
  try {
    db = await openArchiveDb();
    const meta = await idbGet<DeepArchiveStats & { id: string }>(db, META_KEY);
    if (!meta) {
      return {
        supported: true,
        totalItems: 0,
        checkInsCount: 0,
        practiceCount: 0,
        biometricsCount: 0,
        couplesCount: 0,
        rawBytes: 0,
        compressedBytes: 0,
        compressionRatio: 0,
        updatedAt: null,
      };
    }
    return {
      supported: true,
      totalItems: meta.totalItems ?? 0,
      checkInsCount: meta.checkInsCount ?? 0,
      practiceCount: meta.practiceCount ?? 0,
      biometricsCount: meta.biometricsCount ?? 0,
      couplesCount: meta.couplesCount ?? 0,
      rawBytes: meta.rawBytes ?? 0,
      compressedBytes: meta.compressedBytes ?? 0,
      compressionRatio: meta.compressionRatio ?? 0,
      updatedAt: meta.updatedAt ?? null,
    };
  } catch {
    return {
      supported: true,
      totalItems: 0,
      checkInsCount: 0,
      practiceCount: 0,
      biometricsCount: 0,
      couplesCount: 0,
      rawBytes: 0,
      compressedBytes: 0,
      compressionRatio: 0,
      updatedAt: null,
    };
  } finally {
    db?.close();
  }
}

export async function readDeepArchive(): Promise<DeepArchivePayload> {
  if (!isIndexedDbSupported()) return emptyPayload();
  let db: IDBDatabase | null = null;
  try {
    db = await openArchiveDb();
    const rec = await idbGet<StoredArchiveRecord>(db, DATA_KEY);
    if (!rec) return emptyPayload();
    return await decompressRecord(rec);
  } catch {
    return emptyPayload();
  } finally {
    db?.close();
  }
}

export async function appendToDeepArchive(batch: {
  checkIns?: CheckInRecord[];
  practice?: PracticeSessionRecord[];
  biometrics?: BiometricRecord[];
  couplesPulses?: CouplesPulseRecord[];
  couplesPractice?: CouplesPracticeRecord[];
}): Promise<DeepArchiveStats> {
  if (!isIndexedDbSupported()) {
    throw new Error("Deep Archive requires IndexedDB support in your browser.");
  }
  await requestPersistentStorage();

  const existing = await readDeepArchive();
  const now = new Date().toISOString();
  const merged: DeepArchivePayload = {
    version: 1,
    updatedAt: now,
    checkIns: dedupeById(existing.checkIns, batch.checkIns || []).sort((a, b) =>
      b.entryDate.localeCompare(a.entryDate)
    ),
    practice: dedupeById(existing.practice, batch.practice || []).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    ),
    biometrics: dedupeById(existing.biometrics, batch.biometrics || []).sort((a, b) =>
      b.date.localeCompare(a.date)
    ),
    couplesPulses: dedupeById(existing.couplesPulses, batch.couplesPulses || []).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    ),
    couplesPractice: dedupeById(existing.couplesPractice, batch.couplesPractice || []).sort(
      (a, b) => b.createdAt.localeCompare(a.createdAt)
    ),
  };

  const json = JSON.stringify(merged);
  const packed = await compressText(json);

  const couplesCount = merged.couplesPulses.length + merged.couplesPractice.length;
  const totalItems =
    merged.checkIns.length +
    merged.practice.length +
    merged.biometrics.length +
    couplesCount;

  const stats: DeepArchiveStats = {
    supported: true,
    totalItems,
    checkInsCount: merged.checkIns.length,
    practiceCount: merged.practice.length,
    biometricsCount: merged.biometrics.length,
    couplesCount,
    rawBytes: packed.rawBytes,
    compressedBytes: packed.compressedBytes,
    compressionRatio:
      packed.rawBytes > 0
        ? Math.max(0, Math.round((1 - packed.compressedBytes / packed.rawBytes) * 100))
        : 0,
    updatedAt: now,
  };

  let db: IDBDatabase | null = null;
  try {
    db = await openArchiveDb();
    await idbPut(db, {
      id: DATA_KEY,
      encoding: packed.encoding,
      data: packed.data,
      updatedAt: now,
    } satisfies StoredArchiveRecord);
    await idbPut(db, { id: META_KEY, ...stats });
  } finally {
    db?.close();
  }

  return stats;
}

export async function clearDeepArchive(): Promise<void> {
  if (!isIndexedDbSupported()) return;
  let db: IDBDatabase | null = null;
  try {
    db = await openArchiveDb();
    await idbClear(db);
  } catch {
    // ignore
  } finally {
    db?.close();
  }
}
