"use client";

const LOCK_STORAGE_KEY = "lovemyself_privacy_lock_v1";
const SESSION_UNLOCK_KEY = "lovemyself_privacy_unlocked_v1";
const LOCK_CHANGE_EVENT = "lovemyself:privacy-lock-change";

export const EMERGENCY_UNLOCK_HOURS = 24;
export const EMERGENCY_UNLOCK_MS = EMERGENCY_UNLOCK_HOURS * 60 * 60 * 1000;
const PBKDF2_ITERATIONS = 120_000;
const MAX_ATTEMPTS_BEFORE_COOLDOWN = 5;
const COOLDOWN_MS = 30_000;

export type AutoLockMinutes = 1 | 5 | 15 | 0; // 0 = manual lock only

export const AUTO_LOCK_OPTIONS: { value: AutoLockMinutes; label: string }[] = [
  { value: 1, label: "1 min" },
  { value: 5, label: "5 min" },
  { value: 15, label: "15 min" },
  { value: 0, label: "Manual" },
];

export interface PrivacyLockConfig {
  enabled: boolean;
  codeLength: 4 | 6;
  saltB64: string;
  hashB64: string;
  biometricEnabled: boolean;
  biometricCredentialIdB64: string | null;
  autoLockMinutes: AutoLockMinutes;
  failedAttempts: number;
  cooldownUntil: string | null;
  emergencyUnlockAt: string | null;
  createdAt: string;
  updatedAt: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function deriveCodeHash(code: string, salt: Uint8Array): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const baseKey = await window.crypto.subtle.importKey(
    "raw",
    enc.encode(code),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await window.crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: salt as unknown as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    baseKey,
    256
  );
  return new Uint8Array(bits);
}

function emitLockChange() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(LOCK_CHANGE_EVENT));
}

export function getPrivacyLockConfig(): PrivacyLockConfig | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LOCK_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PrivacyLockConfig>;
    if (!parsed || !parsed.enabled || !parsed.saltB64 || !parsed.hashB64) {
      return null;
    }
    return {
      enabled: true,
      codeLength: parsed.codeLength === 6 ? 6 : 4,
      saltB64: parsed.saltB64,
      hashB64: parsed.hashB64,
      biometricEnabled: Boolean(parsed.biometricEnabled && parsed.biometricCredentialIdB64),
      biometricCredentialIdB64: parsed.biometricCredentialIdB64 || null,
      autoLockMinutes:
        parsed.autoLockMinutes === 0 ||
        parsed.autoLockMinutes === 1 ||
        parsed.autoLockMinutes === 5 ||
        parsed.autoLockMinutes === 15
          ? parsed.autoLockMinutes
          : 5,
      failedAttempts: typeof parsed.failedAttempts === "number" ? parsed.failedAttempts : 0,
      cooldownUntil: typeof parsed.cooldownUntil === "string" ? parsed.cooldownUntil : null,
      emergencyUnlockAt:
        typeof parsed.emergencyUnlockAt === "string" ? parsed.emergencyUnlockAt : null,
      createdAt: parsed.createdAt || new Date().toISOString(),
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function writePrivacyLockConfig(config: PrivacyLockConfig | null) {
  if (typeof window === "undefined") return;
  try {
    if (!config) {
      window.localStorage.removeItem(LOCK_STORAGE_KEY);
    } else {
      window.localStorage.setItem(LOCK_STORAGE_KEY, JSON.stringify(config));
    }
  } catch {
    // ignore
  }
  emitLockChange();
}

export function isSessionUnlocked(): boolean {
  if (typeof window === "undefined") return true;
  const cfg = getPrivacyLockConfig();
  if (!cfg || !cfg.enabled) return true;
  try {
    return window.sessionStorage.getItem(SESSION_UNLOCK_KEY) === "1";
  } catch {
    return false;
  }
}

export function markSessionUnlocked() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(SESSION_UNLOCK_KEY, "1");
  } catch {
    // ignore
  }
  emitLockChange();
}

export function lockSessionNow() {
  if (typeof window === "undefined") return;
  if (!getPrivacyLockConfig()?.enabled) return;
  try {
    window.sessionStorage.removeItem(SESSION_UNLOCK_KEY);
  } catch {
    // ignore
  }
  emitLockChange();
}

export function subscribePrivacyLock(fn: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onChange = () => fn();
  const onStorage = (e: StorageEvent) => {
    if (e.key === LOCK_STORAGE_KEY) fn();
  };
  window.addEventListener(LOCK_CHANGE_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(LOCK_CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

export async function setupPrivacyCode(
  code: string,
  options?: { autoLockMinutes?: AutoLockMinutes }
): Promise<PrivacyLockConfig> {
  const digits = code.replace(/\D/g, "");
  if (digits.length !== 4 && digits.length !== 6) {
    throw new Error("Choose a 4-digit or 6-digit privacy code.");
  }
  const salt = new Uint8Array(16);
  window.crypto.getRandomValues(salt);
  const hash = await deriveCodeHash(digits, salt);
  const existing = getPrivacyLockConfig();
  const now = new Date().toISOString();

  const next: PrivacyLockConfig = {
    enabled: true,
    codeLength: digits.length === 6 ? 6 : 4,
    saltB64: bytesToBase64(salt),
    hashB64: bytesToBase64(hash),
    biometricEnabled: existing?.biometricEnabled ?? false,
    biometricCredentialIdB64: existing?.biometricCredentialIdB64 ?? null,
    autoLockMinutes: options?.autoLockMinutes ?? existing?.autoLockMinutes ?? 5,
    failedAttempts: 0,
    cooldownUntil: null,
    emergencyUnlockAt: null,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  writePrivacyLockConfig(next);
  markSessionUnlocked();
  return next;
}

export function updateAutoLockMinutes(minutes: AutoLockMinutes) {
  const cfg = getPrivacyLockConfig();
  if (!cfg) return;
  writePrivacyLockConfig({
    ...cfg,
    autoLockMinutes: minutes,
    updatedAt: new Date().toISOString(),
  });
}

export function removePrivacyLock() {
  writePrivacyLockConfig(null);
  markSessionUnlocked();
}

export async function verifyPrivacyCode(
  code: string
): Promise<{ ok: boolean; cooldownSeconds?: number; attemptsLeft?: number }> {
  const cfg = getPrivacyLockConfig();
  if (!cfg) return { ok: true };

  if (cfg.cooldownUntil) {
    const remainingMs = new Date(cfg.cooldownUntil).getTime() - Date.now();
    if (remainingMs > 0) {
      return { ok: false, cooldownSeconds: Math.ceil(remainingMs / 1000) };
    }
  }

  const digits = code.replace(/\D/g, "");
  const salt = base64ToBytes(cfg.saltB64);
  const expected = base64ToBytes(cfg.hashB64);
  const actual = await deriveCodeHash(digits, salt);

  if (constantTimeEqual(actual, expected)) {
    writePrivacyLockConfig({
      ...cfg,
      failedAttempts: 0,
      cooldownUntil: null,
      emergencyUnlockAt: null,
      updatedAt: new Date().toISOString(),
    });
    markSessionUnlocked();
    return { ok: true };
  }

  const nextAttempts = cfg.failedAttempts + 1;
  const hitLimit = nextAttempts >= MAX_ATTEMPTS_BEFORE_COOLDOWN;
  const cooldownUntil = hitLimit ? new Date(Date.now() + COOLDOWN_MS).toISOString() : null;

  writePrivacyLockConfig({
    ...cfg,
    failedAttempts: hitLimit ? 0 : nextAttempts,
    cooldownUntil,
    updatedAt: new Date().toISOString(),
  });

  if (hitLimit) {
    return { ok: false, cooldownSeconds: Math.ceil(COOLDOWN_MS / 1000) };
  }

  return {
    ok: false,
    attemptsLeft: MAX_ATTEMPTS_BEFORE_COOLDOWN - nextAttempts,
  };
}

// ---------- Biometric Passkey (Touch ID / Face ID via WebAuthn) ----------

export async function isBiometricPasskeyAvailable(): Promise<boolean> {
  if (
    typeof window === "undefined" ||
    !window.isSecureContext ||
    typeof window.PublicKeyCredential === "undefined"
  ) {
    return false;
  }
  try {
    return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export async function registerBiometricPasskey(displayName?: string): Promise<boolean> {
  const cfg = getPrivacyLockConfig();
  if (!cfg) {
    throw new Error("Set up your privacy code first.");
  }
  const available = await isBiometricPasskeyAvailable();
  if (!available) {
    throw new Error("Touch ID / Face ID isn't available in this browser window.");
  }

  const challenge = new Uint8Array(32);
  window.crypto.getRandomValues(challenge);
  const userId = new Uint8Array(16);
  window.crypto.getRandomValues(userId);
  const rpId = window.location.hostname || "localhost";

  const cred = (await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: {
        name: "LoveMyself",
        id: rpId,
      },
      user: {
        id: userId,
        name: displayName?.trim() || "LoveMyself Private Space",
        displayName: displayName?.trim() || "LoveMyself Private Space",
      },
      pubKeyCredParams: [
        { alg: -7, type: "public-key" }, // ES256
        { alg: -257, type: "public-key" }, // RS256
      ],
      authenticatorSelection: {
        authenticatorAttachment: "platform",
        userVerification: "required",
        residentKey: "preferred",
      },
      timeout: 60_000,
      attestation: "none",
    },
  })) as PublicKeyCredential | null;

  if (!cred || !cred.rawId) {
    throw new Error("Biometric passkey setup was cancelled.");
  }

  const credIdB64 = bytesToBase64(new Uint8Array(cred.rawId));
  writePrivacyLockConfig({
    ...cfg,
    biometricEnabled: true,
    biometricCredentialIdB64: credIdB64,
    updatedAt: new Date().toISOString(),
  });
  return true;
}

export function disableBiometricPasskey() {
  const cfg = getPrivacyLockConfig();
  if (!cfg) return;
  writePrivacyLockConfig({
    ...cfg,
    biometricEnabled: false,
    biometricCredentialIdB64: null,
    updatedAt: new Date().toISOString(),
  });
}

export async function verifyBiometricPasskey(): Promise<boolean> {
  const cfg = getPrivacyLockConfig();
  if (!cfg || !cfg.biometricEnabled || !cfg.biometricCredentialIdB64) {
    return false;
  }

  const challenge = new Uint8Array(32);
  window.crypto.getRandomValues(challenge);
  const credId = base64ToBytes(cfg.biometricCredentialIdB64);

  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge,
      allowCredentials: [
        {
          id: credId as unknown as BufferSource,
          type: "public-key",
          transports: ["internal"],
        },
      ],
      userVerification: "required",
      timeout: 60_000,
    },
  });

  if (!assertion) return false;

  writePrivacyLockConfig({
    ...cfg,
    failedAttempts: 0,
    cooldownUntil: null,
    emergencyUnlockAt: null,
    updatedAt: new Date().toISOString(),
  });
  markSessionUnlocked();
  return true;
}

// ---------- Emergency 24-Hour Unlock Safeguard ----------

export function startEmergencyUnlock(): string | null {
  const cfg = getPrivacyLockConfig();
  if (!cfg) return null;
  const unlockAt = new Date(Date.now() + EMERGENCY_UNLOCK_MS).toISOString();
  writePrivacyLockConfig({
    ...cfg,
    emergencyUnlockAt: unlockAt,
    updatedAt: new Date().toISOString(),
  });
  return unlockAt;
}

export function cancelEmergencyUnlock() {
  const cfg = getPrivacyLockConfig();
  if (!cfg) return;
  writePrivacyLockConfig({
    ...cfg,
    emergencyUnlockAt: null,
    updatedAt: new Date().toISOString(),
  });
}

export function getEmergencyUnlockRemainingMs(cfg: PrivacyLockConfig | null): number | null {
  if (!cfg?.emergencyUnlockAt) return null;
  const target = new Date(cfg.emergencyUnlockAt).getTime();
  if (!Number.isFinite(target)) return null;
  return Math.max(0, target - Date.now());
}

export function completeEmergencyUnlock(): boolean {
  const cfg = getPrivacyLockConfig();
  if (!cfg?.emergencyUnlockAt) return false;
  const remaining = getEmergencyUnlockRemainingMs(cfg);
  if (remaining === null || remaining > 0) return false;
  removePrivacyLock();
  return true;
}

export function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, "0")}m ${String(secs).padStart(2, "0")}s`;
  }
  return `${mins}m ${String(secs).padStart(2, "0")}s`;
}
