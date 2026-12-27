import crypto from "crypto";
import { del, get, put } from "@vercel/blob";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const VAULT_ID_RE = /^[a-f0-9]{32}$/;
const MAX_VAULT_BYTES = 4 * 1024 * 1024; // 4 MB encrypted ciphertext safety cap
const DEFAULT_RELAY_ORIGIN =
  process.env.SYNC_RELAY_URL ||
  process.env.NEXT_PUBLIC_SYNC_PUBLIC_ORIGIN ||
  "https://love-thyself.vercel.app";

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

function noStoreJson(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate",
    },
  });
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
  if (writeToken.length < 20 || writeToken.length > 160) return null;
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
    });
    const text = await upstream.text();
    let parsed: unknown = { error: "Unexpected relay response" };
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { error: text.slice(0, 200) || "Sync relay unavailable" };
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
  const creds = extractVaultHeaders(request);
  if (!creds) {
    return noStoreJson({ error: "Missing or invalid sync credentials." }, 400);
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
  } catch (err) {
    return noStoreJson(
      { error: err instanceof Error ? err.message : "Could not read encrypted sync vault." },
      500
    );
  }
}

export async function PUT(request: Request) {
  const creds = extractVaultHeaders(request);
  if (!creds) {
    return noStoreJson({ error: "Missing or invalid sync credentials." }, 400);
  }

  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > MAX_VAULT_BYTES) {
    return noStoreJson({ error: "Encrypted snapshot exceeds 4 MB safety limit." }, 413);
  }

  const rawBody = await request.text();
  if (Buffer.byteLength(rawBody, "utf8") > MAX_VAULT_BYTES) {
    return noStoreJson({ error: "Encrypted snapshot exceeds 4 MB safety limit." }, 413);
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
    !env.ivB64 ||
    !env.ciphertextB64
  ) {
    return noStoreJson({ error: "Invalid encrypted envelope." }, 400);
  }

  const baseVersion = Math.max(0, Math.floor(Number(parsedBody.baseVersion) || 0));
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
  } catch (err) {
    return noStoreJson(
      { error: err instanceof Error ? err.message : "Could not save encrypted sync vault." },
      500
    );
  }
}

export async function DELETE(request: Request) {
  const creds = extractVaultHeaders(request);
  if (!creds) {
    return noStoreJson({ error: "Missing or invalid sync credentials." }, 400);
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
  } catch (err) {
    return noStoreJson(
      { error: err instanceof Error ? err.message : "Could not delete encrypted sync vault." },
      500
    );
  }
}
