import { NextResponse } from "next/server";
import { getCouplesProfileDb, saveCouplesProfileDb } from "@/lib/couplesDb";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json({ profile: getCouplesProfileDb() });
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
    };
    const profile = saveCouplesProfileDb({
      myName: String(body.myName || ""),
      partnerName: String(body.partnerName || ""),
    });
    return NextResponse.json({ profile });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save names" },
      { status: 500 }
    );
  }
}
