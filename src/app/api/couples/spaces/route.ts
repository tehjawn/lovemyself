import { NextResponse } from "next/server";
import {
  archiveCouplesSpaceDb,
  createCouplesSpaceDb,
  deleteCouplesSpaceDb,
  getCouplesSettingsDb,
  listCouplesBundleDb,
  listCouplesSpacesDb,
  restoreCouplesSpaceDb,
  setActiveCouplesSpaceDb,
  setOurselvesHiddenDb,
  updateCouplesSpaceDb,
} from "@/lib/couplesDb";

export const dynamic = "force-dynamic";

function buildSpacesResponse(extra?: Record<string, unknown>) {
  const settings = getCouplesSettingsDb();
  const spaces = listCouplesSpacesDb();
  const bundle = listCouplesBundleDb(settings.activeSpaceId || null);
  return {
    spaces,
    activeSpaceId: settings.activeSpaceId,
    ourselvesHidden: settings.ourselvesHidden,
    myName: settings.myName,
    profile: bundle.profile,
    bundle,
    ...extra,
  };
}

export async function GET() {
  try {
    return NextResponse.json(buildSpacesResponse());
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load spaces" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      action?: string;
      spaceId?: string;
      partnerName?: string;
      label?: string;
      makeActive?: boolean;
      hidden?: boolean;
    };

    const action = String(body.action || "");

    if (action === "create") {
      const created = createCouplesSpaceDb({
        partnerName: body.partnerName || "",
        label: body.label || "",
        makeActive: body.makeActive !== false,
      });
      return NextResponse.json(buildSpacesResponse({ created }), { status: 201 });
    }

    if (action === "select") {
      const spaceId = String(body.spaceId || "").trim();
      if (!spaceId) {
        return NextResponse.json({ error: "Missing spaceId" }, { status: 400 });
      }
      const selected = setActiveCouplesSpaceDb(spaceId);
      if (!selected) {
        return NextResponse.json({ error: "Space not found" }, { status: 404 });
      }
      return NextResponse.json(buildSpacesResponse({ selected }));
    }

    if (action === "update") {
      const spaceId = String(body.spaceId || "").trim();
      if (!spaceId) {
        return NextResponse.json({ error: "Missing spaceId" }, { status: 400 });
      }
      const updated = updateCouplesSpaceDb(spaceId, {
        partnerName: body.partnerName,
        label: body.label,
      });
      if (!updated) {
        return NextResponse.json({ error: "Space not found" }, { status: 404 });
      }
      return NextResponse.json(buildSpacesResponse({ updated }));
    }

    if (action === "archive") {
      const spaceId = String(body.spaceId || "").trim();
      if (!spaceId) {
        return NextResponse.json({ error: "Missing spaceId" }, { status: 400 });
      }
      archiveCouplesSpaceDb(spaceId);
      return NextResponse.json(buildSpacesResponse({ archived: spaceId }));
    }

    if (action === "restore") {
      const spaceId = String(body.spaceId || "").trim();
      if (!spaceId) {
        return NextResponse.json({ error: "Missing spaceId" }, { status: 400 });
      }
      const restored = restoreCouplesSpaceDb(spaceId, body.makeActive !== false);
      if (!restored) {
        return NextResponse.json({ error: "Space not found" }, { status: 404 });
      }
      return NextResponse.json(buildSpacesResponse({ restored }));
    }

    if (action === "toggle_hidden") {
      setOurselvesHiddenDb(Boolean(body.hidden));
      return NextResponse.json(buildSpacesResponse());
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update relationship spaces" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const spaceId = String(searchParams.get("spaceId") || "").trim();
    if (!spaceId) {
      return NextResponse.json({ error: "Missing spaceId" }, { status: 400 });
    }
    deleteCouplesSpaceDb(spaceId);
    return NextResponse.json(buildSpacesResponse({ deleted: spaceId }));
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete space" },
      { status: 500 }
    );
  }
}
