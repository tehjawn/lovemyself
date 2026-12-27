import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSqlite } from "@/db";
import type {
  CareConnectionGroup,
  CareConnectionRecord,
  ResourceBookmarkKind,
  ResourceBookmarkRecord,
  ResourceBookmarkStatus,
} from "@/types/mirror";

export const dynamic = "force-dynamic";

const VALID_GROUPS = new Set<CareConnectionGroup>(["care_team", "support_circle"]);
const VALID_KINDS = new Set<ResourceBookmarkKind>([
  "book",
  "article",
  "video",
  "podcast",
]);
const VALID_STATUSES = new Set<ResourceBookmarkStatus>([
  "saved",
  "in_progress",
  "finished",
]);

function sanitizeHttpUrl(raw: unknown): string {
  const s = String(raw || "").trim().slice(0, 600);
  if (!s) return "";
  const candidate = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return "";
  } catch {
    return "";
  }
}

function sanitizeTags(raw: unknown): string[] {
  const arr = Array.isArray(raw) ? raw : [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of arr) {
    if (typeof item !== "string") continue;
    const clean = item.trim().replace(/\s+/g, " ").slice(0, 32);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 8) break;
  }
  return out;
}

function parseTagsJson(raw: unknown): string[] {
  if (typeof raw !== "string" || !raw) return [];
  try {
    return sanitizeTags(JSON.parse(raw));
  } catch {
    return [];
  }
}

function listConnections(): CareConnectionRecord[] {
  const sqlite = getSqlite();
  const rows = sqlite
    .prepare(
      "SELECT * FROM care_connections ORDER BY pinned DESC, updated_at DESC, created_at DESC LIMIT 200"
    )
    .all() as Record<string, unknown>[];

  return rows.map((r) => ({
    id: String(r.id),
    groupType: VALID_GROUPS.has(String(r.group_type) as CareConnectionGroup)
      ? (String(r.group_type) as CareConnectionGroup)
      : "care_team",
    name: String(r.name),
    role: String(r.role || ""),
    cadence: String(r.cadence || ""),
    contactNote: String(r.contact_note || ""),
    url: String(r.url || ""),
    notes: String(r.notes || ""),
    nextSessionNotes: String(r.next_session_notes || ""),
    tags: parseTagsJson(r.tags_json),
    lastReachedOutAt: r.last_reached_out_at ? String(r.last_reached_out_at) : null,
    pinned: Number(r.pinned) === 1,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }));
}

function listBookmarks(): ResourceBookmarkRecord[] {
  const sqlite = getSqlite();
  const rows = sqlite
    .prepare(
      "SELECT * FROM resource_bookmarks ORDER BY pinned DESC, updated_at DESC, created_at DESC LIMIT 300"
    )
    .all() as Record<string, unknown>[];

  return rows.map((r) => ({
    id: String(r.id),
    kind: VALID_KINDS.has(String(r.kind) as ResourceBookmarkKind)
      ? (String(r.kind) as ResourceBookmarkKind)
      : "article",
    title: String(r.title),
    author: String(r.author || ""),
    url: String(r.url || ""),
    note: String(r.note || ""),
    status: VALID_STATUSES.has(String(r.status) as ResourceBookmarkStatus)
      ? (String(r.status) as ResourceBookmarkStatus)
      : "saved",
    pinned: Number(r.pinned) === 1,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }));
}

export async function GET() {
  try {
    return NextResponse.json({
      connections: listConnections(),
      bookmarks: listBookmarks(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load connections" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const entity = body.entity === "bookmark" ? "bookmark" : "connection";
    const sqlite = getSqlite();
    const now = new Date().toISOString();

    if (entity === "bookmark") {
      const title = String(body.title || "").trim().slice(0, 220);
      if (!title) {
        return NextResponse.json(
          { error: "Please add a title for this bookmark." },
          { status: 400 }
        );
      }
      const kind: ResourceBookmarkKind = VALID_KINDS.has(
        String(body.kind) as ResourceBookmarkKind
      )
        ? (String(body.kind) as ResourceBookmarkKind)
        : "article";
      const status: ResourceBookmarkStatus = VALID_STATUSES.has(
        String(body.status) as ResourceBookmarkStatus
      )
        ? (String(body.status) as ResourceBookmarkStatus)
        : "saved";
      const author = String(body.author || "").trim().slice(0, 140);
      const url = sanitizeHttpUrl(body.url);
      const note = String(body.note || "").trim().slice(0, 800);
      const id = crypto.randomUUID();

      sqlite
        .prepare(
          `INSERT INTO resource_bookmarks
            (id, kind, title, author, url, note, status, pinned, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
        )
        .run(id, kind, title, author, url, note, status, now, now);

      const bookmarks = listBookmarks();
      const created = bookmarks.find((b) => b.id === id) ?? bookmarks[0];
      return NextResponse.json({ bookmark: created, bookmarks }, { status: 201 });
    }

    const name = String(body.name || "").trim().slice(0, 140);
    if (!name) {
      return NextResponse.json(
        { error: "Please add a name first." },
        { status: 400 }
      );
    }
    const groupType: CareConnectionGroup = VALID_GROUPS.has(
      String(body.groupType) as CareConnectionGroup
    )
      ? (String(body.groupType) as CareConnectionGroup)
      : "care_team";
    const role = String(body.role || "").trim().slice(0, 140);
    const cadence = String(body.cadence || "").trim().slice(0, 140);
    const contactNote = String(body.contactNote || "").trim().slice(0, 200);
    const url = sanitizeHttpUrl(body.url);
    const notes = String(body.notes || "").trim().slice(0, 2000);
    const nextSessionNotes = String(body.nextSessionNotes || "").trim().slice(0, 2000);
    const tags = sanitizeTags(body.tags);
    const lastReachedOutAt = body.lastReachedOutAt
      ? String(body.lastReachedOutAt).slice(0, 64)
      : null;
    const id = crypto.randomUUID();

    sqlite
      .prepare(
        `INSERT INTO care_connections
          (id, group_type, name, role, cadence, contact_note, url, notes, next_session_notes, tags_json, last_reached_out_at, pinned, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
      )
      .run(
        id,
        groupType,
        name,
        role,
        cadence,
        contactNote,
        url,
        notes,
        nextSessionNotes,
        JSON.stringify(tags),
        lastReachedOutAt,
        now,
        now
      );

    const connections = listConnections();
    const created = connections.find((c) => c.id === id) ?? connections[0];
    return NextResponse.json({ connection: created, connections }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const entity = body.entity === "bookmark" ? "bookmark" : "connection";
    const id = String(body.id || "").trim();
    if (!id) {
      return NextResponse.json({ error: "Missing id" }, { status: 400 });
    }
    const sqlite = getSqlite();
    const now = new Date().toISOString();

    if (entity === "bookmark") {
      const existing = sqlite
        .prepare("SELECT * FROM resource_bookmarks WHERE id = ?")
        .get(id) as Record<string, unknown> | undefined;
      if (!existing) {
        return NextResponse.json({ error: "Bookmark not found" }, { status: 404 });
      }
      const nextKind =
        body.kind !== undefined &&
        VALID_KINDS.has(String(body.kind) as ResourceBookmarkKind)
          ? String(body.kind)
          : String(existing.kind);
      const nextStatus =
        body.status !== undefined &&
        VALID_STATUSES.has(String(body.status) as ResourceBookmarkStatus)
          ? String(body.status)
          : String(existing.status);
      const nextTitle =
        body.title !== undefined
          ? String(body.title).trim().slice(0, 220) || String(existing.title)
          : String(existing.title);
      const nextAuthor =
        body.author !== undefined
          ? String(body.author).trim().slice(0, 140)
          : String(existing.author || "");
      const nextUrl =
        body.url !== undefined ? sanitizeHttpUrl(body.url) : String(existing.url || "");
      const nextNote =
        body.note !== undefined
          ? String(body.note).trim().slice(0, 800)
          : String(existing.note || "");
      const nextPinned =
        body.pinned !== undefined ? (body.pinned ? 1 : 0) : Number(existing.pinned);

      sqlite
        .prepare(
          `UPDATE resource_bookmarks
           SET kind = ?, title = ?, author = ?, url = ?, note = ?, status = ?, pinned = ?, updated_at = ?
           WHERE id = ?`
        )
        .run(nextKind, nextTitle, nextAuthor, nextUrl, nextNote, nextStatus, nextPinned, now, id);

      return NextResponse.json({ bookmarks: listBookmarks() });
    }

    const existing = sqlite
      .prepare("SELECT * FROM care_connections WHERE id = ?")
      .get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      return NextResponse.json({ error: "Connection not found" }, { status: 404 });
    }

    const nextName =
      body.name !== undefined
        ? String(body.name).trim().slice(0, 140) || String(existing.name)
        : String(existing.name);
    const nextRole =
      body.role !== undefined
        ? String(body.role).trim().slice(0, 140)
        : String(existing.role || "");
    const nextCadence =
      body.cadence !== undefined
        ? String(body.cadence).trim().slice(0, 140)
        : String(existing.cadence || "");
    const nextContactNote =
      body.contactNote !== undefined
        ? String(body.contactNote).trim().slice(0, 200)
        : String(existing.contact_note || "");
    const nextUrl =
      body.url !== undefined ? sanitizeHttpUrl(body.url) : String(existing.url || "");
    const nextNotes =
      body.notes !== undefined
        ? String(body.notes).trim().slice(0, 2000)
        : String(existing.notes || "");
    const nextSessionNotes =
      body.nextSessionNotes !== undefined
        ? String(body.nextSessionNotes).trim().slice(0, 2000)
        : String(existing.next_session_notes || "");
    const nextTagsJson =
      body.tags !== undefined
        ? JSON.stringify(sanitizeTags(body.tags))
        : String(existing.tags_json || "[]");
    const nextReachedOut =
      body.touchReachedOut === true
        ? now
        : body.lastReachedOutAt !== undefined
          ? body.lastReachedOutAt
            ? String(body.lastReachedOutAt)
            : null
          : existing.last_reached_out_at
            ? String(existing.last_reached_out_at)
            : null;
    const nextPinned =
      body.pinned !== undefined ? (body.pinned ? 1 : 0) : Number(existing.pinned);

    sqlite
      .prepare(
        `UPDATE care_connections
         SET name = ?, role = ?, cadence = ?, contact_note = ?, url = ?, notes = ?, next_session_notes = ?, tags_json = ?, last_reached_out_at = ?, pinned = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(
        nextName,
        nextRole,
        nextCadence,
        nextContactNote,
        nextUrl,
        nextNotes,
        nextSessionNotes,
        nextTagsJson,
        nextReachedOut,
        nextPinned,
        now,
        id
      );

    return NextResponse.json({ connections: listConnections() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const entity = searchParams.get("entity") === "bookmark" ? "bookmark" : "connection";
    const id = (searchParams.get("id") || "").trim();
    if (!id) {
      return NextResponse.json({ error: "Missing id" }, { status: 400 });
    }
    const sqlite = getSqlite();

    if (entity === "bookmark") {
      sqlite.prepare("DELETE FROM resource_bookmarks WHERE id = ?").run(id);
      return NextResponse.json({ bookmarks: listBookmarks() });
    }

    sqlite.prepare("DELETE FROM care_connections WHERE id = ?").run(id);
    return NextResponse.json({ connections: listConnections() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete" },
      { status: 500 }
    );
  }
}
