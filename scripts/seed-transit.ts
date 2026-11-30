import fs from "node:fs";
import path from "node:path";
import { config } from "dotenv";
import { Pool } from "pg";

config({ path: [".env.local", ".env"], quiet: true });

/**
 * Loads data/transit-stops.snapshot.json into PostGIS.
 * Safe to re-run: the table is replaced inside a single transaction.
 */

const SNAPSHOT_PATH = path.join(
  process.cwd(),
  "data",
  "transit-stops.snapshot.json",
);

type Snapshot = {
  source: {
    name: string;
    datasetPage: string;
    retrievedAt: string;
    count: number;
  };
  checksumSha256: string;
  stops: Array<{
    externalId: string;
    operator: string;
    nameEn: string;
    nameTc: string | null;
    lat: number;
    lng: number;
  }>;
};

const BATCH_SIZE = 500;

async function main() {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not set. Copy .env.example to .env.local or configure Supabase.",
    );
  }

  if (!fs.existsSync(SNAPSHOT_PATH)) {
    throw new Error(
      `Missing ${SNAPSHOT_PATH}. Run "npm run data:transit" first.`,
    );
  }

  const snapshot = JSON.parse(
    fs.readFileSync(SNAPSHOT_PATH, "utf8"),
  ) as Snapshot;

  if (!snapshot.stops?.length) {
    throw new Error("Transit snapshot contains no stops.");
  }

  const pool = new Pool({ connectionString });
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    await client.query("DELETE FROM transit_stops;");

    for (let offset = 0; offset < snapshot.stops.length; offset += BATCH_SIZE) {
      const batch = snapshot.stops.slice(offset, offset + BATCH_SIZE);
      const values: unknown[] = [];
      const rows = batch.map((stop, index) => {
        const base = index * 6;
        values.push(
          stop.externalId,
          stop.operator,
          stop.nameEn,
          stop.nameTc,
          stop.lat,
          stop.lng,
        );
        return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6},
          ST_SetSRID(ST_MakePoint($${base + 6}::float8, $${base + 5}::float8), 4326),
          ST_Transform(
            ST_SetSRID(ST_MakePoint($${base + 6}::float8, $${base + 5}::float8), 4326),
            2326
          ))`;
      });

      await client.query(
        `INSERT INTO transit_stops (
           external_id, operator, name_en, name_tc, lat, lng, geom_4326, geom_2326
         ) VALUES ${rows.join(",\n")};`,
        values,
      );
    }

    await client.query("COMMIT");

    const summary = await client.query<{ stops: string }>(
      "SELECT COUNT(*)::text AS stops FROM transit_stops;",
    );

    const lats = snapshot.stops.map((stop) => stop.lat);
    const lngs = snapshot.stops.map((stop) => stop.lng);

    console.log(
      `Seeded ${summary.rows[0]?.stops ?? 0} transit stops from ${snapshot.source.name}.`,
    );
    console.log(
      `Snapshot retrieved ${snapshot.source.retrievedAt} (sha256 ${snapshot.checksumSha256.slice(0, 12)}...).`,
    );
    console.log(
      `Bbox ${Math.min(...lats).toFixed(3)}..${Math.max(...lats).toFixed(3)} N, ${Math.min(...lngs).toFixed(3)}..${Math.max(...lngs).toFixed(3)} E.`,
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
