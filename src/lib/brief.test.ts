import assert from "node:assert/strict";
import test from "node:test";
import type { DebateResponse } from "./advisor-agents";
import type { AdvisorResponse } from "./advisor-schema";
import { buildFeasibilityBrief, type BriefInput } from "./brief";
import { assessMassing } from "./planning-math";

const advisor: AdvisorResponse = {
  provider: "local-heuristic",
  model: null,
  advisor: {
    district_balance_assessment: "Industrial presence is meaningful.",
    recommended_uses: [
      {
        use_name: "Modern logistics",
        fit_score: 82,
        rationale: "Access and flat land suit logistics.",
        statutory_pathway: "Not loaded",
        key_risks: ["Confirm vehicle access."],
      },
    ],
    environmental_and_buffer_flags: ["GB within 200m"],
  },
};

const debate: DebateResponse = {
  provider: "local-heuristic",
  model: null,
  debate: {
    economist: { headline: "Demand", assessment: "Employment-led.", points: ["38% industrial"] },
    environmental: { headline: "Site", assessment: "Mostly flat.", points: ["Slope 3°"] },
    statutory: { headline: "Pathway", assessment: "Not loaded.", points: ["Check Notes"] },
    consensus: {
      verdict: "Proceed to feasibility.",
      fit_score: 78,
      conditions: ["Confirm access"],
    },
  },
};

function baseInput(): BriefInput {
  return {
    kind: "parcel",
    title: "S/STT/2 · OU",
    planNo: "S/STT/2",
    zoneCode: "OU",
    areaHectares: 70.06,
    composition: [{ label: "Industrial / I&T", percent: 38.2 }],
    constraints: [{ zoneCode: "GB", distanceM: 200 }],
    transit: { nearestStopMeters: 325, stopsWithin500m: 8, stopsWithin1km: 27 },
    terrain: { avgSlopeDeg: 2.7, maxSlopeDeg: 30.2 },
    massing: assessMassing({
      siteAreaSqm: 700_600,
      template: "logistics",
      storeys: 6,
      coveragePct: 55,
    }),
    advisor,
    debate,
    query: "Is logistics viable?",
    generatedAt: "2026-12-01T00:00:00.000Z",
  };
}

test("brief contains the site, massing and advisor sections", () => {
  const input = baseInput();
  const text = buildFeasibilityBrief(input);

  assert.match(text, /# Site feasibility brief/);
  assert.match(text, /## Site/);
  assert.match(text, /## Land-use composition/);
  assert.match(text, /## Massing scenario/);
  assert.match(text, /GFA/);
  assert.match(text, /Implied plot ratio/);
  assert.match(text, /## Planning advisor/);
  assert.match(text, /## Three-lens review/);
  assert.match(text, /Consensus/);
  assert.match(
    text,
    new RegExp(`Employment capacity: ≈ ${input.massing.jobs?.toLocaleString()} jobs`),
  );
  assert.match(text, /Not legal advice/);
  assert.doesNotMatch(text, /undefined/);
});

test("a drawn site lists the zones crossed and the unzoned share", () => {
  const input = baseInput();
  input.kind = "site";
  input.title = "Drawn boundary · 145.7 ha";
  input.zones = [
    { zoneCode: "OU", planNo: "S/STT/2", sharePct: 36.9 },
    { zoneCode: "V", planNo: "S/STT/2", sharePct: 23.3 },
  ];

  const text = buildFeasibilityBrief(input);

  assert.match(text, /## Zones crossed/);
  assert.match(text, /OU · S\/STT\/2 · 36\.9%/);
  assert.match(text, /permissions are not merged across plans/);
});

test("residential capacity is reported as flats, not jobs", () => {
  const input = baseInput();
  input.massing = assessMassing({
    siteAreaSqm: 10_000,
    template: "residential",
    storeys: 28,
    coveragePct: 30,
  });

  const text = buildFeasibilityBrief(input);

  assert.match(text, /Housing capacity: ≈ 1,200 flats/);
  assert.doesNotMatch(text, /Employment capacity/);
  assert.match(text, /Above the indicative benchmark/);
});
