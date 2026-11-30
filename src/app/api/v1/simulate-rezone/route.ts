import { NextResponse } from "next/server";
import { z } from "zod";
import { simulateRezone } from "@/lib/spatial";
import { ZONE_CATEGORIES, type ZoneCategoryKey } from "@/lib/zone-colors";

const categoryKeys = ZONE_CATEGORIES.map((category) => category.key) as [
  ZoneCategoryKey,
  ...ZoneCategoryKey[],
];

const bodySchema = z.object({
  parcelId: z.number().int().positive(),
  proposedCategory: z.enum(categoryKeys),
});

export async function POST(request: Request) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "invalid_request",
        message: "parcelId and a valid proposedCategory are required.",
      },
      { status: 400 },
    );
  }

  try {
    const result = await simulateRezone(
      parsed.data.parcelId,
      parsed.data.proposedCategory,
    );

    if (!result) {
      return NextResponse.json({ error: "zone_not_found" }, { status: 404 });
    }

    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";

    return NextResponse.json(
      { error: "simulation_unavailable", message },
      { status: 503 },
    );
  }
}
