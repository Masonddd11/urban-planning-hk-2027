import { NextResponse } from "next/server";
import {
  getAdjacentConstraints,
  getLandUseMix,
  getTransitAccess,
  getZoneDetail,
} from "@/lib/spatial";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const zoneId = Number(id);

  if (!Number.isInteger(zoneId) || zoneId <= 0) {
    return NextResponse.json(
      { error: "invalid_zone_id" },
      { status: 400 },
    );
  }

  try {
    const zone = await getZoneDetail(zoneId);

    if (!zone) {
      return NextResponse.json({ error: "zone_not_found" }, { status: 404 });
    }

    const [landUseMix1km, landUseMix2km, adjacentConstraints, transitAccess] =
      await Promise.all([
        getLandUseMix(zoneId, 1000),
        getLandUseMix(zoneId, 2000),
        getAdjacentConstraints(zoneId),
        getTransitAccess(zoneId),
      ]);

    return NextResponse.json(
      {
        zone,
        landUseMix1km,
        landUseMix2km,
        adjacentConstraints,
        transitAccess,
      },
      {
        headers: {
          "Cache-Control":
            "public, s-maxage=3600, stale-while-revalidate=86400",
        },
      },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";

    return NextResponse.json(
      { error: "zone_unavailable", message },
      { status: 503 },
    );
  }
}
