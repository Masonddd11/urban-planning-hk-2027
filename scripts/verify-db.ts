import { config } from "dotenv";
import { Pool } from "pg";

config({ path: [".env.local", ".env"], quiet: true });

const requiredTables = ["ozp_zones", "ozp_rules", "planning_scenarios"];
const requiredIndexes = [
  "idx_ozp_zones_geom_4326",
  "idx_ozp_zones_geom_2326",
];

async function main() {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not set. Copy .env.example to .env.local or configure Supabase.",
    );
  }

  const pool = new Pool({ connectionString });
  const client = await pool.connect();

  try {
    const postgis = await client.query<{ extversion: string }>(
      "SELECT extversion FROM pg_extension WHERE extname = 'postgis';",
    );

    if (postgis.rowCount === 0) {
      throw new Error("PostGIS is not enabled. Run `npm run db:init` first.");
    }

    const tables = await client.query<{ table_name: string }>(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name = ANY($1::text[]);`,
      [requiredTables],
    );
    const foundTables = new Set(tables.rows.map((row) => row.table_name));

    for (const table of requiredTables) {
      if (!foundTables.has(table)) {
        throw new Error(`Missing table public.${table}. Run \`npm run db:push\` first.`);
      }
    }

    const indexes = await client.query<{ indexname: string; indexdef: string }>(
      "SELECT indexname, indexdef FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'ozp_zones';",
    );

    for (const indexName of requiredIndexes) {
      const index = indexes.rows.find((row) => row.indexname === indexName);

      if (!index) {
        throw new Error(`Missing index ${indexName}. Run \`npm run db:push\` first.`);
      }

      if (!index.indexdef.toUpperCase().includes("USING GIST")) {
        throw new Error(`Index ${indexName} is not a GiST index.`);
      }
    }

    await client.query("BEGIN");

    try {
      await client.query(
        "DELETE FROM planning_scenarios WHERE parcel_zone_id IN (SELECT id FROM ozp_zones WHERE plan_no = 'TEST/PHASE0');",
      );
      await client.query("DELETE FROM ozp_zones WHERE plan_no = 'TEST/PHASE0';");

      const inserted = await client.query<{
        id: number;
        area_sqm: number;
        srid_4326: number;
        srid_2326: number;
        valid_4326: boolean;
        valid_2326: boolean;
      }>(`
        WITH input AS (
          SELECT ST_Multi(
            ST_GeomFromText(
              'POLYGON((114.1500 22.4200, 114.1600 22.4200, 114.1600 22.4300, 114.1500 22.4300, 114.1500 22.4200))',
              4326
            )
          ) AS geom_4326
        )
        INSERT INTO ozp_zones (plan_no, zone_code, zone_category, area_sqm, geom_4326, geom_2326)
        SELECT
          'TEST/PHASE0',
          'TEST',
          'Test',
          ST_Area(ST_Transform(geom_4326, 2326)),
          geom_4326,
          ST_Transform(geom_4326, 2326)
        FROM input
        RETURNING
          id,
          area_sqm,
          ST_SRID(geom_4326) AS srid_4326,
          ST_SRID(geom_2326) AS srid_2326,
          ST_IsValid(geom_4326) AS valid_4326,
          ST_IsValid(geom_2326) AS valid_2326;
      `);

      const row = inserted.rows[0];

      if (!row) {
        throw new Error("Test MultiPolygon insert returned no row.");
      }

      if (row.srid_4326 !== 4326 || row.srid_2326 !== 2326) {
        throw new Error(
          `Unexpected SRIDs: geom_4326=${row.srid_4326}, geom_2326=${row.srid_2326}.`,
        );
      }

      if (!row.valid_4326 || !row.valid_2326) {
        throw new Error("ST_IsValid failed for the test MultiPolygon.");
      }

      if (!(row.area_sqm > 0)) {
        throw new Error(`Expected a positive area, received ${row.area_sqm}.`);
      }

      await client.query("DELETE FROM ozp_zones WHERE id = $1;", [row.id]);
      await client.query("COMMIT");

      console.log(
        `Phase 0 verified: PostGIS ${postgis.rows[0].extversion}, tables/indexes present, test MultiPolygon valid (${Math.round(row.area_sqm).toLocaleString()} m²).`,
      );
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
