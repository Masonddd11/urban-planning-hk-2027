import type { DebateResponse } from "./advisor-agents";
import type { AdvisorResponse } from "./advisor-schema";
import {
  MASSING_TEMPLATES,
  formatArea,
  formatCount,
  type MassingMetrics,
} from "./planning-math";

export type BriefInput = {
  kind: "parcel" | "site";
  title: string;
  planNo: string;
  zoneCode: string;
  areaHectares: number;
  composition: Array<{ label: string; percent: number }>;
  zones?: Array<{ zoneCode: string; planNo: string; sharePct: number }>;
  constraints: Array<{ zoneCode: string; distanceM: number }>;
  transit: {
    nearestStopMeters: number | null;
    stopsWithin500m: number;
    stopsWithin1km: number;
  };
  terrain: {
    avgSlopeDeg: number | null;
    maxSlopeDeg: number | null;
  };
  massing: MassingMetrics;
  advisor: AdvisorResponse | null;
  debate: DebateResponse | null;
  query: string;
  generatedAt: string;
};

const DISCLAIMER =
  "Exploratory planning insights only. Not legal advice or a Town Planning Board determination. Verify all permissions, plot ratios and height controls against the current statutory plan, the Board's latest Notes and the lease.";

const providerLabels: Record<string, string> = {
  gemini: "Gemini",
  openai: "OpenAI-compatible",
  "local-heuristic": "Grounded fallback",
};

function line(value: string | number | null | undefined) {
  return value === null || value === undefined || value === "" ? "—" : String(value);
}

export function buildFeasibilityBrief(input: BriefInput): string {
  const { massing } = input;
  const template = MASSING_TEMPLATES[massing.template];
  const parts: string[] = [];

  parts.push(`# Site feasibility brief — ${input.title}`);
  parts.push("");
  parts.push(`Generated ${input.generatedAt} · ${input.kind === "site" ? "Drawn site" : "OZP parcel"}`);
  parts.push("");
  parts.push(`> ${DISCLAIMER}`);
  parts.push("");

  parts.push("## Site");
  parts.push("");
  parts.push("| Field | Value |");
  parts.push("| --- | --- |");
  parts.push(`| Plan | ${line(input.planNo)} |`);
  parts.push(`| Zone | ${line(input.zoneCode)} |`);
  parts.push(`| Area | ${input.areaHectares.toFixed(2)} ha |`);
  parts.push(
    `| Nearest bus stop | ${input.transit.nearestStopMeters === null ? "Not loaded" : `${input.transit.nearestStopMeters} m`} |`,
  );
  parts.push(`| Stops within 500 m / 1 km | ${input.transit.stopsWithin500m} / ${input.transit.stopsWithin1km} |`);
  parts.push(
    `| Terrain | ${input.terrain.avgSlopeDeg === null ? "Not loaded" : `${input.terrain.avgSlopeDeg.toFixed(1)}° average, ${input.terrain.maxSlopeDeg?.toFixed(1) ?? "—"}° max`} |`,
  );
  parts.push("");

  if (input.query.trim()) {
    parts.push("## Question");
    parts.push("");
    parts.push(input.query.trim());
    parts.push("");
  }

  parts.push("## Land-use composition");
  parts.push("");
  for (const slice of input.composition) {
    parts.push(`- ${slice.label}: ${slice.percent.toFixed(1)}%`);
  }
  parts.push("");

  if (input.zones?.length) {
    parts.push("## Zones crossed");
    parts.push("");
    for (const zone of input.zones) {
      parts.push(
        `- ${zone.zoneCode} · ${zone.planNo} · ${zone.sharePct.toFixed(1)}% of site`,
      );
    }
    parts.push("");
    parts.push(
      "Statutory permissions are not merged across plans; confirm each plan's Notes separately.",
    );
    parts.push("");
  }

  if (input.constraints.length) {
    parts.push("## Adjacent constraints (250 m)");
    parts.push("");
    for (const constraint of input.constraints.slice(0, 8)) {
      parts.push(`- ${constraint.zoneCode} · ${constraint.distanceM} m`);
    }
    parts.push("");
  }

  parts.push("## Massing scenario");
  parts.push("");
  parts.push(`- Template: ${template.label} (${template.description})`);
  parts.push(`- Storeys: ${massing.heightM > 0 ? Math.round(massing.heightM / massing.floorToFloorM) : 0}`);
  parts.push(`- Site coverage: ${Math.round((massing.footprintSqm / Math.max(1, massing.siteAreaSqm)) * 100)}%`);
  parts.push(`- Footprint: ${formatArea(massing.footprintSqm)}`);
  parts.push(`- GFA: ${formatArea(massing.gfaSqm)}`);
  parts.push(`- Implied plot ratio: ${massing.plotRatio.toFixed(2)} (benchmark ${massing.benchmarkPlotRatio.toFixed(1)})`);
  parts.push(`- Height: ${Math.round(massing.heightM)} m`);
  const jobs = formatCount(massing.jobs, "job");
  const flats = formatCount(massing.flats, "flat");
  if (jobs) parts.push(`- Employment capacity: ≈ ${jobs}`);
  if (flats) parts.push(`- Housing capacity: ≈ ${flats}`);
  if (massing.exceedsBenchmark) {
    parts.push(
      "- **Above the indicative benchmark.** Confirm plot ratio and height restrictions in the plan and lease.",
    );
  }
  parts.push("");

  if (input.advisor) {
    parts.push(`## Planning advisor (${providerLabels[input.advisor.provider] ?? input.advisor.provider})`);
    parts.push("");
    parts.push(input.advisor.advisor.district_balance_assessment);
    parts.push("");
    for (const [index, use] of input.advisor.advisor.recommended_uses.entries()) {
      parts.push(`### ${index + 1}. ${use.use_name} — fit ${Math.round(use.fit_score)}`);
      parts.push("");
      parts.push(`- Pathway: ${use.statutory_pathway}`);
      parts.push(`- Rationale: ${use.rationale}`);
      for (const risk of use.key_risks) {
        parts.push(`- Risk: ${risk}`);
      }
      parts.push("");
    }
  }

  if (input.debate) {
    parts.push(`## Three-lens review (${providerLabels[input.debate.provider] ?? input.debate.provider})`);
    parts.push("");
    for (const key of ["economist", "environmental", "statutory"] as const) {
      const perspective = input.debate.debate[key];
      parts.push(`### ${perspective.headline}`);
      parts.push("");
      parts.push(perspective.assessment);
      parts.push("");
      for (const point of perspective.points) {
        parts.push(`- ${point}`);
      }
      parts.push("");
    }
    parts.push("### Consensus");
    parts.push("");
    parts.push(input.debate.debate.consensus.verdict);
    parts.push("");
    parts.push(`- Fit score: ${Math.round(input.debate.debate.consensus.fit_score)}`);
    for (const condition of input.debate.debate.consensus.conditions) {
      parts.push(`- Condition: ${condition}`);
    }
    parts.push("");
  }

  parts.push("---");
  parts.push("");
  parts.push(DISCLAIMER);
  parts.push("");

  return parts.join("\n");
}
