import { NextResponse } from "next/server";
import { findTopCandidateSites, scannerFiltersSchema } from "@/lib/scanner-query";

export async function POST(request: Request) {
  let payload: unknown;

  try {
    payload = await request.json();
  } catch {
    payload = {};
  }

  const parsed = scannerFiltersSchema.safeParse(payload);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_filters", message: "Check the scanner filters." },
      { status: 400 },
    );
  }

  try {
    const sites = await findTopCandidateSites(parsed.data);

    return NextResponse.json(
      { sites, filters: parsed.data },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";

    return NextResponse.json(
      { error: "scanner_unavailable", message },
      { status: 503 },
    );
  }
}
