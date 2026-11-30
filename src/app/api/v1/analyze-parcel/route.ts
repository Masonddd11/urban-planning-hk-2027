import { NextResponse } from "next/server";
import { z } from "zod";
import { generateAdvisor } from "@/lib/advisor";
import { checkRateLimit } from "@/lib/rate-limit";
import { buildSpatialContext } from "@/lib/spatial";

const bodySchema = z.object({
  parcelId: z.number().int().positive(),
  userQuery: z.string().max(800).optional(),
});

export async function POST(request: Request) {
  const limited = checkRateLimit(request, "analyze-parcel");

  if (!limited.ok) {
    return NextResponse.json(
      {
        error: "rate_limited",
        message: "Too many analyses in a short period. Try again shortly.",
      },
      { status: 429, headers: { "Retry-After": String(limited.retryAfter) } },
    );
  }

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
        message: "parcelId is required and must be a positive integer.",
      },
      { status: 400 },
    );
  }

  try {
    const context = await buildSpatialContext(parsed.data.parcelId);

    if (!context) {
      return NextResponse.json({ error: "zone_not_found" }, { status: 404 });
    }

    const advisor = await generateAdvisor(
      context,
      parsed.data.userQuery?.trim() ?? "",
    );

    return NextResponse.json({
      ...advisor,
      spatialContext: context,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";

    return NextResponse.json(
      { error: "advisor_unavailable", message },
      { status: 503 },
    );
  }
}
