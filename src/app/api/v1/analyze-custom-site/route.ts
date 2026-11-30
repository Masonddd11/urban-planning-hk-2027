import { NextResponse } from "next/server";
import { z } from "zod";
import { analyzeCustomSite } from "@/lib/site";

const ringSchema = z
  .array(z.tuple([z.number(), z.number()]))
  .min(3)
  .max(400);

const bodySchema = z.object({
  polygon: z.object({
    type: z.literal("Polygon"),
    coordinates: z.array(ringSchema).length(1),
  }),
  userQuery: z.string().max(2_000).optional().default(""),
});

const HONG_KONG_BOUNDS = {
  minLng: 113.7,
  maxLng: 114.6,
  minLat: 22.1,
  maxLat: 22.7,
};

export async function POST(request: Request) {
  let payload: unknown;

  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(payload);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_site", message: "Draw a closed polygon with 3–400 points." },
      { status: 400 },
    );
  }

  const ring = parsed.data.polygon.coordinates[0];

  const outOfBounds = ring.some(
    ([lng, lat]) =>
      lng < HONG_KONG_BOUNDS.minLng ||
      lng > HONG_KONG_BOUNDS.maxLng ||
      lat < HONG_KONG_BOUNDS.minLat ||
      lat > HONG_KONG_BOUNDS.maxLat,
  );

  if (outOfBounds) {
    return NextResponse.json(
      { error: "outside_hong_kong", message: "Site points must lie within Hong Kong." },
      { status: 400 },
    );
  }

  try {
    const analysis = await analyzeCustomSite(ring, parsed.data.userQuery);

    if (!analysis) {
      return NextResponse.json(
        { error: "site_analysis_failed" },
        { status: 400 },
      );
    }

    if (analysis.site.areaSqm < 100) {
      return NextResponse.json(
        { error: "site_too_small", message: "Draw a site of at least 100 m²." },
        { status: 400 },
      );
    }

    if (analysis.site.areaSqm > 5_000_000) {
      return NextResponse.json(
        {
          error: "site_too_large",
          message: "Custom sites are limited to 500 ha.",
        },
        { status: 400 },
      );
    }

    return NextResponse.json(analysis, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";

    return NextResponse.json(
      { error: "site_unavailable", message },
      { status: 503 },
    );
  }
}
