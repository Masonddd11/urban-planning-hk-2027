import assert from "node:assert/strict";
import test from "node:test";
import { matchStatutoryUse } from "./advisor";

test("matches a specific model phrasing against a short schedule entry", () => {
  assert.equal(
    matchStatutoryUse(["Flat"], "High-density residential (flats)"),
    true,
  );
  assert.equal(
    matchStatutoryUse(
      ["Residential Institution", "Social Welfare Facility"],
      "Residential institution / social welfare facility",
    ),
    true,
  );
  assert.equal(
    matchStatutoryUse(
      ["Shop and Services"],
      "Neighbourhood shop and services (Section 16)",
    ),
    true,
  );
});

test("does not match a schedule entry inside another word", () => {
  assert.equal(matchStatutoryUse(["Shop and Services"], "Workshop"), false);
  assert.equal(
    matchStatutoryUse(["Public Vehicle Park"], "Workshop and vehicle repair"),
    false,
  );
});

test("empty lists never match", () => {
  assert.equal(matchStatutoryUse([], "Anything"), false);
  assert.equal(matchStatutoryUse(["Flat"], ""), false);
});
