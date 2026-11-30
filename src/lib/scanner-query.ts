import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { ZONE_CATEGORIES, type ZoneCategoryKey } from "./zone-colors";

/**
 * Multi-criteria site screening over mv_parcel_features.
 *
 * Suitability is an explicit, defensible weighting of area, slope and transit
 * access (35 / 30 / 35). It is a screening score, not a planning merit score,
 * and it is never shown without the underlying components.
 */

const categoryEnum = z.enum(
  ZONE_CATEGORIES.map((category) => category.key) as [
    ZoneCategoryKey,
    ...ZoneCategoryKey[],
  ],
);

export const scannerFiltersSchema = z.object({
  zoneCategories: z
    .array(categoryEnum)
    .min(1)
    .max(ZONE_CATEGORIES.length)
    .default(["industrial", "undetermined"]),
  minAreaHa: z.number().min(0).max(500).default(1),
  maxSlopeDeg: z.number().min(0).max(60).default(15),
  maxTransitM: z.number().min(100).max(5000).default(1500),
  excludeConservation: z.boolean().default(false),
});

export type ScannerFilters = z.infer<typeof scannerFiltersSchema>;

export type RankedSite = {
  parcelId: number;
  planNo: string;
  zoneCode: string;
  zoneCategory: ZoneCategoryKey;
  areaHa: number;
  avgSlopeDeg: number;
  nearestTransitM: number | null;
  lng: number;
  lat: number;
  suitabilityScore: number;
};

type RankedRow = {
  parcel_id: number;
  plan_no: string;
  zone_code: string;
  zone_category: string;
  area_ha: number | string;
  avg_slope_deg: number | string;
  nearest_transit_m: number | string | null;
  lng: number | string;
  lat: number | string;
  suitability_score: number | string;
};

export async function findTopCandidateSites(
  filters: ScannerFilters,
  limit = 20,
): Promise<RankedSite[]> {
  const categories = sql.join(
    filters.zoneCategories.map((category) => sql`${category}`),
    sql`, `,
  );

  const conservation = filters.excludeConservation
    ? sql`AND near_conservation_area = FALSE`
    : sql``;

  const result = await db.execute<RankedRow>(sql`
    SELECT
      parcel_id,
      plan_no,
      zone_code,
      zone_category,
      ROUND(area_ha::numeric, 2) AS area_ha,
      ROUND(avg_slope_deg::numeric, 1) AS avg_slope_deg,
      ROUND(COALESCE(nearest_transit_m, 3000)::numeric, 0) AS nearest_transit_m,
      lng,
      lat,
      ROUND((
        LEAST(area_ha / 5.0, 1.0) * 35 +
        GREATEST(0, 1.0 - (avg_slope_deg / 25.0)) * 30 +
        GREATEST(0, 1.0 - (COALESCE(nearest_transit_m, 3000) / 3000.0)) * 35
      )::numeric, 1) AS suitability_score
    FROM mv_parcel_features
    WHERE zone_category IN (${categories})
      AND area_ha >= ${filters.minAreaHa}
      AND avg_slope_deg <= ${filters.maxSlopeDeg}
      AND COALESCE(nearest_transit_m, 9999) <= ${filters.maxTransitM}
      ${conservation}
    ORDER BY suitability_score DESC, area_ha DESC
    LIMIT ${limit};
  `);

  return result.rows.map((row) => ({
    parcelId: row.parcel_id,
    planNo: row.plan_no,
    zoneCode: row.zone_code,
    zoneCategory: row.zone_category as ZoneCategoryKey,
    areaHa: Number(row.area_ha),
    avgSlopeDeg: Number(row.avg_slope_deg),
    nearestTransitM:
      row.nearest_transit_m === null ? null : Number(row.nearest_transit_m),
    lng: Number(row.lng),
    lat: Number(row.lat),
    suitabilityScore: Number(row.suitability_score),
  }));
}
