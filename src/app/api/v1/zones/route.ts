import { NextRequest, NextResponse } from "next/server";
import { getZonesInBbox } from "@/lib/spatial";

function parseBbox(value: string | null) {
  if (!value) return undefined;

  const parts = value.split(",").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isFinite(part))) {
    throw new Error("bbox must be four comma-separated numbers");
  }

  const [minLng, minLat, maxLng, maxLat] = parts;
  if (minLng >= maxLng || minLat >= maxLat) {
    throw new Error("bbox min values must be less than max values");
  }

  return { minLng, minLat, maxLng, maxLat };
}

export async function GET(request: NextRequest) {
  try {
    const bbox = parseBbox(request.nextUrl.searchParams.get("bbox"));
    const data = await getZonesInBbox(bbox);

    return NextResponse.json(data, {
      headers: {
        "Cache-Control":
          "public, s-maxage=3600, stale-while-revalidate=86400",
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";

    return NextResponse.json(
      { error: "zones_unavailable", message },
      { status: 503 },
    );
  }
}
