import { NextResponse } from "next/server";
import {
  addCouplesAppreciationDb,
  addCouplesAssessmentDb,
  addCouplesLoopDb,
  addCouplesPassRevealDb,
  addCouplesPracticeDb,
  addCouplesPulseDb,
  deleteCouplesAppreciationDb,
  deleteCouplesLoopDb,
  deleteCouplesPassRevealDb,
  listCouplesBundleDb,
  togglePinCouplesAppreciationDb,
  updateCouplesLoopDb,
  updateCouplesPracticeFeelingDb,
} from "@/lib/couplesDb";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const spaceId = searchParams.get("spaceId");
    return NextResponse.json(listCouplesBundleDb(spaceId));
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load couples space" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const entity = String(body.entity || "");
    const spaceId = body.spaceId ? String(body.spaceId) : null;

    if (entity === "pulse") {
      const record = addCouplesPulseDb({ ...body, spaceId });
      return NextResponse.json(
        { id: record.id, record, bundle: listCouplesBundleDb(spaceId) },
        { status: 201 }
      );
    }
    if (entity === "assessment") {
      const record = addCouplesAssessmentDb({ ...body, spaceId });
      return NextResponse.json(
        { id: record.id, record, bundle: listCouplesBundleDb(spaceId) },
        { status: 201 }
      );
    }
    if (entity === "appreciation") {
      if (!String(body.title || "").trim()) {
        return NextResponse.json({ error: "Write a short appreciation first." }, { status: 400 });
      }
      const record = addCouplesAppreciationDb({ ...body, spaceId });
      return NextResponse.json(
        { id: record.id, record, bundle: listCouplesBundleDb(spaceId) },
        { status: 201 }
      );
    }
    if (entity === "loop") {
      if (!String(body.title || "").trim()) {
        return NextResponse.json({ error: "Give this loop a short name first." }, { status: 400 });
      }
      const record = addCouplesLoopDb({ ...body, spaceId });
      return NextResponse.json(
        { id: record.id, record, bundle: listCouplesBundleDb(spaceId) },
        { status: 201 }
      );
    }
    if (entity === "practice") {
      const record = addCouplesPracticeDb({ ...body, spaceId });
      return NextResponse.json(
        { id: record.id, record, bundle: listCouplesBundleDb(spaceId) },
        { status: 201 }
      );
    }
    if (entity === "pass_reveal") {
      if (!String(body.partnerAAnswer || "").trim() || !String(body.partnerBAnswer || "").trim()) {
        return NextResponse.json(
          { error: "Both partners need to share an answer first." },
          { status: 400 }
        );
      }
      const record = addCouplesPassRevealDb({ ...body, spaceId });
      return NextResponse.json(
        { id: record.id, record, bundle: listCouplesBundleDb(spaceId) },
        { status: 201 }
      );
    }

    return NextResponse.json({ error: "Unknown entity" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save item" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const entity = String(body.entity || "");
    const id = String(body.id || "").trim();
    const spaceId = body.spaceId ? String(body.spaceId) : null;
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

    if (entity === "appreciation" && body.action === "toggle_pin") {
      togglePinCouplesAppreciationDb(id);
      return NextResponse.json({ ok: true, bundle: listCouplesBundleDb(spaceId) });
    }
    if (entity === "loop") {
      updateCouplesLoopDb(id, body);
      return NextResponse.json({ ok: true, bundle: listCouplesBundleDb(spaceId) });
    }
    if (entity === "practice" && body.feeling) {
      updateCouplesPracticeFeelingDb(id, String(body.feeling));
      return NextResponse.json({ ok: true, bundle: listCouplesBundleDb(spaceId) });
    }

    return NextResponse.json({ error: "Unsupported update" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update item" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const entity = searchParams.get("entity") || "";
    const id = searchParams.get("id") || "";
    const spaceId = searchParams.get("spaceId");
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

    if (entity === "appreciation") {
      deleteCouplesAppreciationDb(id);
      return NextResponse.json({ deleted: true, bundle: listCouplesBundleDb(spaceId) });
    }
    if (entity === "loop") {
      deleteCouplesLoopDb(id);
      return NextResponse.json({ deleted: true, bundle: listCouplesBundleDb(spaceId) });
    }
    if (entity === "pass_reveal") {
      deleteCouplesPassRevealDb(id);
      return NextResponse.json({ deleted: true, bundle: listCouplesBundleDb(spaceId) });
    }

    return NextResponse.json({ error: "Unsupported delete" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete item" },
      { status: 500 }
    );
  }
}
