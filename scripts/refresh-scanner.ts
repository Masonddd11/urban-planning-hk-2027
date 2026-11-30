import { config } from "dotenv";
import { Pool } from "pg";

config({ path: [".env.local", ".env"], quiet: true });

/**
 * Builds the scanner's materialised feature table. Live ST_DWithin over 6,746
 * stops and 749 zones is affordable, but the scanner is called repeatedly with
 * different filters, so precompute the per-parcel metrics once per data sync.
 */

const STATEMENTS = [
  `DROP MATERIALIZED VIEW IF EXISTS mv_parcel_features;`,
  `CREATE MATERIALIZED VIEW mv_parcel_features AS
   SELECT
     z.id AS parcel_id,
     z.plan_no,
     z.zone_code,
     z.zone_category,
     z.area_sqm / 10000.0 AS area_ha,
     COALESCE(z.avg_slope_deg, 0) AS avg_slope_deg,
     ST_X(ST_Centroid(z.geom_4326)) AS lng,
     ST_Y(ST_Centroid(z.geom_4326)) AS lat,
     (
       SELECT MIN(ST_Distance(z.geom_2326, t.geom_2326))
       FROM transit_stops t
       WHERE ST_DWithin(z.geom_2326, t.geom_2326, 3000)
     ) AS nearest_transit_m,
     EXISTS (
       SELECT 1
       FROM ozp_zones ca
       WHERE ca.zone_code ~* '^(CA|CPA)'
         AND ST_DWithin(z.geom_2326, ca.geom_2326, 200)
     ) AS near_conservation_area
   FROM ozp_zones z;`,
  `CREATE UNIQUE INDEX idx_mv_parcel_features_id
     ON mv_parcel_features (parcel_id);`,
  `CREATE INDEX idx_mv_parcel_features_filter
     ON mv_parcel_features (zone_category, area_ha, avg_slope_deg);`,
];

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set.");

  const pool = new Pool({ connectionString });
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    for (const statement of STATEMENTS) {
      await client.query(statement);
    }
    await client.query("COMMIT");

    const summary = await client.query<{
      rows: string;
      with_transit: string;
      with_conservation: string;
    }>(
      `SELECT
         COUNT(*)::text AS rows,
         COUNT(nearest_transit_m)::text AS with_transit,
         COUNT(*) FILTER (WHERE near_conservation_area)::text AS with_conservation
       FROM mv_parcel_features;`,
    );

    console.log(
      `Scanner materialised view rebuilt: ${summary.rows[0]?.rows} parcels, ${summary.rows[0]?.with_transit} with transit within 3 km, ${summary.rows[0]?.with_conservation} near CA/CPA.`,
    );
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
