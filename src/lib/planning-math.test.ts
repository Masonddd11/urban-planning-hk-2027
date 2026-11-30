import assert from "node:assert/strict";
import test from "node:test";
import {
  assessMassing,
  formatArea,
  formatCount,
  MAX_COVERAGE_PCT,
  MAX_STOREYS,
  MIN_COVERAGE_PCT,
  MIN_STOREYS,
  MASSING_TEMPLATES,
  ringAreaSqm,
  templateDefaults,
  templateForCategory,
} from "./planning-math";

test("logistics massing computes footprint, GFA, plot ratio and jobs", () => {
  const metrics = assessMassing({
    siteAreaSqm: 10_000,
    template: "logistics",
    storeys: 10,
    coveragePct: 50,
  });

  assert.equal(metrics.footprintSqm, 5_000);
  assert.equal(metrics.gfaSqm, 50_000);
  assert.equal(metrics.plotRatio, 5);
  assert.equal(metrics.heightM, 60);
  assert.equal(metrics.jobs, 500);
  assert.equal(metrics.flats, null);
  assert.equal(metrics.exceedsBenchmark, false);
});

test("residential flags an indicative benchmark breach", () => {
  const metrics = assessMassing({
    siteAreaSqm: 10_000,
    template: "residential",
    storeys: 28,
    coveragePct: 30,
  });

  assert.equal(metrics.footprintSqm, 3_000);
  assert.equal(metrics.gfaSqm, 84_000);
  assert.equal(metrics.plotRatio, 8.4);
  assert.equal(metrics.heightM, 88.2);
  assert.equal(metrics.flats, 1_200);
  assert.equal(metrics.jobs, null);
  assert.equal(metrics.exceedsBenchmark, true);
  assert.equal(metrics.benchmarkPlotRatio, MASSING_TEMPLATES.residential.benchmarkPlotRatio);
});

test("mixed use splits capacity between flats and jobs", () => {
  const metrics = assessMassing({
    siteAreaSqm: 10_000,
    template: "mixed",
    storeys: 10,
    coveragePct: 40,
  });

  assert.equal(metrics.gfaSqm, 40_000);
  assert.equal(metrics.jobs, 355);
  assert.equal(metrics.flats, 342);
});

test("storeys and coverage are clamped to the supported range", () => {
  const low = assessMassing({
    siteAreaSqm: 4_000,
    template: "i&t",
    storeys: 0,
    coveragePct: 1,
  });

  assert.equal(low.plotRatio, 0.05);
  assert.equal(low.gfaSqm, 200);

  const high = assessMassing({
    siteAreaSqm: 4_000,
    template: "i&t",
    storeys: 500,
    coveragePct: 500,
  });

  // Clamped to 80 storeys and 100% coverage.
  assert.equal(high.gfaSqm, 4_000 * MAX_STOREYS);
  assert.equal(high.plotRatio, MAX_STOREYS);
  assert.equal(high.heightM, MAX_STOREYS * MASSING_TEMPLATES["i&t"].floorToFloorM);

  assert.equal(MIN_STOREYS, 1);
  assert.equal(MAX_COVERAGE_PCT, 100);
  assert.ok(MIN_COVERAGE_PCT > 0);
});

test("a zero-area site never produces NaN", () => {
  const metrics = assessMassing({
    siteAreaSqm: 0,
    template: "logistics",
    storeys: 5,
    coveragePct: 50,
  });

  assert.equal(metrics.plotRatio, 0);
  assert.equal(metrics.gfaSqm, 0);
  assert.equal(metrics.jobs, 0);
  assert.ok(Number.isFinite(metrics.heightM));
});

test("floor-to-floor override wins over the template default", () => {
  const metrics = assessMassing({
    siteAreaSqm: 5_000,
    template: "logistics",
    storeys: 4,
    coveragePct: 50,
    floorToFloorM: 7.5,
  });

  assert.equal(metrics.heightM, 30);
  assert.equal(metrics.floorToFloorM, 7.5);
});

test("templates map from the seeded zone categories", () => {
  assert.equal(templateForCategory("industrial"), "logistics");
  assert.equal(templateForCategory("gic"), "i&t");
  assert.equal(templateForCategory("residential"), "residential");
  assert.equal(templateForCategory("commercial"), "mixed");
  assert.equal(templateForCategory("green"), "mixed");
  assert.equal(templateForCategory("undetermined"), "mixed");
});

test("template defaults match the published presets", () => {
  for (const key of Object.keys(MASSING_TEMPLATES) as Array<
    keyof typeof MASSING_TEMPLATES
  >) {
    const defaults = templateDefaults(key);
    assert.equal(defaults.storeys, MASSING_TEMPLATES[key].defaultStoreys);
    assert.equal(defaults.coveragePct, MASSING_TEMPLATES[key].defaultCoveragePct);
  }
});

test("formatters keep units readable", () => {
  assert.equal(formatArea(5_000), "5,000 m²");
  assert.equal(formatArea(25_000), "25k m²");
  assert.equal(formatArea(2_500_000), "2.50M m²");
  assert.equal(formatCount(1, "job"), "1 job");
  assert.equal(formatCount(500, "job"), "500 jobs");
  assert.equal(formatCount(null, "job"), null);
});

test("drawn ring area approximates a known metre square", () => {
  // 0.001° of latitude ≈ 110.6 m; 0.001° of longitude at 22.5° ≈ 102.9 m.
  const square: Array<[number, number]> = [
    [114.0, 22.5],
    [114.001, 22.5],
    [114.001, 22.501],
    [114.0, 22.501],
  ];

  const area = ringAreaSqm(square);
  const expected = 102.85 * 110.57;
  assert.ok(Math.abs(area - expected) / expected < 0.01, `area ${area}`);

  // A zero-area or degenerate ring is safe.
  assert.equal(ringAreaSqm([[114, 22], [114.001, 22]]), 0);
  assert.equal(ringAreaSqm([]), 0);
});
