import fs from "node:fs";
import path from "node:path";
import { baseZoneCode, categorizeZone } from "../src/lib/zone-categories";

const targetPlans = new Set([
  "S/STT/2",
  "S/KTN/4",
  "S/HSK/4",
  "S/FSS/28",
  "S/FSSE/2",
  "S/FLN/5",
  "S/NE-KTS/22",
]);
const input =
  process.argv[2] ?? path.join(process.env.TEMP ?? ".", "ozp-target.geojson");
const output = path.join(process.cwd(), "data", "ozp_northern_metropolis.geojson");

const raw = JSON.parse(fs.readFileSync(input, "utf8")) as {
  type: "FeatureCollection";
  features: Array<{
    type: "Feature";
    properties: Record<string, unknown> & {
      OBJECTID: number;
      OZP_PLAN_NO: string;
      ZONE_LABEL: string;
      ZONE_SPUSE_ENG?: string | null;
    };
    geometry: unknown;
  }>;
};

const features = raw.features
  .filter((feature) => targetPlans.has(feature.properties.OZP_PLAN_NO))
  .map((feature) => {
    const properties = feature.properties;
    const zoneCode = properties.ZONE_LABEL;
    const spuseEng = properties.ZONE_SPUSE_ENG ?? "";

    return {
      type: "Feature" as const,
      properties: {
        sourceOid: properties.OBJECTID,
        planNo: properties.OZP_PLAN_NO,
        zoneCode,
        baseZoneCode: baseZoneCode(zoneCode),
        zoneCategory: categorizeZone(zoneCode, null, spuseEng),
        spuseEng,
      },
      geometry: feature.geometry,
    };
  });

fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(
  output,
  JSON.stringify({ type: "FeatureCollection", features }),
);

const counts = new Map<string, number>();
for (const feature of features) {
  const key = `${feature.properties.planNo} ${feature.properties.baseZoneCode}`;
  counts.set(key, (counts.get(key) ?? 0) + 1);
}

console.log(`Wrote ${features.length} features to ${output}`);
for (const [key, count] of [...counts.entries()].sort()) {
  console.log(`${key}: ${count}`);
}
