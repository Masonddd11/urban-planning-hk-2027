import fs from "node:fs";
import path from "node:path";
import { config } from "dotenv";
import { Pool } from "pg";

config({ path: [".env.local", ".env"], quiet: true });

/**
 * Applies data/terrain-zone-stats.json to ozp_zones.
 * Run after db:seed (seeding replaces zone ids) and after db:push.
 */

const STATS_PATH = path.join(process.cwd(), "data", "terrain-zone-stats.json");

type TerrainFile = {
  source: { name: string; retrievedAt: string; sampleStride: number };
  summary: { zones: number; zonesWithSamples: number; samples: number };
  stats: Record<
    string,
    {
      avgSlopeDeg: number;
      maxSlopeDeg: number;
      minElevationM: number;
      meanElevationM: number;
      samples: number;
    }
  >;
};

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not set. Copy .env.example to .env.local or configure Supabase.",
    );
  }

  if (!fs.existsSync(STATS_PATH)) {
    throw new Error(
      `Missing ${STATS_PATH}. Run "npm run data:terrain" first.`,
    );
  }

  const file = JSON.parse(fs.readFileSync(STATS_PATH, "utf8")) as TerrainFile;
  const rows = Object.entries(file.stats);

  if (!rows.length) throw new Error("Terrain stats file is empty.");

  const pool = new Pool({ connectionString });
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const values: unknown[] = [];
    const tuples = rows.map(([zoneId, stat], index) => {
      const base = index * 5;
      values.push(
        Number(zoneId),
        stat.avgSlopeDeg,
        stat.maxSlopeDeg,
        stat.meanElevationM,
        stat.samples,
      );
      return `($${base + 1}::int, $${base + 2}::float8, $${base + 3}::float8, $${base + 4}::float8, $${base + 5}::int)`;
    });

    const updated = await client.query<{ count: string }>(
      `UPDATE ozp_zones AS z
       SET
         avg_slope_deg = v.avg_slope,
         max_slope_deg = v.max_slope,
         mean_elevation_m = v.mean_elevation,
         terrain_samples = v.samples
       FROM (VALUES ${tuples.join(",")}) AS v(id, avg_slope, max_slope, mean_elevation, samples)
       WHERE z.id = v.id
       RETURNING z.id;`,
      values,
    );

    await client.query("COMMIT");

    console.log(
      `Applied terrain stats to ${updated.rowCount} zones from ${file.source.name} (${file.summary.samples} samples).`,
    );

    if (updated.rowCount !== rows.length) {
      console.warn(
        `Expected ${rows.length} zone updates but updated ${updated.rowCount}. Re-run "npm run db:seed" then "npm run db:seed-terrain".`,
      );
    }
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
