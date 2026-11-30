import { NextResponse } from "next/server";
import { z } from "zod";
import { generateDebate } from "@/lib/advisor-agents";
import { buildCustomSiteContext } from "@/lib/site";
import { buildSpatialContext } from "@/lib/spatial";

const ringSchema = z.array(z.tuple([z.number(), z.number()])).min(3).max(400);

const bodySchema = z.union([
  z.object({
    parcelId: z.number().int().positive(),
    userQuery: z.string().max(2_000).optional().default(""),
  }),
  z.object({
    polygon: z.object({
      type: z.literal("Polygon"),
      coordinates: z.array(ringSchema).length(1),
    }),
    userQuery: z.string().max(2_000).optional().default(""),
  }),
]);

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
      { error: "invalid_request", message: "Provide a parcelId or a drawn polygon." },
      { status: 400 },
    );
  }

  try {
    const context =
      "parcelId" in parsed.data
        ? await buildSpatialContext(parsed.data.parcelId)
        : (await buildCustomSiteContext(parsed.data.polygon.coordinates[0]))
            ?.context;

    if (!context) {
      return NextResponse.json(
        { error: "site_not_found", message: "No zoning context for this site." },
        { status: 404 },
      );
    }

    const debate = await generateDebate(context, parsed.data.userQuery);

    return NextResponse.json(debate, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";

    return NextResponse.json(
      { error: "debate_unavailable", message },
      { status: 503 },
    );
  }
}
