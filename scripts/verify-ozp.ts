import { config } from "dotenv";
import { Pool } from "pg";

config({ path: [".env.local", ".env"], quiet: true });

const targetPlans = [
  "S/STT/2",
  "S/KTN/4",
  "S/HSK/4",
  "S/FSS/28",
  "S/FSSE/2",
  "S/FLN/5",
  "S/NE-KTS/22",
];

async function main() {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error("DATABASE_URL is not set.");
  }

  const pool = new Pool({ connectionString });

  try {
    const zones = await pool.query<{ n: number }>(
      "SELECT COUNT(*)::int AS n FROM ozp_zones WHERE plan_no = ANY($1::text[]);",
      [targetPlans],
    );
    const rules = await pool.query<{ n: number }>(
      "SELECT COUNT(*)::int AS n FROM ozp_rules WHERE plan_no = ANY($1::text[]);",
      [targetPlans],
    );
    const invalid = await pool.query<{ n: number }>(
      "SELECT COUNT(*)::int AS n FROM ozp_zones WHERE NOT ST_IsValid(geom_4326);",
    );
    const missingRules = await pool.query<{ plan_no: string; zone_code: string }>(
      `SELECT DISTINCT z.plan_no, z.zone_code
       FROM ozp_zones z
       LEFT JOIN ozp_rules r
         ON r.plan_no = z.plan_no AND r.zone_code = z.zone_code
       WHERE z.plan_no = ANY($1::text[]) AND r.id IS NULL;`,
      [targetPlans],
    );
    const bounds = await pool.query<{
      min_lng: number;
      max_lng: number;
      min_lat: number;
      max_lat: number;
    }>(
      `SELECT
         MIN(ST_X(ST_Centroid(geom_4326))) AS min_lng,
         MAX(ST_X(ST_Centroid(geom_4326))) AS max_lng,
         MIN(ST_Y(ST_Centroid(geom_4326))) AS min_lat,
         MAX(ST_Y(ST_Centroid(geom_4326))) AS max_lat
       FROM ozp_zones
       WHERE plan_no = ANY($1::text[]);`,
      [targetPlans],
    );

    const zoneCount = zones.rows[0]?.n ?? 0;
    const ruleCount = rules.rows[0]?.n ?? 0;
    const invalidCount = invalid.rows[0]?.n ?? 0;
    const box = bounds.rows[0];

    if (zoneCount < 700) throw new Error(`Expected at least 700 zones, found ${zoneCount}.`);
    if (ruleCount === 0) throw new Error("No OZP rules were seeded.");
    if (invalidCount !== 0) throw new Error(`${invalidCount} invalid OZP geometries.`);
    if (missingRules.rowCount) {
      throw new Error(
        `Missing rules for: ${missingRules.rows
          .map((row) => `${row.plan_no}/${row.zone_code}`)
          .join(", ")}`,
      );
    }

    if (
      !box ||
      box.min_lng < 113.8 ||
      box.max_lng > 114.5 ||
      box.min_lat < 22.2 ||
      box.max_lat > 22.6
    ) {
      throw new Error(`Unexpected centroid bounds: ${JSON.stringify(box)}`);
    }

    console.log(
      `OZP verified: ${zoneCount} zones, ${ruleCount} rules, 0 invalid; centroid bounds ${box.min_lng.toFixed(3)}–${box.max_lng.toFixed(3)}E, ${box.min_lat.toFixed(3)}–${box.max_lat.toFixed(3)}N.`,
    );
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
