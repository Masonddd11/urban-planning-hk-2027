import { sql } from "drizzle-orm";
import { db } from "@/db";
import { generateAdvisor } from "./advisor";
import type { AdvisorResponse } from "./advisor-schema";
import {
  buildSlices,
  toCategory,
  type AdjacentConstraint,
  type LandUseSlice,
  type SpatialContext,
  type TransitAccess,
} from "./spatial";

/**
 * Custom-site analysis: the user draws a polygon on the 3D map, and we run the
 * same deterministic PostGIS work the parcel inspector uses — clipped land-use
 * composition, constraints, transit and terrain — before any LLM call.
 *
 * A drawn site can cross several OZP plans, so statutory permissions are
 * deliberately reported as "Not loaded": the advisor must not apply one plan's
 * Column 1/2 lists to the whole site.
 */

export type CustomSiteZone = {
  id: number;
  planNo: string;
  zoneCode: string;
  zoneCategory: ReturnType<typeof toCategory>;
  overlapSqm: number;
  sharePct: number;
};

export type CustomSite = {
  areaSqm: number;
  areaHectares: number;
  centroidLng: number;
  centroidLat: number;
  vertexCount: number;
};

export type CustomSiteAnalysis = {
  site: CustomSite;
  composition: LandUseSlice[];
  zones: CustomSiteZone[];
  constraints: AdjacentConstraint[];
  transitAccess: TransitAccess;
  terrain: {
    source: string;
    avgSlopeDeg: number | null;
    maxSlopeDeg: number | null;
    meanElevationM: number | null;
    caveat: string;
  };
  advisor: AdvisorResponse;
};

export type CustomSiteContextResult = Omit<CustomSiteAnalysis, "advisor"> & {
  context: SpatialContext;
};

type SummaryRow = {
  area_sqm: number | string;
  centroid_lng: number | string;
  centroid_lat: number | string;
};

type MixRow = {
  zone_category: string;
  area_sqm: number | string;
};

type ZoneRow = {
  id: number;
  plan_no: string;
  zone_code: string;
  zone_category: string;
  overlap_sqm: number | string;
};

type ConstraintRow = {
  id: number;
  zone_code: string;
  zone_category: string;
  distance_m: number | string;
};

type TransitRow = {
  nearest_m: number | string | null;
  nearest_name: string | null;
  nearest_operator: string | null;
  within_500: number;
  within_1000: number;
};

type TerrainRow = {
  avg_slope: number | string | null;
  max_slope: number | string | null;
  mean_elevation: number | string | null;
};

type RuleRow = {
  plan_no: string;
  zone_code: string;
  planning_intention: string | null;
};

function ringToWkt(ring: Array<[number, number]>) {
  const points = [...ring];
  const first = points[0];
  const last = points[points.length - 1];

  if (first[0] !== last[0] || first[1] !== last[1]) {
    points.push(first);
  }

  return `POLYGON((${points.map(([lng, lat]) => `${lng} ${lat}`).join(", ")}))`;
}

function siteCte(wkt: string) {
  return sql`WITH site AS (
    SELECT ST_Multi(
      ST_CollectionExtract(
        ST_MakeValid(ST_GeomFromText(${wkt}, 4326)),
        3
      )
    ) AS geom_4326
  ),
  metric AS (
    SELECT ST_Transform(geom_4326, 2326) AS geom_2326 FROM site
  )`;
}

function toPercentMap(slices: LandUseSlice[]) {
  return Object.fromEntries(
    slices.map((slice) => [slice.label, slice.percent]),
  ) as Record<string, number>;
}

/** Site-wide composition: zoned intersections plus the unzoned remainder. */
function buildSiteComposition(
  rows: MixRow[],
  siteAreaSqm: number,
): LandUseSlice[] {
  const zoned = buildSlices(
    rows.map((row) => ({
      id: 0,
      zone_category: row.zone_category,
      area_sqm: Number(row.area_sqm),
    })),
  );

  const zonedArea = zoned.reduce((sum, slice) => sum + slice.areaSqm, 0);
  const unzonedArea = Math.max(0, siteAreaSqm - zonedArea);

  const slices: LandUseSlice[] =
    unzonedArea > siteAreaSqm * 0.005
      ? [
          ...zoned,
          {
            category: "undetermined",
            label: "Outside OZP",
            color: "#475569",
            areaSqm: unzonedArea,
            percent: 0,
          },
        ]
      : zoned;

  const total = slices.reduce((sum, slice) => sum + slice.areaSqm, 0);

  return slices
    .map((slice) => ({
      ...slice,
      percent:
        total > 0 ? Math.round((slice.areaSqm / total) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.areaSqm - a.areaSqm);
}

export async function buildCustomSiteContext(
  ring: Array<[number, number]>,
): Promise<CustomSiteContextResult | null> {
  const wkt = ringToWkt(ring);

  const summary = await db.execute<SummaryRow>(sql`
    ${siteCte(wkt)}
    SELECT
      ST_Area(geom_2326) AS area_sqm,
      ST_X(ST_Centroid(ST_Transform(geom_2326, 4326))) AS centroid_lng,
      ST_Y(ST_Centroid(ST_Transform(geom_2326, 4326))) AS centroid_lat
    FROM metric;
  `);

  const summaryRow = summary.rows[0];
  if (!summaryRow) return null;

  const areaSqm = Number(summaryRow.area_sqm);
  const centroidLng = Number(summaryRow.centroid_lng);
  const centroidLat = Number(summaryRow.centroid_lat);

  const [
    compositionResult,
    zonesResult,
    constraintsResult,
    transitResult,
    terrainResult,
    mix1kmResult,
    mix2kmResult,
  ] = await Promise.all([
    db.execute<MixRow>(sql`
      ${siteCte(wkt)}
      SELECT
        z.zone_category,
        SUM(ST_Area(ST_Intersection(z.geom_2326, m.geom_2326))) AS area_sqm
      FROM ozp_zones z
      CROSS JOIN metric m
      WHERE ST_Intersects(z.geom_2326, m.geom_2326)
      GROUP BY z.zone_category;
    `),
    db.execute<ZoneRow>(sql`
      ${siteCte(wkt)}
      SELECT
        z.id,
        z.plan_no,
        z.zone_code,
        z.zone_category,
        ST_Area(ST_Intersection(z.geom_2326, m.geom_2326)) AS overlap_sqm
      FROM ozp_zones z
      CROSS JOIN metric m
      WHERE ST_Intersects(z.geom_2326, m.geom_2326)
      ORDER BY overlap_sqm DESC
      LIMIT 8;
    `),
    db.execute<ConstraintRow>(sql`
      ${siteCte(wkt)}
      SELECT
        z.id,
        z.zone_code,
        z.zone_category,
        ST_Distance(z.geom_2326, m.geom_2326) AS distance_m
      FROM ozp_zones z
      CROSS JOIN metric m
      WHERE z.zone_code ~* '^(CA|CPA|GB|V)'
        AND ST_DWithin(z.geom_2326, m.geom_2326, 250)
      ORDER BY distance_m
      LIMIT 12;
    `),
    db.execute<TransitRow>(sql`
      ${siteCte(wkt)},
      counts AS (
        SELECT
          COUNT(*) FILTER (WHERE ST_DWithin(t.geom_2326, m.geom_2326, 500))::int AS within_500,
          COUNT(*) FILTER (WHERE ST_DWithin(t.geom_2326, m.geom_2326, 1000))::int AS within_1000
        FROM transit_stops t
        CROSS JOIN metric m
        WHERE ST_DWithin(t.geom_2326, m.geom_2326, 1000)
      ),
      nearest AS (
        SELECT
          t.name_en,
          t.operator,
          ST_Distance(t.geom_2326, m.geom_2326) AS distance_m
        FROM transit_stops t
        CROSS JOIN metric m
        ORDER BY t.geom_2326 <-> m.geom_2326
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
    `),
    db.execute<TerrainRow>(sql`
      ${siteCte(wkt)},
      intersections AS (
        SELECT
          z.avg_slope_deg,
          z.max_slope_deg,
          z.mean_elevation_m,
          ST_Area(ST_Intersection(z.geom_2326, m.geom_2326)) AS area_sqm
        FROM ozp_zones z
        CROSS JOIN metric m
        WHERE ST_Intersects(z.geom_2326, m.geom_2326)
          AND z.avg_slope_deg IS NOT NULL
      )
      SELECT
        CASE WHEN SUM(area_sqm) > 0
          THEN SUM(avg_slope_deg * area_sqm) / SUM(area_sqm) END AS avg_slope,
        MAX(max_slope_deg) AS max_slope,
        CASE WHEN SUM(area_sqm) > 0
          THEN SUM(mean_elevation_m * area_sqm) / SUM(area_sqm) END AS mean_elevation
      FROM intersections;
    `),
    db.execute<MixRow>(sql`
      ${siteCte(wkt)}
      SELECT
        z.zone_category,
        SUM(ST_Area(ST_Intersection(z.geom_2326, ST_Buffer(m.geom_2326, 1000)))) AS area_sqm
      FROM ozp_zones z
      CROSS JOIN metric m
      WHERE ST_Intersects(z.geom_2326, ST_Buffer(m.geom_2326, 1000))
      GROUP BY z.zone_category;
    `),
    db.execute<MixRow>(sql`
      ${siteCte(wkt)}
      SELECT
        z.zone_category,
        SUM(ST_Area(ST_Intersection(z.geom_2326, ST_Buffer(m.geom_2326, 2000)))) AS area_sqm
      FROM ozp_zones z
      CROSS JOIN metric m
      WHERE ST_Intersects(z.geom_2326, ST_Buffer(m.geom_2326, 2000))
      GROUP BY z.zone_category;
    `),
  ]);

  const composition = buildSiteComposition(
    compositionResult.rows,
    areaSqm,
  );
  const mix1km = buildSlices(
    mix1kmResult.rows.map((row) => ({
      id: 0,
      zone_category: row.zone_category,
      area_sqm: Number(row.area_sqm),
    })),
  );
  const mix2km = buildSlices(
    mix2kmResult.rows.map((row) => ({
      id: 0,
      zone_category: row.zone_category,
      area_sqm: Number(row.area_sqm),
    })),
  );

  const zones: CustomSiteZone[] = zonesResult.rows.map((row) => {
    const overlapSqm = Number(row.overlap_sqm);
    return {
      id: row.id,
      planNo: row.plan_no,
      zoneCode: row.zone_code,
      zoneCategory: toCategory(row.zone_category),
      overlapSqm,
      sharePct: areaSqm > 0 ? Math.round((overlapSqm / areaSqm) * 1000) / 10 : 0,
    };
  });

  const constraints: AdjacentConstraint[] = constraintsResult.rows.map(
    (row) => ({
      id: row.id,
      zoneCode: row.zone_code,
      zoneCategory: toCategory(row.zone_category),
      distanceM: Math.round(Number(row.distance_m)),
    }),
  );

  const transitRow = transitResult.rows[0];
  const nearest =
    transitRow?.nearest_m === null || transitRow?.nearest_m === undefined
      ? null
      : Math.round(Number(transitRow.nearest_m));

  const transitAccess: TransitAccess = {
    mode: "bus",
    dataset: "KMB/LWB bus stops (DATA.GOV.HK)",
    nearestStopMeters: nearest,
    nearestStopName: nearest === null ? null : transitRow.nearest_name,
    nearestStopOperator: nearest === null ? null : transitRow.nearest_operator,
    stopsWithin500m: Number(transitRow?.within_500 ?? 0),
    stopsWithin1km: Number(transitRow?.within_1000 ?? 0),
  };

  const terrainRow = terrainResult.rows[0];
  const avgSlope =
    terrainRow?.avg_slope === null || terrainRow?.avg_slope === undefined
      ? null
      : Math.round(Number(terrainRow.avg_slope) * 10) / 10;
  const maxSlope =
    terrainRow?.max_slope === null || terrainRow?.max_slope === undefined
      ? null
      : Math.round(Number(terrainRow.max_slope) * 10) / 10;
  const meanElevation =
    terrainRow?.mean_elevation === null ||
    terrainRow?.mean_elevation === undefined
      ? null
      : Math.round(Number(terrainRow.mean_elevation) * 10) / 10;

  const ruleConditions = zones.map(
    (zone) => sql`(plan_no = ${zone.planNo} AND zone_code = ${zone.zoneCode})`,
  );

  const rulesResult = ruleConditions.length
    ? await db.execute<RuleRow>(sql`
        SELECT plan_no, zone_code, planning_intention
        FROM ozp_rules
        WHERE ${sql.join(ruleConditions, sql` OR `)};
      `)
    : { rows: [] as RuleRow[] };

  const ruleMap = new Map(
    rulesResult.rows.map((row) => [
      `${row.plan_no}|${row.zone_code}`,
      row.planning_intention,
    ]),
  );

  const uniquePlans = [...new Set(zones.map((zone) => zone.planNo))];
  const dominant = composition[0]?.category ?? "undetermined";
  const intentions = zones
    .map((zone) => ruleMap.get(`${zone.planNo}|${zone.zoneCode}`))
    .filter((value): value is string => Boolean(value));

  const context: SpatialContext = {
    targetParcel: {
      id: 0,
      planNo:
        uniquePlans.length > 1 ? `${uniquePlans.length} OZP plans` : uniquePlans[0] ?? "Unzoned",
      zoneCode: "Custom site",
      zoneCategory: dominant,
      areaHectares: Math.round((areaSqm / 10_000) * 10) / 10,
      centroidLng,
      centroidLat,
    },
    buffer1kmLandUsePct: toPercentMap(mix1km),
    buffer2kmLandUsePct: toPercentMap(mix2km),
    adjacentConstraints: constraints.map(
      (constraint) =>
        `${constraint.zoneCode} within ${constraint.distanceM}m (${constraint.zoneCategory})`,
    ),
    transitAccess,
    terrain: {
      source: "Lands Department 5 m DTM (EPSG:2326), area-weighted across the site",
      avgSlopeDeg: avgSlope,
      maxSlopeDeg: maxSlope,
      meanElevationM: meanElevation,
      caveat:
        "Slope is area-weighted from the intersecting zones' 5 m DTM statistics. A screening flag, not an engineering survey.",
    },
    statutoryNotes: {
      planningIntention:
        uniquePlans.length > 1
          ? `Custom site spanning ${zones.length} zones across ${uniquePlans.length} plans. Review each plan's Notes; statutory permissions are not merged.`
          : intentions[0] ?? null,
      column1AlwaysPermitted: [],
      column2RequiresPermission: [],
      remarks: intentions.length
        ? intentions.slice(0, 3).join(" · ")
        : null,
    },
    generatedAt: new Date().toISOString(),
  };

  return {
    site: {
      areaSqm: Math.round(areaSqm),
      areaHectares: Math.round((areaSqm / 10_000) * 100) / 100,
      centroidLng,
      centroidLat,
      vertexCount: ring.length,
    },
    composition,
    zones,
    constraints,
    transitAccess,
    terrain: context.terrain,
    context,
  };
}

export async function analyzeCustomSite(
  ring: Array<[number, number]>,
  userQuery: string,
): Promise<CustomSiteAnalysis | null> {
  const built = await buildCustomSiteContext(ring);
  if (!built) return null;

  const advisor = await generateAdvisor(built.context, userQuery);

  return {
    site: built.site,
    composition: built.composition,
    zones: built.zones,
    constraints: built.constraints,
    transitAccess: built.transitAccess,
    terrain: built.terrain,
    advisor,
  };
}
