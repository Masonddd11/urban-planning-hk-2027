import assert from "node:assert/strict";
import test from "node:test";
import {
  SQM_TO_SQFT,
  computeProForma,
  formatHkd,
  presetFor,
  type ProFormaInput,
} from "./proforma";

function baseInput(overrides: Partial<ProFormaInput> = {}): ProFormaInput {
  return {
    gfaSqm: 10_000,
    efficiencyPct: 80,
    saleValuePerSqft: 10_000,
    annualRentPerSqft: 300,
    capRatePct: 4,
    constructionCostPerSqft: 5_000,
    landCostHkd: 100_000_000,
    professionalFeePct: 10,
    contingencyPct: 5,
    opexRatioPct: 0,
    ...overrides,
  };
}

test("converts GFA to sq ft and NLA once", () => {
  const result = computeProForma(baseInput());
  const expectedSqft = 10_000 * SQM_TO_SQFT;

  assert.equal(result.gfaSqft, Math.round(expectedSqft));
  assert.equal(result.nlaSqft, Math.round(expectedSqft * 0.8));
});

test("computes GDV, TDC, margin and yield-on-cost", () => {
  const result = computeProForma(baseInput());

  const nla = 10_000 * SQM_TO_SQFT * 0.8;
  const gdv = nla * 10_000;
  const construction = 10_000 * SQM_TO_SQFT * 5_000;
  const tdc = construction * 1.15 + 100_000_000;

  assert.equal(result.gdvHkd, Math.round(gdv));
  assert.equal(result.totalDevelopmentCostHkd, Math.round(tdc));
  assert.equal(result.netProfitHkd, Math.round(gdv - tdc));
  assert.equal(result.marginPct, Math.round(((gdv - tdc) / gdv) * 1000) / 10);
  assert.equal(
    result.yieldOnCostPct,
    Math.round(((nla * 300) / tdc) * 1000) / 10,
  );
});

test("a loss-making scheme reports a negative margin without NaN", () => {
  const result = computeProForma(
    baseInput({ saleValuePerSqft: 1_000, landCostHkd: 5_000_000_000 }),
  );

  assert.ok(result.netProfitHkd < 0);
  assert.ok(result.marginPct < 0);
  assert.ok(Number.isFinite(result.yieldOnCostPct));
});

test("zero GFA and zero cost never divide by zero", () => {
  const result = computeProForma(
    baseInput({ gfaSqm: 0, landCostHkd: 0, constructionCostPerSqft: 0 }),
  );

  assert.equal(result.gdvHkd, 0);
  assert.equal(result.marginPct, 0);
  assert.equal(result.yieldOnCostPct, 0);
});

test("presets exist for every massing template and fall back safely", () => {
  for (const key of ["logistics", "i&t", "residential", "mixed"]) {
    assert.ok(presetFor(key).constructionCostPerSqft > 0);
  }
  assert.deepEqual(presetFor("unknown"), presetFor("mixed"));
});

test("formats Hong Kong dollar magnitudes", () => {
  assert.equal(formatHkd(2_500_000_000), "HK$2.50B");
  assert.equal(formatHkd(350_000_000), "HK$350.0M");
  assert.equal(formatHkd(4_500_000), "HK$4.5M");
  assert.equal(formatHkd(950), "HK$950");
});
