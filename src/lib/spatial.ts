import { sql } from "drizzle-orm";
import { db } from "@/db";
import type { RezoneResponse } from "./api-types";
import { ZONE_CATEGORIES, type ZoneCategoryKey } from "./zone-colors";

export type Bbox = {
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
};

export type ZoneSummary = {
  id: number;
  planNo: string;
  zoneCode: string;
  zoneCategory: ZoneCategoryKey;
  areaSqm: number;
  areaHectares: number;
  centroidLng: number;
  centroidLat: number;
};

export type ZoneDetail = ZoneSummary & {
  planningIntention: string | null;
  column1Uses: string[];
  column2Uses: string[];
  remarks: string | null;
  avgSlopeDeg: number | null;
  maxSlopeDeg: number | null;
  meanElevationM: number | null;
  terrainSamples: number | null;
};

export type LandUseSlice = {
  category: ZoneCategoryKey;
  label: string;
  color: string;
  areaSqm: number;
  percent: number;
};

export type AdjacentConstraint = {
  id: number;
  zoneCode: string;
  zoneCategory: ZoneCategoryKey;
  distanceM: number;
};

export type TransitAccess = {
  mode: "bus";
  dataset: string;
  nearestStopMeters: number | null;
  nearestStopName: string | null;
  nearestStopOperator: string | null;
  stopsWithin500m: number;
  stopsWithin1km: number;
};

export type SpatialContext = {
  targetParcel: {
    id: number;
    planNo: string;
    zoneCode: string;
    zoneCategory: ZoneCategoryKey;
    areaHectares: number;
    centroidLng: number;
    centroidLat: number;
  };
  buffer1kmLandUsePct: Record<string, number>;
  buffer2kmLandUsePct: Record<string, number>;
  adjacentConstraints: string[];
  transitAccess: TransitAccess;
  terrain: {
    source: string;
    avgSlopeDeg: number | null;
    maxSlopeDeg: number | null;
    meanElevationM: number | null;
    caveat: string;
  };
  statutoryNotes: {
    planningIntention: string | null;
    column1AlwaysPermitted: string[];
    column2RequiresPermission: string[];
    remarks: string | null;
  };
  generatedAt: string;
};

type ZoneRow = {
  id: number;
  plan_no: string;
  zone_code: string;
  zone_category: string;
  area_sqm: number;
  centroid_lng: number;
  centroid_lat: number;
  planning_intention: string | null;
  column_1_uses: string[] | null;
  column_2_uses: string[] | null;
  remarks: string | null;
  avg_slope_deg: number | null;
  max_slope_deg: number | null;
  mean_elevation_m: number | null;
  terrain_samples: number | null;
};

type ZoneFeatureRow = {
  id: number;
  plan_no: string;
  zone_code: string;
  zone_category: string;
  area_sqm: number;
  centroid_lng: number;
  centroid_lat: number;
  geometry: string;
};

type ZoneMixRow = {
  id: number;
  zone_category: string;
  area_sqm: number;
};

type ConstraintRow = {
  id: number;
  zone_code: string;
  zone_category: string;
  distance_m: number;
};

export function toCategory(value: string): ZoneCategoryKey {
  return ZONE_CATEGORIES.some((category) => category.key === value)
    ? (value as ZoneCategoryKey)
    : "undetermined";
}

function categoryMeta(value: string) {
  return (
    ZONE_CATEGORIES.find((category) => category.key === value) ??
    ZONE_CATEGORIES[ZONE_CATEGORIES.length - 1]
  );
}

export async function getZonesInBbox(bbox?: Bbox) {
  const box = bbox ?? {
    minLng: 113.8,
    minLat: 22.3,
    maxLng: 114.3,
    maxLat: 22.65,
  };

  const result = await db.execute<ZoneFeatureRow>(sql`
    SELECT
      z.id,
      z.plan_no,
      z.zone_code,
      z.zone_category,
      z.area_sqm,
      ST_X(ST_Centroid(z.geom_4326)) AS centroid_lng,
      ST_Y(ST_Centroid(z.geom_4326)) AS centroid_lat,
      ST_AsGeoJSON(ST_SimplifyPreserveTopology(z.geom_4326, 0.00005)) AS geometry
    FROM ozp_zones z
    WHERE ST_Intersects(
      z.geom_4326,
      ST_MakeEnvelope(${box.minLng}, ${box.minLat}, ${box.maxLng}, ${box.maxLat}, 4326)
    )
    ORDER BY z.id;
  `);

  return {
    type: "FeatureCollection" as const,
    features: result.rows.map((row) => ({
      type: "Feature" as const,
      properties: {
        id: row.id,
        planNo: row.plan_no,
        zoneCode: row.zone_code,
        zoneCategory: toCategory(row.zone_category),
        areaSqm: row.area_sqm,
        areaHectares: row.area_sqm / 10_000,
        centroidLng: row.centroid_lng,
        centroidLat: row.centroid_lat,
      },
      geometry: JSON.parse(row.geometry),
    })),
  };
}

export async function getZoneDetail(zoneId: number): Promise<ZoneDetail | null> {
  const result = await db.execute<ZoneRow>(sql`
    SELECT
      z.id,
      z.plan_no,
      z.zone_code,
      z.zone_category,
      z.area_sqm,
      ST_X(ST_Centroid(z.geom_4326)) AS centroid_lng,
      ST_Y(ST_Centroid(z.geom_4326)) AS centroid_lat,
      r.planning_intention,
      r.column_1_uses,
      r.column_2_uses,
      r.remarks,
      z.avg_slope_deg,
      z.max_slope_deg,
      z.mean_elevation_m,
      z.terrain_samples
    FROM ozp_zones z
    LEFT JOIN ozp_rules r
      ON r.plan_no = z.plan_no AND r.zone_code = z.zone_code
    WHERE z.id = ${zoneId};
  `);

  const row = result.rows[0];
  if (!row) return null;

  return {
    id: row.id,
    planNo: row.plan_no,
    zoneCode: row.zone_code,
    zoneCategory: toCategory(row.zone_category),
    areaSqm: row.area_sqm,
    areaHectares: row.area_sqm / 10_000,
    centroidLng: row.centroid_lng,
    centroidLat: row.centroid_lat,
    planningIntention: row.planning_intention,
    column1Uses: row.column_1_uses ?? [],
    column2Uses: row.column_2_uses ?? [],
    remarks: row.remarks,
    avgSlopeDeg: row.avg_slope_deg,
    maxSlopeDeg: row.max_slope_deg,
    meanElevationM: row.mean_elevation_m,
    terrainSamples: row.terrain_samples,
  };
}

export async function getLandUseMix(
  zoneId: number,
  bufferMeters: number,
): Promise<LandUseSlice[]> {
  const rows = await getZoneMixRows(zoneId, bufferMeters);
  return buildSlices(rows);
}

async function getZoneMixRows(
  zoneId: number,
  bufferMeters: number,
): Promise<ZoneMixRow[]> {
  const result = await db.execute<ZoneMixRow>(sql`
    WITH target AS (
      SELECT geom_2326 FROM ozp_zones WHERE id = ${zoneId}
    ),
    buffer AS (
      SELECT ST_Buffer(geom_2326, ${bufferMeters}) AS geom FROM target
    )
    SELECT
      z.id,
      z.zone_category,
      SUM(ST_Area(ST_Intersection(z.geom_2326, b.geom))) AS area_sqm
    FROM ozp_zones z
    CROSS JOIN buffer b
    WHERE ST_Intersects(z.geom_2326, b.geom)
    GROUP BY z.id, z.zone_category
    ORDER BY z.id;
  `);

  return result.rows;
}

export function buildSlices(
  rows: ZoneMixRow[],
  override?: { id: number; category: ZoneCategoryKey },
): LandUseSlice[] {
  const totals = new Map<ZoneCategoryKey, number>();
  let total = 0;

  for (const row of rows) {
    const category =
      override && row.id === override.id
        ? override.category
        : toCategory(row.zone_category);
    const areaSqm = Number(row.area_sqm);

    totals.set(category, (totals.get(category) ?? 0) + areaSqm);
    total += areaSqm;
  }

  const slices = [...totals.entries()].map(([category, areaSqm]) => {
    const meta = categoryMeta(category);
    return {
      category,
      label: meta.label,
      color: meta.color,
      areaSqm,
      percent: total > 0 ? Math.round((areaSqm / total) * 1000) / 10 : 0,
    };
  });

  if (!slices.length) return slices;

  const roundedTotal = slices.reduce((sum, slice) => sum + slice.percent, 0);
  const difference = Math.round((100 - roundedTotal) * 10) / 10;

  if (difference !== 0) {
    const largest = slices.reduce((a, b) => (a.areaSqm >= b.areaSqm ? a : b));
    largest.percent = Math.round((largest.percent + difference) * 10) / 10;
  }

  return slices.sort((a, b) => b.areaSqm - a.areaSqm);
}

function buildDeltas(before: LandUseSlice[], after: LandUseSlice[]) {
  const categories = new Set([
    ...before.map((slice) => slice.category),
    ...after.map((slice) => slice.category),
  ]);

  return [...categories]
    .map((category) => {
      const meta = categoryMeta(category);
      const beforePercent =
        before.find((slice) => slice.category === category)?.percent ?? 0;
      const afterPercent =
        after.find((slice) => slice.category === category)?.percent ?? 0;

      return {
        category,
        label: meta.label,
        color: meta.color,
        before: beforePercent,
        after: afterPercent,
        delta: Math.round((afterPercent - beforePercent) * 10) / 10,
      };
    })
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
}

export async function simulateRezone(
  zoneId: number,
  proposedCategory: ZoneCategoryKey,
): Promise<RezoneResponse | null> {
  const zone = await getZoneDetail(zoneId);
  if (!zone) return null;

  const [rows1km, rows2km] = await Promise.all([
    getZoneMixRows(zoneId, 1000),
    getZoneMixRows(zoneId, 2000),
  ]);

  const before1km = buildSlices(rows1km);
  const after1km = buildSlices(rows1km, {
    id: zoneId,
    category: proposedCategory,
  });
  const before2km = buildSlices(rows2km);
  const after2km = buildSlices(rows2km, {
    id: zoneId,
    category: proposedCategory,
  });

  return {
    parcelId: zoneId,
    proposedCategory,
    before1km,
    after1km,
    before2km,
    after2km,
    deltas: {
      oneKm: buildDeltas(before1km, after1km),
      twoKm: buildDeltas(before2km, after2km),
    },
  };
}

type TransitRow = {
  nearest_m: number | string | null;
  nearest_name: string | null;
  nearest_operator: string | null;
  within_500: number;
  within_1000: number;
};

/**
 * Straight-line distance from the zone boundary to the nearest bus stop.
 * This is a screening metric, not a walking-route or service-frequency model.
 */
export async function getTransitAccess(
  zoneId: number,
): Promise<TransitAccess> {
  const result = await db.execute<TransitRow>(sql`
    WITH target AS (
      SELECT geom_2326 FROM ozp_zones WHERE id = ${zoneId}
    ),
    counts AS (
      SELECT
        COUNT(*) FILTER (WHERE ST_DWithin(s.geom_2326, t.geom_2326, 500))::int AS within_500,
        COUNT(*) FILTER (WHERE ST_DWithin(s.geom_2326, t.geom_2326, 1000))::int AS within_1000
      FROM transit_stops s
      CROSS JOIN target t
      WHERE ST_DWithin(s.geom_2326, t.geom_2326, 1000)
    ),
    nearest AS (
      SELECT
        s.name_en,
        s.operator,
        ST_Distance(s.geom_2326, t.geom_2326) AS distance_m
      FROM transit_stops s
      CROSS JOIN target t
      ORDER BY s.geom_2326 <-> t.geom_2326
      LIMIT 1
    )
    SELECT
      n.distance_m AS nearest_m,
      n.name_en AS nearest_name,
      n.operator AS nearest_operator,
      c.within_500,
      c.within_1000
    FROM counts c
    CROSS JOIN nearest n;
  `);

  const row = result.rows[0];
  const nearest =
    row?.nearest_m === null || row?.nearest_m === undefined
      ? null
      : Math.round(Number(row.nearest_m));

  return {
    mode: "bus",
    dataset: "KMB/LWB bus stops (DATA.GOV.HK)",
    nearestStopMeters: nearest,
    nearestStopName: nearest === null ? null : row.nearest_name,
    nearestStopOperator: nearest === null ? null : row.nearest_operator,
    stopsWithin500m: Number(row?.within_500 ?? 0),
    stopsWithin1km: Number(row?.within_1000 ?? 0),
  };
}

export async function getAdjacentConstraints(
  zoneId: number,
  radiusMeters = 250,
): Promise<AdjacentConstraint[]> {
  const result = await db.execute<ConstraintRow>(sql`
    WITH target AS (
      SELECT geom_2326 FROM ozp_zones WHERE id = ${zoneId}
    )
    SELECT
      z.id,
      z.zone_code,
      z.zone_category,
      ST_Distance(z.geom_2326, t.geom_2326) AS distance_m
    FROM ozp_zones z
    CROSS JOIN target t
    WHERE z.id <> ${zoneId}
      AND z.zone_code ~* '^(CA|CPA|GB|V)'
      AND ST_DWithin(z.geom_2326, t.geom_2326, ${radiusMeters})
    ORDER BY distance_m ASC
    LIMIT 12;
  `);

  return result.rows.map((row) => ({
    id: row.id,
    zoneCode: row.zone_code,
    zoneCategory: toCategory(row.zone_category),
    distanceM: Math.round(Number(row.distance_m)),
  }));
}

export async function buildSpatialContext(
  zoneId: number,
): Promise<SpatialContext | null> {
  const zone = await getZoneDetail(zoneId);
  if (!zone) return null;

  const [mix1km, mix2km, constraints, transitAccess] = await Promise.all([
    getLandUseMix(zoneId, 1000),
    getLandUseMix(zoneId, 2000),
    getAdjacentConstraints(zoneId),
    getTransitAccess(zoneId),
  ]);

  const toPercentMap = (slices: LandUseSlice[]) =>
    Object.fromEntries(
      slices.map((slice) => [slice.label, slice.percent]),
    ) as Record<string, number>;

  return {
    targetParcel: {
      id: zone.id,
      planNo: zone.planNo,
      zoneCode: zone.zoneCode,
      zoneCategory: zone.zoneCategory,
      areaHectares: Math.round(zone.areaHectares * 10) / 10,
      centroidLng: zone.centroidLng,
      centroidLat: zone.centroidLat,
    },
    buffer1kmLandUsePct: toPercentMap(mix1km),
    buffer2kmLandUsePct: toPercentMap(mix2km),
    adjacentConstraints: constraints.map(
      (constraint) =>
        `${constraint.zoneCode} within ${constraint.distanceM}m (${constraint.zoneCategory})`,
    ),
    transitAccess,
    terrain: {
      source: "Lands Department 5 m DTM (EPSG:2326)",
      avgSlopeDeg: zone.avgSlopeDeg,
      maxSlopeDeg: zone.maxSlopeDeg,
      meanElevationM: zone.meanElevationM,
      caveat:
        "Slope is sampled from a 5 m terrain model that includes vegetation and elevated roads (+/-5 m). Treat it as a screening flag, not an engineering survey.",
    },
    statutoryNotes: {
      planningIntention: zone.planningIntention,
      column1AlwaysPermitted: zone.column1Uses,
      column2RequiresPermission: zone.column2Uses,
      remarks: zone.remarks,
    },
    generatedAt: new Date().toISOString(),
  };
}
