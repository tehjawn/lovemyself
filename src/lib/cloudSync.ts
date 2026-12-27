"use client";

import {
  decryptVaultPayload,
  deriveVaultCredentials,
  encryptVaultPayload,
  generateSyncKey,
  hashSyncPayloadContent,
  normalizeSyncKey,
  type CloudEncryptedEnvelope,
} from "@/lib/cloudSyncCrypto";
import {
  collectSyncPayloadForCurrentRuntime,
  mergeSyncPayloadIntoCurrentRuntime,
  type SyncMergeCounts,
  type SyncPayload,
} from "@/lib/encryptedSync";
import { emitCloudSynced, LOCAL_MUTATION_EVENT } from "@/lib/syncEvents";

const CONFIG_KEY = "lovemyself_cloud_sync_v1";

export type CloudSyncStatus = "off" | "idle" | "syncing" | "synced" | "offline" | "error";

interface StoredCloudSyncConfig {
  enabled: boolean;
  syncKey: string;
  lastVersion: number;
  lastSyncedAt: string | null;
  lastContentHash: string | null;
}

export interface CloudSyncState {
  enabled: boolean;
  syncKey: string | null;
  status: CloudSyncStatus;
  lastVersion: number;
  lastSyncedAt: string | null;
  lastError: string | null;
}

export interface CloudVaultPreview {
  exists: boolean;
  version: number;
  updatedAt: string | null;
  syncKey: string;
  counts: {
    checkIns: number;
    assessments: number;
    wins: number;
    epiphanies: number;
    patterns: number;
    connections: number;
    bookmarks: number;
    hasCanvas: boolean;
  } | null;
}

type Listener = (state: CloudSyncState) => void;

const listeners = new Set<Listener>();
let runtimeStatus: CloudSyncStatus = "off";
let runtimeError: string | null = null;
let inFlightSync: Promise<{ ok: boolean; addedTotal: number; error?: string }> | null = null;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let lastVisibilitySyncMs = 0;

function readConfig(): StoredCloudSyncConfig | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredCloudSyncConfig>;
    if (!parsed.enabled || !parsed.syncKey) return null;
    const normalized = normalizeSyncKey(parsed.syncKey);
    if (!normalized) return null;
    return {
      enabled: true,
      syncKey: normalized,
      lastVersion: Number(parsed.lastVersion) || 0,
      lastSyncedAt: parsed.lastSyncedAt || null,
      lastContentHash: parsed.lastContentHash || null,
    };
  } catch {
    return null;
  }
}

function writeConfig(config: StoredCloudSyncConfig | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!config) {
      window.localStorage.removeItem(CONFIG_KEY);
    } else {
      window.localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
    }
    window.dispatchEvent(new CustomEvent("lovemyself:cloud-sync-config-changed"));
  } catch {
    // ignore quota errors
  }
}

export function getCloudSyncState(): CloudSyncState {
  const cfg = readConfig();
  if (!cfg) {
    return {
      enabled: false,
      syncKey: null,
      status: "off",
      lastVersion: 0,
      lastSyncedAt: null,
      lastError: runtimeError,
    };
  }
  const status: CloudSyncStatus =
    runtimeStatus === "off" ? (cfg.lastSyncedAt ? "synced" : "idle") : runtimeStatus;
  return {
    enabled: true,
    syncKey: cfg.syncKey,
    status,
    lastVersion: cfg.lastVersion,
    lastSyncedAt: cfg.lastSyncedAt,
    lastError: runtimeError,
  };
}

function emitState() {
  const snap = getCloudSyncState();
  for (const fn of listeners) fn(snap);
}

export function subscribeCloudSyncState(fn: Listener): () => void {
  listeners.add(fn);
  fn(getCloudSyncState());
  return () => listeners.delete(fn);
}

function countMergeAdded(added: SyncMergeCounts): number {
  return (
    added.checkIns +
    added.assessments +
    added.wins +
    added.epiphanies +
    added.patterns +
    added.practiceSessions +
    (added.connections || 0) +
    (added.bookmarks || 0) +
    (added.mindCanvasUpdated ? 1 : 0) +
    added.couplesPulses +
    added.couplesAssessments +
    added.couplesAppreciations +
    added.couplesLoops +
    added.couplesPassReveals +
    added.couplesPractice
  );
}

function summarizePayloadCounts(payload: SyncPayload) {
  return {
    checkIns: payload.myself.checkIns?.length || 0,
    assessments: payload.myself.assessments?.length || 0,
    wins: payload.myself.wins?.length || 0,
    epiphanies: payload.myself.epiphanies?.length || 0,
    patterns: payload.myself.patterns?.length || 0,
    connections: payload.myself.connections?.length || 0,
    bookmarks: payload.myself.bookmarks?.length || 0,
    hasCanvas: Boolean(payload.myself.mindCanvas?.nodes?.length),
  };
}

async function fetchRemoteVault(vaultId: string, writeToken: string) {
  const res = await fetch("/api/sync/vault", {
    method: "GET",
    cache: "no-store",
    headers: {
      "x-sync-vault-id": vaultId,
      "x-sync-token": writeToken,
      "x-lovemyself-bypass-offline": "1",
    },
  });
  const data = (await res.json().catch(() => ({}))) as {
    exists?: boolean;
    version?: number;
    updatedAt?: string;
    envelope?: CloudEncryptedEnvelope;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || "Could not reach your private sync vault.");
  }
  return data;
}

export async function previewCloudVault(rawKey: string): Promise<CloudVaultPreview> {
  const syncKey = normalizeSyncKey(rawKey);
  if (!syncKey) {
    throw new Error("Please check that Recovery Key - it should be 26 letters and numbers.");
  }
  const { vaultId, writeToken, aesKey } = await deriveVaultCredentials(syncKey);
  const remote = await fetchRemoteVault(vaultId, writeToken);
  if (!remote.exists || !remote.envelope) {
    return {
      exists: false,
      version: 0,
      updatedAt: null,
      syncKey,
      counts: null,
    };
  }
  const decrypted = await decryptVaultPayload(remote.envelope, aesKey);
  return {
    exists: true,
    version: Number(remote.version) || 1,
    updatedAt: remote.updatedAt || null,
    syncKey,
    counts: summarizePayloadCounts(decrypted),
  };
}

export async function runCloudSync(options?: {
  forcePush?: boolean;
}): Promise<{ ok: boolean; addedTotal: number; error?: string }> {
  const cfg = readConfig();
  if (!cfg) {
    return { ok: false, addedTotal: 0 };
  }

  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    runtimeStatus = "offline";
    runtimeError = null;
    emitState();
    return { ok: false, addedTotal: 0 };
  }

  if (inFlightSync) {
    return inFlightSync;
  }

  const run = async (): Promise<{ ok: boolean; addedTotal: number; error?: string }> => {
    runtimeStatus = "syncing";
    runtimeError = null;
    emitState();

    let addedTotal = 0;

    try {
      const { vaultId, writeToken, aesKey } = await deriveVaultCredentials(cfg.syncKey);

      // 1. Pull latest remote state if present
      const remote = await fetchRemoteVault(vaultId, writeToken);
      let remoteVersion = Number(remote.version) || 0;
      let remoteExists = Boolean(remote.exists && remote.envelope);

      if (remoteExists && remote.envelope && remoteVersion !== cfg.lastVersion) {
        const remotePayload = await decryptVaultPayload(remote.envelope, aesKey);
        const added = await mergeSyncPayloadIntoCurrentRuntime(remotePayload);
        addedTotal += countMergeAdded(added);
      }

      // 2. Collect fresh local state post-merge & check if upload is needed
      let localPayload = await collectSyncPayloadForCurrentRuntime();
      let contentHash = await hashSyncPayloadContent(localPayload);

      const needsPush =
        !remoteExists ||
        Boolean(options?.forcePush) ||
        contentHash !== cfg.lastContentHash;

      let finalVersion = remoteVersion;
      let finalUpdatedAt = remote.updatedAt || new Date().toISOString();

      if (needsPush) {
        for (let attempt = 0; attempt < 3; attempt++) {
          const envelope = await encryptVaultPayload(localPayload, aesKey);
          const putRes = await fetch("/api/sync/vault", {
            method: "PUT",
            headers: {
              "Content-Type": "application/json",
              "x-sync-vault-id": vaultId,
              "x-sync-token": writeToken,
              "x-lovemyself-bypass-offline": "1",
            },
            body: JSON.stringify({
              baseVersion: remoteVersion,
              envelope,
            }),
          });

          const putData = (await putRes.json().catch(() => ({}))) as {
            saved?: boolean;
            conflict?: boolean;
            version?: number;
            updatedAt?: string;
            envelope?: CloudEncryptedEnvelope;
            error?: string;
          };

          if (putRes.status === 409 && putData.conflict && putData.envelope) {
            // Another device pushed simultaneously: merge cleanly & retry
            remoteVersion = Number(putData.version) || remoteVersion;
            const newerPayload = await decryptVaultPayload(putData.envelope, aesKey);
            const added = await mergeSyncPayloadIntoCurrentRuntime(newerPayload);
            addedTotal += countMergeAdded(added);
            localPayload = await collectSyncPayloadForCurrentRuntime();
            contentHash = await hashSyncPayloadContent(localPayload);
            continue;
          }

          if (!putRes.ok) {
            throw new Error(putData.error || "Could not upload encrypted sync snapshot.");
          }

          finalVersion = Number(putData.version) || remoteVersion + 1;
          finalUpdatedAt = putData.updatedAt || new Date().toISOString();
          break;
        }
      }

      writeConfig({
        enabled: true,
        syncKey: cfg.syncKey,
        lastVersion: finalVersion,
        lastSyncedAt: finalUpdatedAt,
        lastContentHash: contentHash,
      });

      runtimeStatus = "synced";
      runtimeError = null;
      emitState();
      if (addedTotal > 0) {
        emitCloudSynced({ addedTotal, updatedAt: finalUpdatedAt });
      }
      return { ok: true, addedTotal };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Sync paused - your data is safe locally.";
      const looksOffline =
        typeof navigator !== "undefined" && navigator.onLine === false;
      runtimeStatus = looksOffline ? "offline" : "error";
      runtimeError = looksOffline ? null : msg;
      emitState();
      return { ok: false, addedTotal, error: msg };
    } finally {
      inFlightSync = null;
    }
  };

  inFlightSync = run();
  return inFlightSync;
}

export async function enableNewCloudSync(): Promise<{
  syncKey: string;
  ok: boolean;
  error?: string;
}> {
  const syncKey = generateSyncKey();
  writeConfig({
    enabled: true,
    syncKey,
    lastVersion: 0,
    lastSyncedAt: null,
    lastContentHash: null,
  });
  runtimeStatus = "syncing";
  runtimeError = null;
  emitState();

  const res = await runCloudSync({ forcePush: true });
  return { syncKey, ok: res.ok, error: res.error };
}

export async function linkCloudSyncKey(
  rawKey: string
): Promise<{ syncKey: string; ok: boolean; addedTotal: number; error?: string }> {
  const syncKey = normalizeSyncKey(rawKey);
  if (!syncKey) {
    throw new Error("Please check that Recovery Key - it should be 26 letters and numbers.");
  }

  writeConfig({
    enabled: true,
    syncKey,
    lastVersion: 0,
    lastSyncedAt: null,
    lastContentHash: null,
  });
  runtimeStatus = "syncing";
  runtimeError = null;
  emitState();

  const res = await runCloudSync({ forcePush: true });
  return { syncKey, ok: res.ok, addedTotal: res.addedTotal, error: res.error };
}

export function unlinkCloudSyncDevice(): void {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  writeConfig(null);
  runtimeStatus = "off";
  runtimeError = null;
  emitState();
}

export async function deleteCloudVaultAndUnlink(): Promise<void> {
  const cfg = readConfig();
  if (cfg) {
    const { vaultId, writeToken } = await deriveVaultCredentials(cfg.syncKey);
    const res = await fetch("/api/sync/vault", {
      method: "DELETE",
      headers: {
        "x-sync-vault-id": vaultId,
        "x-sync-token": writeToken,
        "x-lovemyself-bypass-offline": "1",
      },
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(data.error || "Could not remove cloud copy.");
    }
  }
  unlinkCloudSyncDevice();
}

export function scheduleCloudSync(delayMs = 4000): void {
  if (!readConfig()) return;
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    void runCloudSync();
  }, delayMs);
}

export function startCloudSyncLifecycle(): () => void {
  if (typeof window === "undefined") return () => {};

  const onLocalMutation = () => {
    scheduleCloudSync(4000);
  };

  const onOnline = () => {
    if (readConfig()) {
      void runCloudSync();
    }
  };

  const onOffline = () => {
    if (readConfig()) {
      runtimeStatus = "offline";
      runtimeError = null;
      emitState();
    }
  };

  const onVisibility = () => {
    if (document.visibilityState !== "visible") return;
    if (!readConfig()) return;
    const now = Date.now();
    if (now - lastVisibilitySyncMs < 30_000) return;
    lastVisibilitySyncMs = now;
    void runCloudSync();
  };

  // Gentle initial pull shortly after hydration
  const bootTimer = setTimeout(() => {
    if (readConfig()) {
      void runCloudSync();
    }
  }, 1500);

  // Calm periodic check every 3 minutes while tab is active
  const intervalId = setInterval(() => {
    if (document.visibilityState === "visible" && readConfig()) {
      void runCloudSync();
    }
  }, 180_000);

  window.addEventListener(LOCAL_MUTATION_EVENT, onLocalMutation);
  window.addEventListener("online", onOnline);
  window.addEventListener("offline", onOffline);
  document.addEventListener("visibilitychange", onVisibility);

  return () => {
    clearTimeout(bootTimer);
    clearInterval(intervalId);
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    window.removeEventListener(LOCAL_MUTATION_EVENT, onLocalMutation);
    window.removeEventListener("online", onOnline);
    window.removeEventListener("offline", onOffline);
    document.removeEventListener("visibilitychange", onVisibility);
  };
}
