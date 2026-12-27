import { NextResponse } from "next/server";
import {
  getCouplesProfileDb,
  getCouplesSettingsDb,
  listCouplesSpacesDb,
  saveCouplesProfileDb,
} from "@/lib/couplesDb";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const settings = getCouplesSettingsDb();
    return NextResponse.json({
      profile: getCouplesProfileDb(),
      spaces: listCouplesSpacesDb(),
      activeSpaceId: settings.activeSpaceId,
      ourselvesHidden: settings.ourselvesHidden,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load names" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as {
      myName?: string;
      partnerName?: string;
      spaceId?: string | null;
      updatePartner?: boolean;
    };
    const profile = saveCouplesProfileDb(
      {
        myName: String(body.myName || ""),
        partnerName: String(body.partnerName || ""),
      },
      {
        spaceId: body.spaceId,
        updatePartner: body.updatePartner,
      }
    );
    const settings = getCouplesSettingsDb();
    return NextResponse.json({
      profile,
      spaces: listCouplesSpacesDb(),
      activeSpaceId: settings.activeSpaceId,
      ourselvesHidden: settings.ourselvesHidden,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save names" },
      { status: 500 }
    );
  }
}
