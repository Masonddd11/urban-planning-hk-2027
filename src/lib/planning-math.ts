/**
 * Deterministic massing arithmetic for the what-if sandbox.
 *
 * Everything here is pure so slider drags can recompute at 60 FPS without a
 * network round trip, and so the numbers can be unit-tested independently of
 * Cesium. Values are indicative planning arithmetic, not statutory controls:
 * plot-ratio benchmarks are internal screening thresholds, not OZP limits.
 */

export type MassingTemplateKey =
  | "logistics"
  | "i&t"
  | "residential"
  | "mixed";

export type MassingTemplate = {
  key: MassingTemplateKey;
  label: string;
  description: string;
  defaultStoreys: number;
  defaultCoveragePct: number;
  floorToFloorM: number;
  benchmarkPlotRatio: number;
};

export const MASSING_TEMPLATES: Record<MassingTemplateKey, MassingTemplate> = {
  logistics: {
    key: "logistics",
    label: "Logistics",
    description: "Heavy floor plates, tall clear heights and vehicle ramps.",
    defaultStoreys: 6,
    defaultCoveragePct: 55,
    floorToFloorM: 6,
    benchmarkPlotRatio: 5.5,
  },
  "i&t": {
    key: "i&t",
    label: "I&T campus",
    description: "Lab and production floors with a lower site coverage.",
    defaultStoreys: 8,
    defaultCoveragePct: 40,
    floorToFloorM: 4.5,
    benchmarkPlotRatio: 6,
  },
  residential: {
    key: "residential",
    label: "Residential",
    description: "Tower form with a compact footprint and shared podium.",
    defaultStoreys: 28,
    defaultCoveragePct: 30,
    floorToFloorM: 3.15,
    benchmarkPlotRatio: 6,
  },
  mixed: {
    key: "mixed",
    label: "Mixed use",
    description: "Commercial podium with residential floors above.",
    defaultStoreys: 18,
    defaultCoveragePct: 40,
    floorToFloorM: 3.6,
    benchmarkPlotRatio: 7.5,
  },
};

export const MIN_STOREYS = 1;
export const MAX_STOREYS = 80;
export const MIN_COVERAGE_PCT = 5;
export const MAX_COVERAGE_PCT = 100;

export type MassingInput = {
  siteAreaSqm: number;
  template: MassingTemplateKey;
  storeys: number;
  coveragePct: number;
  /** Override the template's floor-to-floor height, e.g. for a tall podium. */
  floorToFloorM?: number;
};

export type MassingMetrics = {
  template: MassingTemplateKey;
  siteAreaSqm: number;
  footprintSqm: number;
  gfaSqm: number;
  plotRatio: number;
  heightM: number;
  floorToFloorM: number;
  benchmarkPlotRatio: number;
  exceedsBenchmark: boolean;
  jobs: number | null;
  flats: number | null;
};

const round1 = (value: number) => Math.round(value * 10) / 10;
const round2 = (value: number) => Math.round(value * 100) / 100;

function clamp(value: number, min: number, max: number) {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function templateDefaults(template: MassingTemplateKey) {
  const definition = MASSING_TEMPLATES[template];
  return {
    storeys: definition.defaultStoreys,
    coveragePct: definition.defaultCoveragePct,
  };
}

/** Employment uses map to logistics/I&T; everything else starts mixed. */
export function templateForCategory(category: string): MassingTemplateKey {
  if (category === "industrial") return "logistics";
  if (category === "gic") return "i&t";
  if (category === "residential") return "residential";
  return "mixed";
}

function capacityFor(
  template: MassingTemplateKey,
  gfaSqm: number,
): { jobs: number | null; flats: number | null } {
  switch (template) {
    case "logistics":
      return { jobs: Math.floor(gfaSqm / 100), flats: null };
    case "i&t":
      return { jobs: Math.floor(gfaSqm / 55), flats: null };
    case "residential":
      return { jobs: null, flats: Math.floor(gfaSqm / 70) };
    case "mixed":
      // 60% residential GFA, 40% commercial/employment GFA.
      return {
        jobs: Math.floor((gfaSqm * 0.4) / 45),
        flats: Math.floor((gfaSqm * 0.6) / 70),
      };
  }
}

export function assessMassing(input: MassingInput): MassingMetrics {
  const definition = MASSING_TEMPLATES[input.template];
  const siteAreaSqm = Math.max(0, input.siteAreaSqm);
  const storeys = Math.round(
    clamp(input.storeys, MIN_STOREYS, MAX_STOREYS),
  );
  const coveragePct = clamp(
    input.coveragePct,
    MIN_COVERAGE_PCT,
    MAX_COVERAGE_PCT,
  );
  const floorToFloorM =
    input.floorToFloorM && input.floorToFloorM > 0
      ? input.floorToFloorM
      : definition.floorToFloorM;

  const footprintSqm = round1(siteAreaSqm * (coveragePct / 100));
  const gfaSqm = Math.round(footprintSqm * storeys);
  const plotRatio = siteAreaSqm > 0 ? round2(gfaSqm / siteAreaSqm) : 0;
  const heightM = round1(storeys * floorToFloorM);
  const capacity = capacityFor(input.template, gfaSqm);

  return {
    template: input.template,
    siteAreaSqm,
    footprintSqm,
    gfaSqm,
    plotRatio,
    heightM,
    floorToFloorM,
    benchmarkPlotRatio: definition.benchmarkPlotRatio,
    exceedsBenchmark: plotRatio > definition.benchmarkPlotRatio,
    jobs: capacity.jobs,
    flats: capacity.flats,
  };
}

export function formatArea(sqm: number) {
  if (sqm >= 1_000_000) return `${(sqm / 1_000_000).toFixed(2)}M m²`;
  if (sqm >= 10_000) return `${Math.round(sqm / 1_000).toLocaleString()}k m²`;
  return `${Math.round(sqm).toLocaleString()} m²`;
}

export function formatCount(value: number | null, singular: string) {
  if (value === null) return null;
  return `${value.toLocaleString()} ${singular}${value === 1 ? "" : "s"}`;
}

/**
 * Approximate geodesic area of a lng/lat ring using a local equirectangular
 * projection at the ring's mean latitude. Accurate enough for a drawn-site
 * headline; PostGIS remains the authoritative measure on the server.
 */
export function ringAreaSqm(ring: Array<[number, number]>) {
  if (ring.length < 3) return 0;

  const meanLat =
    (ring.reduce((sum, [, lat]) => sum + lat, 0) / ring.length) *
    (Math.PI / 180);
  const metersPerDegLat = 110_574;
  const metersPerDegLng = 111_320 * Math.cos(meanLat);

  let doubleArea = 0;

  for (let index = 0; index < ring.length; index += 1) {
    const [x1, y1] = ring[index];
    const [x2, y2] = ring[(index + 1) % ring.length];
    doubleArea +=
      x1 * metersPerDegLng * (y2 * metersPerDegLat) -
      x2 * metersPerDegLng * (y1 * metersPerDegLat);
  }

  return Math.abs(doubleArea) / 2;
}
