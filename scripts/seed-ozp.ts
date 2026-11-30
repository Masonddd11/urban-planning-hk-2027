import fs from "node:fs";
import path from "node:path";
import { config } from "dotenv";
import { Pool } from "pg";
import { baseZoneCode } from "../src/lib/zone-categories";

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

type Rule = {
  planningIntention: string;
  column1Uses: string[];
  column2Uses: string[];
  remarks: string;
};

type RulesFile = {
  source: { name: string; url: string; retrievedAt: string };
  rules: Record<string, Rule>;
};

type ZoneFeature = {
  type: "Feature";
  properties: {
    sourceOid: number;
    planNo: string;
    zoneCode: string;
    baseZoneCode: string;
    zoneCategory: string;
    spuseEng: string;
  };
  geometry: unknown;
};

async function main() {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not set. Copy .env.example to .env.local or configure Supabase.",
    );
  }

  const zonesPath = path.join(
    process.cwd(),
    "data",
    "ozp_northern_metropolis.geojson",
  );
  const rulesPath = path.join(
    process.cwd(),
    "data",
    "ozp-rules.seed.json",
  );
  const fallbackPath = path.join(
    process.cwd(),
    "public",
    "data",
    "northern_metropolis_fallback.geojson",
  );

  const zones = JSON.parse(fs.readFileSync(zonesPath, "utf8")) as {
    features: ZoneFeature[];
  };
  const rulesFile = JSON.parse(fs.readFileSync(rulesPath, "utf8")) as RulesFile;
  const pool = new Pool({ connectionString });
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await client.query(
      `DELETE FROM planning_scenarios
       WHERE parcel_zone_id IN (
         SELECT id FROM ozp_zones WHERE plan_no = ANY($1::text[])
       );`,
      [targetPlans],
    );
    await client.query("DELETE FROM ozp_rules WHERE plan_no = ANY($1::text[]);", [
      targetPlans,
    ]);
    await client.query("DELETE FROM ozp_zones WHERE plan_no = ANY($1::text[]);", [
      targetPlans,
    ]);

    let invalid = 0;

    for (const feature of zones.features) {
      const { planNo, zoneCode, zoneCategory } = feature.properties;
      const geometryJson = JSON.stringify(feature.geometry);

      const result = await client.query<{
        id: number;
        area_sqm: number;
        valid: boolean;
      }>(
        `
        WITH input AS (
          SELECT ST_Multi(
            ST_CollectionExtract(
              ST_MakeValid(
                ST_SetSRID(ST_GeomFromGeoJSON($4::text), 4326)
              ),
              3
            )
          ) AS geom_4326
        )
        INSERT INTO ozp_zones (
          plan_no, zone_code, zone_category, area_sqm, geom_4326, geom_2326
        )
        SELECT
          $1,
          $2,
          $3,
          ST_Area(ST_Transform(geom_4326, 2326)),
          geom_4326,
          ST_Transform(geom_4326, 2326)
        FROM input
        RETURNING
          id,
          area_sqm,
          ST_IsValid(geom_4326) AS valid;
        `,
        [planNo, zoneCode, zoneCategory, geometryJson],
      );

      if (!result.rows[0]?.valid) invalid += 1;
    }

    const uniqueRules = new Map<string, { planNo: string; zoneCode: string }>();

    for (const feature of zones.features) {
      const { planNo, zoneCode } = feature.properties;
      uniqueRules.set(`${planNo}|${zoneCode}`, { planNo, zoneCode });
    }

    for (const { planNo, zoneCode } of uniqueRules.values()) {
      const base = baseZoneCode(zoneCode);
      const rule = rulesFile.rules[base] ?? rulesFile.rules.UNKNOWN;

      await client.query(
        `INSERT INTO ozp_rules (
          plan_no, zone_code, planning_intention,
          column_1_uses, column_2_uses, remarks
        ) VALUES ($1, $2, $3, $4, $5, $6);`,
        [
          planNo,
          zoneCode,
          rule.planningIntention,
          rule.column1Uses,
          rule.column2Uses,
          rule.remarks,
        ],
      );
    }

    await client.query("COMMIT");

    const summary = await pool.query<{
      plan_no: string;
      count: string;
      area_ha: string;
    }>(
      `SELECT plan_no, COUNT(*)::text AS count, ROUND(SUM(area_sqm) / 10000)::text AS area_ha
       FROM ozp_zones
       WHERE plan_no = ANY($1::text[])
       GROUP BY plan_no
       ORDER BY plan_no;`,
      [targetPlans],
    );

    const fallback = await pool.query<{
      id: number;
      plan_no: string;
      zone_code: string;
      zone_category: string;
      area_sqm: number;
      centroid_lng: number;
      centroid_lat: number;
      geometry: string;
    }>(
      `SELECT
         id, plan_no, zone_code, zone_category, area_sqm,
         ST_X(ST_Centroid(geom_4326)) AS centroid_lng,
         ST_Y(ST_Centroid(geom_4326)) AS centroid_lat,
         ST_AsGeoJSON(ST_SimplifyPreserveTopology(geom_4326, 0.00005)) AS geometry
       FROM ozp_zones
       WHERE plan_no = ANY($1::text[])
       ORDER BY id;`,
      [targetPlans],
    );

    const fallbackCollection = {
      type: "FeatureCollection",
      metadata: {
        source: rulesFile.source,
        retrievedAt: rulesFile.source.retrievedAt,
        note: "Simplified OZP zoning fallback for the Northern Metropolis MVP.",
      },
      features: fallback.rows.map((row) => ({
        type: "Feature",
        properties: {
          id: row.id,
          planNo: row.plan_no,
          zoneCode: row.zone_code,
          zoneCategory: row.zone_category,
          areaSqm: row.area_sqm,
          centroidLng: row.centroid_lng,
          centroidLat: row.centroid_lat,
        },
        geometry: JSON.parse(row.geometry),
      })),
    };

    fs.mkdirSync(path.dirname(fallbackPath), { recursive: true });
    fs.writeFileSync(fallbackPath, JSON.stringify(fallbackCollection));

    console.log(`Seeded ${zones.features.length} OZP zones (${invalid} invalid).`);
    for (const row of summary.rows) {
      console.log(`${row.plan_no}: ${row.count} zones, ${row.area_ha} ha`);
    }
    console.log(`${uniqueRules.size} OZP rule rows; fallback written to ${fallbackPath}`);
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
