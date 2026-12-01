import {
  advisorSchema,
  type AdvisorResult,
  type AdvisorResponse,
} from "./advisor-schema";
import type { SpatialContext } from "./spatial";

type Pathway = AdvisorResult["recommended_uses"][number]["statutory_pathway"];

const SYSTEM_PROMPT = `You are a Hong Kong statutory planning analyst.
Return ONLY a JSON object matching the requested schema.
Ground every area percentage, zone code, and statutory permission solely in the supplied spatial_context.
Never invent transport links, building heights, plot ratios, or permissions.
If a statutory list is empty, do not claim a use is permitted: use "Not loaded".
Keep recommendations exploratory and non-legal.
The parcel is in Hong Kong; use hectares and metres consistently.`;

function jsonSchemaDescription() {
  return `{
  "district_balance_assessment": "one short paragraph",
  "recommended_uses": [
    {
      "use_name": "candidate land use",
      "fit_score": 0-100,
      "rationale": "why this fits, citing supplied metrics",
      "statutory_pathway": "Column 1 Permitted" | "Section 16 Permission" | "Section 12A Rezoning" | "Not loaded",
      "key_risks": ["risk"]
    }
  ],
  "environmental_and_buffer_flags": ["flag"]
}`;
}

function buildUserPrompt(context: SpatialContext, userQuery: string) {
  return `Analyze this Hong Kong OZP parcel and answer the user's question.
Spatial context:
${JSON.stringify(context, null, 2)}

User question:
${userQuery || "Recommend the strongest candidate land uses and the likely statutory pathway."}

Return 1–3 recommended uses ranked by fit_score. Cite the supplied 1 km / 2 km percentages in the rationale.
transit_access is the only transport evidence supplied: it counts bus stops, not rail, ferries or service frequency. Do not mention an MTR station unless the context names one.
terrain.avg_slope_deg is a screening value from a 5 m DTM that includes vegetation and elevated roads. Do not describe it as a geotechnical or engineering assessment.
If the user asks for a specific use, include it only if it is plausible from the context.
Response JSON shape:
${jsonSchemaDescription()}`;
}

function normalize(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Bidirectional, word-boundary matching between a Notes list entry and a
 * model-proposed use. The model often phrases a use more specifically than the
 * schedule ("High-density residential (flats)" vs "Flat"), so a one-way
 * substring check produces false Section 12A pathways.
 */
export function matchStatutoryUse(list: string[], useName: string) {
  const name = normalize(useName);
  if (!name) return false;

  return list.some((item) => {
    const entry = normalize(item);
    if (!entry) return false;
    if (entry === name || entry.includes(name)) return true;

    const pattern = new RegExp(`\\b${escapeRegex(entry)}(?:s|es)?\\b`);
    return pattern.test(name);
  });
}

function pathwayForUse(context: SpatialContext, useName: string): Pathway {
  const column1 = context.statutoryNotes.column1AlwaysPermitted;
  const column2 = context.statutoryNotes.column2RequiresPermission;

  if (!column1.length && !column2.length) return "Not loaded";

  if (matchStatutoryUse(column1, useName)) {
    return "Column 1 Permitted";
  }

  if (matchStatutoryUse(column2, useName)) {
    return "Section 16 Permission";
  }

  return "Section 12A Rezoning";
}

function reconcilePathways(
  context: SpatialContext,
  result: AdvisorResult,
): AdvisorResult {
  const hasLoadedLists =
    context.statutoryNotes.column1AlwaysPermitted.length > 0 ||
    context.statutoryNotes.column2RequiresPermission.length > 0;

  return {
    ...result,
    recommended_uses: result.recommended_uses.map((use) => ({
      ...use,
      statutory_pathway: hasLoadedLists
        ? pathwayForUse(context, use.use_name)
        : "Not loaded",
    })),
  };
}

function percent(context: SpatialContext, label: string) {
  return context.buffer1kmLandUsePct[label] ?? 0;
}

function buildHeuristicAdvisor(
  context: SpatialContext,
  userQuery: string,
): AdvisorResult {
  const zone = context.targetParcel;
  const residential = percent(context, "Residential");
  const industrial = percent(context, "Industrial / I&T");
  const green = percent(context, "Green Belt / Agri");
  const commercial = percent(context, "Commercial / Mixed");
  const community = percent(context, "G/IC");
  const openSpace = percent(context, "Open Space");
  const transit = context.transitAccess;
  const nearestStop = transit.nearestStopMeters;

  const transitAdjustment =
    nearestStop === null
      ? 0
      : nearestStop <= 300
        ? 5
        : nearestStop <= 800
          ? 2
          : nearestStop <= 1200
            ? -3
            : -8;

  const transitRisk =
    nearestStop === null
      ? "No bus stop data is loaded for this parcel; treat public transport access as unverified."
      : nearestStop > 1200
        ? `The nearest bus stop is ${nearestStop} m away; confirm the walking route and service frequency before assuming transit-oriented demand.`
        : null;

  const transitSentence =
    nearestStop === null
      ? "Public transport access is not available in the loaded dataset."
      : `The nearest bus stop is ${nearestStop} m from the ${
          zone.zoneCode === "Custom site" ? "site" : "zone"
        } boundary, with ${transit.stopsWithin500m} stop${transit.stopsWithin500m === 1 ? "" : "s"} within 500 m.`;

  const slope = context.terrain.avgSlopeDeg;
  const maxSlope = context.terrain.maxSlopeDeg;
  const steepSite = slope !== null && slope >= 15;

  const terrainSentence =
    slope === null
      ? "Terrain is not loaded for this parcel."
      : `Terrain averages ${slope.toFixed(1)}° slope${
          maxSlope !== null ? ` (max ${maxSlope.toFixed(1)}°)` : ""
        } at ${context.terrain.meanElevationM?.toFixed(0) ?? "unknown"} m elevation.`;

  const terrainRisk = steepSite
    ? `Average slope of ${slope?.toFixed(1)}° will drive formation, retaining structures and access costs; confirm geotechnical and drainage feasibility.`
    : null;

  const heavyFootprintUse =
    /logistic|industrial|campus|office|mixed|hotel|multi-storey|warehouse/i;

  const terrainAdjustment = (useName: string) => {
    if (!steepSite || slope === null) return 0;
    if (!heavyFootprintUse.test(useName)) return 0;
    return slope >= 20 ? -10 : -6;
  };

  let candidates: Array<{ use_name: string; baseScore: number; risk: string }>;

  if (zone.zoneCategory === "residential") {
    candidates = [
      {
        use_name: "Community facility / clinic",
        baseScore: 68 + (community < 10 ? 8 : 0),
        risk:
          "May need a Section 16 application and a transport / pedestrian impact review.",
      },
      {
        use_name: "Shop and services serving the neighbourhood",
        baseScore: 62 + (commercial < 12 ? 6 : 0),
        risk: "Retail viability and local traffic / loading impacts need testing.",
      },
      {
        use_name: "Residential institution",
        baseScore: 60,
        risk: "Institutional management and lease / building control requirements apply.",
      },
    ];
  } else if (zone.zoneCategory === "industrial") {
    candidates = [
      {
        use_name: "Modern logistics / multi-storey industrial",
        baseScore: 78,
        risk:
          "Heavy vehicle access, loading bays and surrounding road capacity must be confirmed.",
      },
      {
        use_name: "I&T R&D campus",
        baseScore: 70,
        risk:
          "Requires an employment-node rationale and may need a rezoning if not a Column 1/2 use.",
      },
      {
        use_name: "Industrial support / training centre",
        baseScore: 62,
        risk: "Confirm the precise annotated use and any wholesale-conversion limits.",
      },
    ];
  } else if (zone.zoneCategory === "commercial") {
    candidates = [
      {
        use_name: "Office and services",
        baseScore: 76,
        risk: "Check the commercial sub-area intention and local infrastructure capacity.",
      },
      {
        use_name: "Hotel / visitor accommodation",
        baseScore: 64,
        risk: "Tourism demand and any plan-specific restrictions need validation.",
      },
      {
        use_name: "Mixed commercial / community uses",
        baseScore: 62,
        risk: "Mixed-use interfaces and G/IC provision need design testing.",
      },
    ];
  } else if (zone.zoneCategory === "gic") {
    candidates = [
      {
        use_name: "Community health / clinic facility",
        baseScore: 76,
        risk: "Confirm the specific G/IC annotation and service catchment.",
      },
      {
        use_name: "Education / training facility",
        baseScore: 70,
        risk: "School place planning and transport access need review.",
      },
      {
        use_name: "Open-space / recreation use",
        baseScore: 62 + (openSpace < 10 ? 5 : 0),
        risk: "Loss of planned G/IC capacity may be resisted.",
      },
    ];
  } else if (zone.zoneCategory === "green") {
    candidates = [
      {
        use_name: "Conservation / nature park",
        baseScore: 80,
        risk:
          "There is a general presumption against development; ecological impact assessment is likely.",
      },
      {
        use_name: "Low-impact recreation / visitor centre",
        baseScore: 64,
        risk:
          "Scale, access and countryside / conservation policy constraints apply.",
      },
      {
        use_name: "I&T or logistics development",
        baseScore: 52,
        risk:
          "Would require a Section 12A rezoning and would face strong environmental scrutiny.",
      },
    ];
  } else if (zone.zoneCategory === "open-space") {
    candidates = [
      {
        use_name: "Public open space / recreation",
        baseScore: 82,
        risk: "Confirm the open-space annotation and maintenance responsibilities.",
      },
      {
        use_name: "Community facility integrated with open space",
        baseScore: 64,
        risk: "Built form and loss of open space need careful justification.",
      },
    ];
  } else {
    candidates = [
      {
        use_name: "I&T / advanced manufacturing",
        baseScore: industrial < 15 ? 76 : 64,
        risk:
          "Annotated OU uses may already constrain the site; a Section 12A rezoning may be required.",
      },
      {
        use_name: "Modern logistics / multi-storey industrial",
        baseScore: industrial < 20 ? 72 : 60,
        risk:
          "Heavy vehicle access and buffer / environmental impacts need testing.",
      },
      {
        use_name: "Low-density residential",
        baseScore: residential < 30 ? 58 : 48,
        risk:
          "Residential conversion would need a rezoning and supporting infrastructure.",
      },
    ];
  }

  const query = userQuery.toLowerCase();
  const queryBoost = (name: string) => {
    const keywords = name.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    return keywords.some((keyword) => query.includes(keyword)) ? 6 : 0;
  };

  const recommendedUses = candidates.map((candidate, index) => {
    const pathway = pathwayForUse(context, candidate.use_name);
    const fit = Math.max(
      25,
      Math.min(
        95,
        Math.round(
          candidate.baseScore +
            queryBoost(candidate.use_name) +
            transitAdjustment +
            terrainAdjustment(candidate.use_name) -
            index * 2,
        ),
      ),
    );

    const risks = [candidate.risk];
    if (transitRisk) risks.push(transitRisk);
    if (terrainRisk && heavyFootprintUse.test(candidate.use_name)) {
      risks.push(terrainRisk);
    }

    return {
      use_name: candidate.use_name,
      fit_score: fit,
      rationale: `${zone.zoneCode} is ${zone.areaHectares.toFixed(
        1,
      )} ha. The 1 km mix is ${residential.toFixed(
        1,
      )}% residential, ${industrial.toFixed(
        1,
      )}% industrial/I&T, ${green.toFixed(
        1,
      )}% green/agriculture, and ${community.toFixed(
        1,
      )}% G/IC. ${transitSentence} ${terrainSentence} This option is ranked for the supplied context; verify the precise annotation and access constraints.`,
      statutory_pathway: pathway,
      key_risks: risks,
    };
  });

  return {
    district_balance_assessment: `Within 1 km, ${residential.toFixed(
      1,
    )}% of the zoned area is residential and ${industrial.toFixed(
      1,
    )}% is industrial/I&T. ${
      industrial < 15
        ? "The immediate area is under-indexed on employment/industrial floorspace relative to housing."
        : "The area already has a meaningful industrial/employment presence."
    } ${green > 25 ? "Green/conservation constraints are significant." : "Green-belt coverage is not dominant."} ${transitSentence} ${terrainSentence}`,
    recommended_uses: recommendedUses,
    environmental_and_buffer_flags: context.adjacentConstraints.slice(0, 5),
  };
}

async function callOpenAI(
  context: SpatialContext,
  userQuery: string,
): Promise<{ result: AdvisorResult; model: string }> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY is not configured.");

  const baseUrl = (process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1").replace(
    /\/$/,
    "",
  );
  const model = process.env.OPENAI_MODEL ?? "gpt-4o-mini";

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: buildUserPrompt(context, userQuery) },
      ],
    }),
    signal: AbortSignal.timeout(25_000),
  });

  if (!response.ok) {
    throw new Error(`OpenAI request failed (${response.status}).`);
  }

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = payload.choices?.[0]?.message?.content;

  if (!content) throw new Error("OpenAI returned an empty response.");

  return {
    result: advisorSchema.parse(JSON.parse(content)),
    model,
  };
}

async function callGemini(
  context: SpatialContext,
  userQuery: string,
): Promise<{ result: AdvisorResult; model: string }> {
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
        contents: [
          {
            role: "user",
            parts: [{ text: buildUserPrompt(context, userQuery) }],
          },
        ],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: "application/json",
        },
      }),
      signal: AbortSignal.timeout(25_000),
    },
  );

  if (!response.ok) {
    throw new Error(`Gemini request failed (${response.status}).`);
  }

  const payload = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const content = payload.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!content) throw new Error("Gemini returned an empty response.");

  return {
    result: advisorSchema.parse(JSON.parse(content)),
    model,
  };
}

export async function generateAdvisor(
  context: SpatialContext,
  userQuery: string,
): Promise<AdvisorResponse> {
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
        advisor: reconcilePathways(context, response.result),
      };
    } catch (error) {
      console.error(`Advisor provider ${provider} failed`, error);

      return {
        provider: "local-heuristic",
        model: null,
        advisor: buildHeuristicAdvisor(context, userQuery),
        notice:
          "Live AI was unavailable, so this result was generated from deterministic PostGIS context. Verify the statutory lists before relying on a pathway.",
      };
    }
  }

  return {
    provider: "local-heuristic",
    model: null,
    advisor: buildHeuristicAdvisor(context, userQuery),
    notice:
      "No LLM key is configured. This grounded fallback uses the PostGIS metrics and loaded OZP lists; add GEMINI_API_KEY or OPENAI_API_KEY for live advisory output.",
  };
}
