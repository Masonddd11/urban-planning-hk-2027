import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { ozpZones, planningScenarios } from "@/db/schema";
import { advisorSchema } from "@/lib/advisor-schema";
import { buildSpatialContext } from "@/lib/spatial";

const bodySchema = z.object({
  parcelId: z.number().int().positive(),
  userQuery: z.string().max(800).optional().default(""),
  aiRecommendation: z.unknown(),
});

export async function GET() {
  try {
    const rows = await db
      .select({
        id: planningScenarios.id,
        parcelZoneId: planningScenarios.parcelZoneId,
        userQuery: planningScenarios.userQuery,
        spatialContext: planningScenarios.spatialContext,
        aiRecommendation: planningScenarios.aiRecommendation,
        createdAt: planningScenarios.createdAt,
        planNo: ozpZones.planNo,
        zoneCode: ozpZones.zoneCode,
      })
      .from(planningScenarios)
      .leftJoin(ozpZones, eq(planningScenarios.parcelZoneId, ozpZones.id))
      .orderBy(desc(planningScenarios.createdAt))
      .limit(20);

    return NextResponse.json({ scenarios: rows });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";

    return NextResponse.json(
      { error: "scenarios_unavailable", message },
      { status: 503 },
    );
  }
}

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
        message: "parcelId and a valid AI recommendation are required.",
      },
      { status: 400 },
    );
  }

  const recommendation = advisorSchema.safeParse(parsed.data.aiRecommendation);

  if (!recommendation.success) {
    return NextResponse.json(
      { error: "invalid_recommendation" },
      { status: 400 },
    );
  }

  try {
    const context = await buildSpatialContext(parsed.data.parcelId);

    if (!context) {
      return NextResponse.json({ error: "zone_not_found" }, { status: 404 });
    }

    const [saved] = await db
      .insert(planningScenarios)
      .values({
        parcelZoneId: parsed.data.parcelId,
        userQuery: parsed.data.userQuery,
        spatialContext: context,
        aiRecommendation: recommendation.data,
      })
      .returning({
        id: planningScenarios.id,
        createdAt: planningScenarios.createdAt,
      });

    return NextResponse.json({ scenario: saved }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";

    return NextResponse.json(
      { error: "scenario_save_failed", message },
      { status: 503 },
    );
  }
}
