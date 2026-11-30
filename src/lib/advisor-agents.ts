import { z } from "zod";
import type { SpatialContext } from "./spatial";

/**
 * Three-lens planning review. One structured call (or a deterministic
 * fallback) produces economist, environmental and statutory perspectives plus
 * a consensus verdict, all grounded in the same SpatialContext as the advisor.
 */

export const debateSchema = z.object({
  economist: z.object({
    headline: z.string().max(120),
    assessment: z.string().max(900),
    points: z.array(z.string().max(240)).max(5),
  }),
  environmental: z.object({
    headline: z.string().max(120),
    assessment: z.string().max(900),
    points: z.array(z.string().max(240)).max(5),
  }),
  statutory: z.object({
    headline: z.string().max(120),
    assessment: z.string().max(900),
    points: z.array(z.string().max(240)).max(5),
  }),
  consensus: z.object({
    verdict: z.string().max(700),
    fit_score: z.number().min(0).max(100),
    conditions: z.array(z.string().max(240)).max(5),
  }),
});

export type DebateResult = z.infer<typeof debateSchema>;

export type DebateResponse = {
  provider: "gemini" | "openai" | "local-heuristic";
  model: string | null;
  debate: DebateResult;
  notice?: string;
};

const SYSTEM_PROMPT = `You are convening a three-lens Hong Kong planning review.
Return ONLY a JSON object matching the requested schema.
Ground every percentage, distance, slope and statutory statement in the supplied spatial_context.
Never invent transport links, permissions, approval history or plot ratios.
If the statutory lists are empty, say "Not loaded" rather than implying a use is permitted.
Keep each perspective distinct: economics, environment, statutory compliance. Do not repeat the same sentence in all three.`;

function jsonShape() {
  return `{
  "economist": { "headline": "short", "assessment": "paragraph", "points": ["point"] },
  "environmental": { "headline": "short", "assessment": "paragraph", "points": ["point"] },
  "statutory": { "headline": "short", "assessment": "paragraph", "points": ["point"] },
  "consensus": { "verdict": "paragraph", "fit_score": 0-100, "conditions": ["condition"] }
}`;
}

function buildPrompt(context: SpatialContext, userQuery: string) {
  return `Review this Hong Kong site through three lenses and return the JSON.

Spatial context:
${JSON.stringify(context, null, 2)}

User question:
${userQuery || "Assess the strongest development direction and the main constraints."}

Rules:
- economist: demand, employment/industrial mix, transit access and district balance.
- environmental: green/conservation share, buffers, slope and drainage/geotechnical screening.
- statutory: OZP Column 1/2 availability and the most likely pathway. Annotated or multi-zone sites return "Not loaded".
- consensus: one verdict, a 0-100 fit score, and at most five conditions.
Response JSON shape:
${jsonShape()}`;
}

function percent(context: SpatialContext, label: string) {
  return context.buffer1kmLandUsePct[label] ?? 0;
}

function buildFallback(context: SpatialContext, userQuery: string): DebateResult {
  const zone = context.targetParcel;
  const residential = percent(context, "Residential");
  const industrial = percent(context, "Industrial / I&T");
  const green = percent(context, "Green Belt / Agri");
  const transit = context.transitAccess;
  const slope = context.terrain.avgSlopeDeg;
  const column1 = context.statutoryNotes.column1AlwaysPermitted;
  const column2 = context.statutoryNotes.column2RequiresPermission;
  const hasLists = column1.length > 0 || column2.length > 0;

  const nearest =
    transit.nearestStopMeters === null
      ? "no bus-stop data is loaded"
      : `the nearest bus stop is ${transit.nearestStopMeters} m away and ${transit.stopsWithin500m} stop${transit.stopsWithin500m === 1 ? "" : "s"} sit within 500 m`;

  const employmentRead =
    industrial < 15
      ? "The 1 km area is under-indexed on employment floorspace, so new industrial or I&T capacity would improve the jobs-housing balance."
      : "The 1 km area already carries a meaningful industrial/employment presence, so new capacity competes with an established cluster.";

  const environmentalRisk =
    green > 25
      ? "Green/conservation coverage above 25% makes ecological and buffer scrutiny likely."
      : "Green-belt coverage is not dominant, but site drainage and edge conditions still need review.";

  const slopeRead =
    slope === null
      ? "Terrain is not loaded for this site."
      : `Average slope is ${slope.toFixed(1)}°, which ${
          slope >= 15
            ? "will drive formation and retaining costs"
            : "is not a first-order constraint"
        }.`;

  const statutoryRead = hasLists
    ? `The loaded Notes provide ${column1.length} Column 1 and ${column2.length} Column 2 uses; any recommendation outside those lists is a Section 12A question.`
    : "Column 1/2 lists are not loaded, so no use can be called permitted from this context.";

  const fit = Math.max(
    30,
    Math.min(
      90,
      Math.round(
        55 +
          (industrial < 15 ? 10 : 4) +
          (transit.nearestStopMeters !== null && transit.nearestStopMeters <= 500 ? 8 : 0) -
          (slope !== null && slope >= 20 ? 10 : 0) -
          (green > 40 ? 8 : 0),
      ),
    ),
  );

  const queryNote = userQuery.trim()
    ? `The brief answers: “${userQuery.trim()}”.`
    : "";

  return {
    economist: {
      headline: "Demand and district balance",
      assessment: `Within 1 km, ${residential.toFixed(1)}% of zoned area is residential and ${industrial.toFixed(1)}% is industrial/I&T. ${employmentRead} For access, ${nearest}. ${queryNote}`.trim(),
      points: [
        `${industrial.toFixed(1)}% industrial/I&T within 1 km`,
        transit.nearestStopMeters === null
          ? "Transit data unavailable"
          : `${transit.stopsWithin500m} bus stops within 500 m`,
        `${zone.areaHectares.toFixed(1)} ha site`,
      ],
    },
    environmental: {
      headline: "Environmental and site constraints",
      assessment: `${environmentalRisk} ${slopeRead} ${context.adjacentConstraints.length ? `Nearby constraints: ${context.adjacentConstraints.slice(0, 3).join("; ")}.` : "No statutory constraints were found within 250 m."}`,
      points: [
        `${green.toFixed(1)}% green/agriculture within 1 km`,
        slope === null ? "Terrain not loaded" : `Average slope ${slope.toFixed(1)}°`,
        `${context.adjacentConstraints.length} nearby constraint${context.adjacentConstraints.length === 1 ? "" : "s"}`,
      ],
    },
    statutory: {
      headline: "Statutory pathway",
      assessment: `${statutoryRead} ${
        zone.zoneCode === "Custom site"
          ? "This boundary crosses multiple zones, so permissions must be confirmed zone by zone."
          : `The parcel is zoned ${zone.zoneCode} under ${zone.planNo}.`
      }`,
      points: [
        hasLists ? `${column1.length} Column 1 uses loaded` : "Column 1 not loaded",
        hasLists ? `${column2.length} Column 2 uses loaded` : "Column 2 not loaded",
        "Advisory only — verify the current statutory plan",
      ],
    },
    consensus: {
      verdict: `${zone.zoneCode} is best treated as an employment-led opportunity where access and terrain allow; confirm the statutory pathway and environmental buffers before committing. ${slopeRead}`,
      fit_score: fit,
      conditions: [
        "Confirm the precise OZP annotation and latest Notes",
        "Test vehicle access, drainage and geotechnical feasibility",
        context.adjacentConstraints.length
          ? "Resolve the nearby statutory constraints"
          : "Verify that no unzoned constraint applies",
      ],
    },
  };
}

async function callOpenAI(
  context: SpatialContext,
  userQuery: string,
): Promise<{ debate: DebateResult; model: string }> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY is not configured.");

  const baseUrl = (
    process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1"
  ).replace(/\/$/, "");
  const model = process.env.OPENAI_MODEL ?? "gpt-4o-mini";

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: 0.3,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: buildPrompt(context, userQuery) },
      ],
    }),
    signal: AbortSignal.timeout(30_000),
  });

  if (!response.ok) throw new Error(`OpenAI request failed (${response.status}).`);

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = payload.choices?.[0]?.message?.content;
  if (!content) throw new Error("OpenAI returned an empty debate.");

  return { debate: debateSchema.parse(JSON.parse(content)), model };
}

async function callGemini(
  context: SpatialContext,
  userQuery: string,
): Promise<{ debate: DebateResult; model: string }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not configured.");

  const model = process.env.GEMINI_MODEL ?? "gemini-2.5-flash";

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ role: "user", parts: [{ text: buildPrompt(context, userQuery) }] }],
        generationConfig: {
          temperature: 0.3,
          responseMimeType: "application/json",
        },
      }),
      signal: AbortSignal.timeout(30_000),
    },
  );

  if (!response.ok) throw new Error(`Gemini request failed (${response.status}).`);

  const payload = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const content = payload.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!content) throw new Error("Gemini returned an empty debate.");

  return { debate: debateSchema.parse(JSON.parse(content)), model };
}

export async function generateDebate(
  context: SpatialContext,
  userQuery: string,
): Promise<DebateResponse> {
  const requested = (process.env.ADVISOR_PROVIDER ?? "auto").toLowerCase();
  const hasOpenAI = Boolean(process.env.OPENAI_API_KEY);
  const hasGemini = Boolean(process.env.GEMINI_API_KEY);
  const provider =
    requested === "openai" || requested === "gemini"
      ? requested
      : hasGemini
        ? "gemini"
        : hasOpenAI
          ? "openai"
          : "local";

  if (provider === "openai" || provider === "gemini") {
    try {
      const response =
        provider === "gemini"
          ? await callGemini(context, userQuery)
          : await callOpenAI(context, userQuery);

      return {
        provider,
        model: response.model,
        debate: response.debate,
      };
    } catch (error) {
      console.error(`Debate provider ${provider} failed`, error);

      return {
        provider: "local-heuristic",
        model: null,
        debate: buildFallback(context, userQuery),
        notice:
          "Live AI was unavailable, so this review was generated from deterministic PostGIS context.",
      };
    }
  }

  return {
    provider: "local-heuristic",
    model: null,
    debate: buildFallback(context, userQuery),
    notice:
      "No LLM key is configured. This three-lens review uses the deterministic fallback built from PostGIS context and the loaded OZP lists.",
  };
}
