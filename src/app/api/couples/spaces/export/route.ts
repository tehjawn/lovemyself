import { NextResponse } from "next/server";
import {
  getCouplesSpaceDb,
  listCouplesBundleDb,
  resolveActiveSpaceId,
} from "@/lib/couplesDb";
import { formatCouplesSpaceExport } from "@/lib/couplesExport";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const requestedSpaceId = searchParams.get("spaceId");
    const format = searchParams.get("format") === "markdown" ? "markdown" : "json";

    const spaceId = requestedSpaceId || resolveActiveSpaceId();
    if (!spaceId) {
      return NextResponse.json({ error: "No space found to export." }, { status: 404 });
    }

    const space = getCouplesSpaceDb(spaceId);
    const bundle = listCouplesBundleDb(spaceId);
    const exported = formatCouplesSpaceExport(bundle, space, format);

    return new NextResponse(exported.content, {
      status: 200,
      headers: {
        "Content-Type": exported.mime,
        "Content-Disposition": `attachment; filename="${exported.filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to export relationship space" },
      { status: 500 }
    );
  }
}
