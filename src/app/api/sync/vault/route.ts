import crypto from "crypto";
import { del, get, put } from "@vercel/blob";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const VAULT_ID_RE = /^[a-f0-9]{32}$/;
const WRITE_TOKEN_RE = /^[A-Za-z0-9+/=_-]{20,160}$/;
const BASE64_IV_RE = /^[A-Za-z0-9+/=]{12,32}$/;
const BASE64_BODY_RE = /^[A-Za-z0-9+/=]{24,}$/;
// 768 KB cap: typical gzipped sync snapshots are 10-80 KB; keeps Blob storage abuse bounded.
const MAX_VAULT_BYTES = 768 * 1024;
const MAX_BASE_VERSION = 1_000_000;
const DEFAULT_RELAY_ORIGIN =
  process.env.SYNC_RELAY_URL ||
  process.env.NEXT_PUBLIC_SYNC_PUBLIC_ORIGIN ||
  "https://love-thyself.vercel.app";

// Bounded in-memory sliding-window buckets (defense-in-depth alongside Vercel Edge WAF)
const MAX_RATE_KEYS = 2000;
const rateBuckets = new Map<string, number[]>();

interface StoredVaultBlob {
  version: number;
  writeTokenHash: string;
  updatedAt: string;
  envelope: {
    version: 1;
    cipher: "AES-256-GCM";
    encoding: "gzip" | "utf8";
    ivB64: string;
    ciphertextB64: string;
  };
}

function noStoreJson(
  body: unknown,
  status = 200,
  extraHeaders?: Record<string, string>
) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow",
      ...extraHeaders,
    },
  });
}

function isSyncVaultDisabled(): boolean {
  return process.env.SYNC_VAULT_DISABLED === "1" || process.env.SYNC_VAULT_DISABLED === "true";
}

function getClientIp(request: Request): string {
  const vercelFwd = request.headers.get("x-vercel-forwarded-for");
  if (vercelFwd) {
    const first = vercelFwd.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) {
    const first = fwd.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  return "unknown";
}

function consumeRateLimit(
  bucketKey: string,
  limit: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  const existing = rateBuckets.get(bucketKey);
  const recent = existing ? existing.filter((ts) => ts > cutoff) : [];

  if (recent.length >= limit) {
    rateBuckets.set(bucketKey, recent);
    const oldest = recent[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    return { allowed: false, retryAfterSec };
  }

  recent.push(now);
  if (!rateBuckets.has(bucketKey) && rateBuckets.size >= MAX_RATE_KEYS) {
    // Evict oldest bucket key to keep memory strictly bounded
    const oldestKey = rateBuckets.keys().next().value;
    if (oldestKey !== undefined) rateBuckets.delete(oldestKey);
  }
  rateBuckets.set(bucketKey, recent);
  return { allowed: true, retryAfterSec: 0 };
}

function hasBlobCredentials(): boolean {
  return Boolean(
    process.env.BLOB_READ_WRITE_TOKEN ||
      process.env.BLOB_STORE_ID ||
      process.env.VERCEL_OIDC_TOKEN
  );
}

function hashWriteToken(token: string): string {
  return crypto.createHash("sha256").update(token, "utf8").digest("hex");
}

function safeEqualHex(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
  } catch {
    return false;
  }
}

function extractVaultHeaders(request: Request): {
  vaultId: string;
  writeToken: string;
} | null {
  const vaultId = (request.headers.get("x-sync-vault-id") || "").trim().toLowerCase();
  const writeToken = (request.headers.get("x-sync-token") || "").trim();
  if (!VAULT_ID_RE.test(vaultId)) return null;
  if (!WRITE_TOKEN_RE.test(writeToken)) return null;
  // Require minimum character variety so trivial repeated strings are rejected
  if (new Set(writeToken).size < 8) return null;
  return { vaultId, writeToken };
}

function blobPathForVault(vaultId: string): string {
  return `vaults/${vaultId}.json`;
}

async function readStoredVault(vaultId: string): Promise<StoredVaultBlob | null> {
  const result = await get(blobPathForVault(vaultId), {
    access: "private",
    useCache: false,
  });
  if (!result || result.statusCode !== 200 || !result.stream) {
    return null;
  }
  const raw = await new Response(result.stream).text();
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredVaultBlob;
  } catch {
    return null;
  }
}

async function proxyToRelay(
  request: Request,
  method: "GET" | "PUT" | "DELETE",
  rawBody?: string
): Promise<NextResponse> {
  // Guard against accidental self-proxy loops
  if (request.headers.get("x-sync-hop") === "1") {
    return noStoreJson(
      { error: "Sync storage is not configured on this server." },
      503
    );
  }
  const relayBase = DEFAULT_RELAY_ORIGIN.replace(/\/+$/, "");
  const headers: Record<string, string> = {
    "x-sync-vault-id": request.headers.get("x-sync-vault-id") || "",
    "x-sync-token": request.headers.get("x-sync-token") || "",
    "x-sync-hop": "1",
  };
  if (rawBody !== undefined) {
    headers["content-type"] = "application/json";
  }

  try {
    const upstream = await fetch(`${relayBase}/api/sync/vault`, {
      method,
      headers,
      body: rawBody,
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    const text = await upstream.text();
    let parsed: unknown = { error: "Unexpected relay response" };
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { error: "Sync relay unavailable" };
    }
    return noStoreJson(parsed, upstream.status);
  } catch {
    return noStoreJson(
      { error: "Could not reach the private sync relay right now. Your data is safe locally." },
      503
    );
  }
}

export async function GET(request: Request) {
  if (isSyncVaultDisabled()) {
    return noStoreJson(
      { error: "Encrypted cloud sync is temporarily paused. Your data stays safe locally." },
      503
    );
  }

  const creds = extractVaultHeaders(request);
  if (!creds) {
    return noStoreJson({ error: "Missing or invalid sync credentials." }, 400);
  }

  const ip = getClientIp(request);
  const ipRate = consumeRateLimit(`get:ip:${ip}`, 45, 60_000);
  if (!ipRate.allowed) {
    return noStoreJson(
      { error: "Too many sync checks. Please pause a moment and try again." },
      429,
      { "Retry-After": String(ipRate.retryAfterSec) }
    );
  }
  const vaultRate = consumeRateLimit(`get:v:${creds.vaultId}`, 25, 60_000);
  if (!vaultRate.allowed) {
    return noStoreJson(
      { error: "Too many sync checks for this key. Please pause a moment." },
      429,
      { "Retry-After": String(vaultRate.retryAfterSec) }
    );
  }

  if (!hasBlobCredentials()) {
    return proxyToRelay(request, "GET");
  }

  try {
    const stored = await readStoredVault(creds.vaultId);
    if (!stored) {
      return noStoreJson({ exists: false, version: 0 });
    }

    const expectedHash = hashWriteToken(creds.writeToken);
    if (!safeEqualHex(expectedHash, stored.writeTokenHash)) {
      return noStoreJson({ error: "Sync key verification failed." }, 403);
    }

    return noStoreJson({
      exists: true,
      version: stored.version,
      updatedAt: stored.updatedAt,
      envelope: stored.envelope,
    });
  } catch {
    return noStoreJson(
      { error: "Could not read encrypted sync vault right now." },
      500
    );
  }
}

export async function PUT(request: Request) {
  if (isSyncVaultDisabled()) {
    return noStoreJson(
      { error: "Encrypted cloud sync is temporarily paused. Your data stays safe locally." },
      503
    );
  }

  const creds = extractVaultHeaders(request);
  if (!creds) {
    return noStoreJson({ error: "Missing or invalid sync credentials." }, 400);
  }

  const ip = getClientIp(request);
  const ipWriteRate = consumeRateLimit(`put:ip:${ip}`, 15, 60_000);
  if (!ipWriteRate.allowed) {
    return noStoreJson(
      { error: "Too many sync writes. Please pause a moment and try again." },
      429,
      { "Retry-After": String(ipWriteRate.retryAfterSec) }
    );
  }
  const vaultWriteRate = consumeRateLimit(`put:v:${creds.vaultId}`, 8, 60_000);
  if (!vaultWriteRate.allowed) {
    return noStoreJson(
      { error: "Syncing too rapidly. Waiting a moment before saving again." },
      429,
      { "Retry-After": String(vaultWriteRate.retryAfterSec) }
    );
  }

  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > MAX_VAULT_BYTES) {
    return noStoreJson({ error: "Encrypted snapshot exceeds 768 KB safety limit." }, 413);
  }

  const rawBody = await request.text();
  if (Buffer.byteLength(rawBody, "utf8") > MAX_VAULT_BYTES) {
    return noStoreJson({ error: "Encrypted snapshot exceeds 768 KB safety limit." }, 413);
  }

  if (!hasBlobCredentials()) {
    return proxyToRelay(request, "PUT", rawBody);
  }

  let parsedBody: {
    baseVersion?: number;
    envelope?: StoredVaultBlob["envelope"];
  };
  try {
    parsedBody = JSON.parse(rawBody);
  } catch {
    return noStoreJson({ error: "Invalid JSON body." }, 400);
  }

  const env = parsedBody?.envelope;
  if (
    !env ||
    env.version !== 1 ||
    env.cipher !== "AES-256-GCM" ||
    typeof env.ivB64 !== "string" ||
    typeof env.ciphertextB64 !== "string" ||
    !BASE64_IV_RE.test(env.ivB64) ||
    !BASE64_BODY_RE.test(env.ciphertextB64)
  ) {
    return noStoreJson({ error: "Invalid encrypted envelope." }, 400);
  }

  const rawBaseVersion = Number(parsedBody.baseVersion ?? 0);
  if (
    !Number.isFinite(rawBaseVersion) ||
    rawBaseVersion < 0 ||
    rawBaseVersion > MAX_BASE_VERSION
  ) {
    return noStoreJson({ error: "Invalid sync version." }, 400);
  }
  const baseVersion = Math.floor(rawBaseVersion);
  const incomingHash = hashWriteToken(creds.writeToken);

  try {
    const existing = await readStoredVault(creds.vaultId);
    if (existing) {
      if (!safeEqualHex(incomingHash, existing.writeTokenHash)) {
        return noStoreJson({ error: "Sync key verification failed." }, 403);
      }
      if (baseVersion !== existing.version) {
        return noStoreJson(
          {
            conflict: true,
            version: existing.version,
            updatedAt: existing.updatedAt,
            envelope: existing.envelope,
          },
          409
        );
      }
    } else {
      // Guard brand-new Blob allocations strictly against storage-bombing loops
      if (baseVersion !== 0) {
        return noStoreJson({ error: "Vault does not exist yet." }, 404);
      }
      const newPerIp = consumeRateLimit(`new:ip:${ip}`, 3, 60 * 60_000);
      if (!newPerIp.allowed) {
        return noStoreJson(
          { error: "Too many new sync vaults created recently from this network. Please try again later." },
          429,
          { "Retry-After": String(newPerIp.retryAfterSec) }
        );
      }
      const maxGlobalNew = Math.max(
        5,
        Math.min(500, Number(process.env.SYNC_VAULT_MAX_NEW_PER_HOUR) || 50)
      );
      const newGlobal = consumeRateLimit("new:global", maxGlobalNew, 60 * 60_000);
      if (!newGlobal.allowed) {
        return noStoreJson(
          { error: "Sync relay is busy right now. Your entries are safe locally - please try again soon." },
          503,
          { "Retry-After": String(newGlobal.retryAfterSec) }
        );
      }
    }

    const nextVersion = existing ? existing.version + 1 : 1;
    const updatedAt = new Date().toISOString();
    const record: StoredVaultBlob = {
      version: nextVersion,
      writeTokenHash: incomingHash,
      updatedAt,
      envelope: {
        version: 1,
        cipher: "AES-256-GCM",
        encoding: env.encoding === "gzip" ? "gzip" : "utf8",
        ivB64: env.ivB64,
        ciphertextB64: env.ciphertextB64,
      },
    };

    await put(blobPathForVault(creds.vaultId), JSON.stringify(record), {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
    });

    return noStoreJson({
      saved: true,
      version: nextVersion,
      updatedAt,
    });
  } catch {
    return noStoreJson(
      { error: "Could not save encrypted sync vault right now." },
      500
    );
  }
}

export async function DELETE(request: Request) {
  if (isSyncVaultDisabled()) {
    return noStoreJson(
      { error: "Encrypted cloud sync is temporarily paused." },
      503
    );
  }

  const creds = extractVaultHeaders(request);
  if (!creds) {
    return noStoreJson({ error: "Missing or invalid sync credentials." }, 400);
  }

  const ip = getClientIp(request);
  const ipDelRate = consumeRateLimit(`del:ip:${ip}`, 10, 60_000);
  if (!ipDelRate.allowed) {
    return noStoreJson(
      { error: "Too many delete requests. Please pause a moment." },
      429,
      { "Retry-After": String(ipDelRate.retryAfterSec) }
    );
  }

  if (!hasBlobCredentials()) {
    return proxyToRelay(request, "DELETE");
  }

  try {
    const existing = await readStoredVault(creds.vaultId);
    if (!existing) {
      return noStoreJson({ deleted: true });
    }
    const incomingHash = hashWriteToken(creds.writeToken);
    if (!safeEqualHex(incomingHash, existing.writeTokenHash)) {
      return noStoreJson({ error: "Sync key verification failed." }, 403);
    }

    await del(blobPathForVault(creds.vaultId));
    return noStoreJson({ deleted: true });
  } catch {
    return noStoreJson(
      { error: "Could not delete encrypted sync vault right now." },
      500
    );
  }
}
