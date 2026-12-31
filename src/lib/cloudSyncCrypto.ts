"use client";

import type { SyncPayload } from "@/lib/encryptedSync";

// Crockford Base32 alphabet: excludes I, L, O, U to avoid human transcription mistakes
const CROCKFORD_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const CROCKFORD_LOOKUP: Record<string, number> = (() => {
  const map: Record<string, number> = {};
  for (let i = 0; i < CROCKFORD_ALPHABET.length; i++) {
    map[CROCKFORD_ALPHABET[i]] = i;
  }
  // Friendly typo aliases
  map["O"] = 0;
  map["I"] = 1;
  map["L"] = 1;
  return map;
})();

const MASTER_KEY_BYTES = 16; // 128-bit CSPRNG entropy -> 26 Crockford Base32 chars
export const PUBLIC_HOSTED_ORIGIN =
  process.env.NEXT_PUBLIC_SYNC_PUBLIC_ORIGIN || "https://love-thyself.vercel.app";
export const MYMORI_PUBLIC_ORIGIN = "https://mymori.vercel.app";

export interface CloudEncryptedEnvelope {
  version: 1;
  cipher: "AES-256-GCM";
  encoding: "gzip" | "utf8";
  ivB64: string;
  ciphertextB64: string;
}

export interface DerivedVaultCredentials {
  vaultId: string;
  writeToken: string;
  aesKey: CryptoKey;
}

function encodeCrockfordBase32(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = "";
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += CROCKFORD_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += CROCKFORD_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function decodeCrockfordBase32(cleaned: string): Uint8Array<ArrayBuffer> | null {
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (let i = 0; i < cleaned.length; i++) {
    const idx = CROCKFORD_LOOKUP[cleaned[i]];
    if (idx === undefined) return null;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  if (out.length !== MASTER_KEY_BYTES) return null;
  const buffer = new ArrayBuffer(out.length);
  const bytes = new Uint8Array(buffer);
  bytes.set(out);
  return bytes;
}

export function formatSyncKey(rawBase32: string): string {
  // 26 chars -> 4-4-4-4-4-6 for easy reading & copying
  const s = rawBase32.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (s.length !== 26) return s;
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20, 26)}`;
}

export function normalizeSyncKey(input: string): string | null {
  if (!input) return null;
  let candidate = input.trim();
  // Allow pasting a full pairing URL (e.g. https://love-thyself.vercel.app/pair#XXXX-...)
  const hashIdx = candidate.indexOf("#");
  if (hashIdx !== -1) {
    candidate = candidate.slice(hashIdx + 1);
  }
  const cleaned = candidate.toUpperCase().replace(/[\s\-_]+/g, "");
  if (cleaned.length !== 26) return null;
  const bytes = decodeCrockfordBase32(cleaned);
  if (!bytes) return null;
  // Re-encode canonically so O->0, I/L->1 are normalized cleanly
  return formatSyncKey(encodeCrockfordBase32(bytes));
}

export function generateSyncKey(): string {
  const bytes = new Uint8Array(new ArrayBuffer(MASTER_KEY_BYTES));
  crypto.getRandomValues(bytes);
  return formatSyncKey(encodeCrockfordBase32(bytes));
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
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

const FIXED_HKDF_SALT = new TextEncoder().encode("lovemyself-e2ee-sync-salt-v1");

export async function deriveVaultCredentials(
  syncKey: string
): Promise<DerivedVaultCredentials> {
  const normalized = normalizeSyncKey(syncKey);
  if (!normalized) {
    throw new Error("That doesn't look like a valid Recovery Key.");
  }
  const masterBytes = decodeCrockfordBase32(normalized.replace(/-/g, ""));
  if (!masterBytes) {
    throw new Error("Could not decode Recovery Key.");
  }

  const hkdfBase = await crypto.subtle.importKey(
    "raw",
    masterBytes,
    { name: "HKDF" },
    false,
    ["deriveBits", "deriveKey"]
  );

  const enc = new TextEncoder();

  const [vaultIdBits, writeTokenBits, aesKey] = await Promise.all([
    crypto.subtle.deriveBits(
      {
        name: "HKDF",
        hash: "SHA-256",
        salt: FIXED_HKDF_SALT,
        info: enc.encode("lovemyself-sync-vault-id-v1"),
      },
      hkdfBase,
      128
    ),
    crypto.subtle.deriveBits(
      {
        name: "HKDF",
        hash: "SHA-256",
        salt: FIXED_HKDF_SALT,
        info: enc.encode("lovemyself-sync-write-token-v1"),
      },
      hkdfBase,
      256
    ),
    crypto.subtle.deriveKey(
      {
        name: "HKDF",
        hash: "SHA-256",
        salt: FIXED_HKDF_SALT,
        info: enc.encode("lovemyself-sync-aes-gcm-v1"),
      },
      hkdfBase,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    ),
  ]);

  return {
    vaultId: bytesToHex(new Uint8Array(vaultIdBits)),
    writeToken: bytesToBase64Url(new Uint8Array(writeTokenBits)),
    aesKey,
  };
}

async function maybeGzipCompress(
  rawBytes: Uint8Array<ArrayBuffer>
): Promise<{ data: Uint8Array<ArrayBuffer>; encoding: "gzip" | "utf8" }> {
  if (typeof CompressionStream === "undefined") {
    return { data: rawBytes, encoding: "utf8" };
  }
  try {
    const cs = new CompressionStream("gzip");
    const writer = cs.writable.getWriter();
    void writer.write(rawBytes);
    void writer.close();
    const ab = await new Response(cs.readable).arrayBuffer();
    return { data: new Uint8Array(ab), encoding: "gzip" };
  } catch {
    return { data: rawBytes, encoding: "utf8" };
  }
}

async function maybeGzipDecompress(
  data: Uint8Array<ArrayBuffer>,
  encoding: "gzip" | "utf8"
): Promise<Uint8Array<ArrayBuffer>> {
  if (encoding !== "gzip") return data;
  if (typeof DecompressionStream === "undefined") {
    throw new Error("This browser does not support gzip decompression.");
  }
  const ds = new DecompressionStream("gzip");
  const writer = ds.writable.getWriter();
  void writer.write(data);
  void writer.close();
  const ab = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(ab);
}

export async function encryptVaultPayload(
  payload: SyncPayload,
  aesKey: CryptoKey
): Promise<CloudEncryptedEnvelope> {
  const utf8 = new TextEncoder().encode(JSON.stringify(payload));
  const rawBuffer = new ArrayBuffer(utf8.byteLength);
  const rawBytes = new Uint8Array(rawBuffer);
  rawBytes.set(utf8);

  const { data, encoding } = await maybeGzipCompress(rawBytes);

  const iv = new Uint8Array(new ArrayBuffer(12));
  crypto.getRandomValues(iv);

  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    aesKey,
    data
  );

  return {
    version: 1,
    cipher: "AES-256-GCM",
    encoding,
    ivB64: bytesToBase64(iv),
    ciphertextB64: bytesToBase64(new Uint8Array(ciphertext)),
  };
}

export async function decryptVaultPayload(
  envelope: CloudEncryptedEnvelope,
  aesKey: CryptoKey
): Promise<SyncPayload> {
  if (
    !envelope ||
    envelope.cipher !== "AES-256-GCM" ||
    !envelope.ivB64 ||
    !envelope.ciphertextB64
  ) {
    throw new Error("Encrypted sync snapshot has an unexpected format.");
  }

  const iv = base64ToBytes(envelope.ivB64);
  const ciphertext = base64ToBytes(envelope.ciphertextB64);

  let decrypted: ArrayBuffer;
  try {
    decrypted = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv },
      aesKey,
      ciphertext
    );
  } catch {
    throw new Error("Could not unlock this sync vault with the provided key.");
  }

  const plainBytes = await maybeGzipDecompress(
    new Uint8Array(decrypted),
    envelope.encoding === "gzip" ? "gzip" : "utf8"
  );
  const jsonText = new TextDecoder().decode(plainBytes);
  const parsed = JSON.parse(jsonText) as SyncPayload;
  if (!parsed || parsed.version !== 1 || !parsed.myself) {
    throw new Error("Decrypted vault is missing expected LoveMyself data.");
  }
  return parsed;
}

export async function hashSyncPayloadContent(payload: SyncPayload): Promise<string> {
  // Exclude volatile exportedAt & sourceRuntime so identical states hash identically
  const canonical = JSON.stringify({
    personalNames: payload.personalNames,
    myself: payload.myself,
    ourselves: payload.ourselves,
    ourselvesSpaces: payload.ourselvesSpaces,
    ourselvesHidden: payload.ourselvesHidden,
    tombstones: payload.tombstones || {},
  });
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(canonical)
  );
  return bytesToHex(new Uint8Array(digest));
}

export function buildPairingUrl(syncKey: string): string {
  const normalized = normalizeSyncKey(syncKey) || syncKey;
  let origin = PUBLIC_HOSTED_ORIGIN.replace(/\/+$/, "");
  if (typeof window !== "undefined") {
    const loc = window.location;
    const isLocalHost =
      loc.hostname === "127.0.0.1" ||
      loc.hostname === "localhost" ||
      loc.hostname.endsWith(".local");
    // When on local Mac app, point QR code to the hosted HTTPS mobile URL
    // so scanning with a phone camera opens directly on mobile!
    if (!isLocalHost && loc.protocol === "https:") {
      origin = loc.origin;
    }
  }
  return `${origin}/pair#${normalized}`;
}

export function buildMymoriPairingUrl(syncKey: string): string {
  const normalized = normalizeSyncKey(syncKey) || syncKey;
  return `${MYMORI_PUBLIC_ORIGIN}/pair#${normalized}`;
}
