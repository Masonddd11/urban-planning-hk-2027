import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/**
 * Downloads the official KMB / LWB bus stop list and writes a normalised
 * snapshot to data/transit-stops.snapshot.json.
 *
 * The snapshot is committed so seeding never depends on a live request.
 * Re-run this script to refresh it; a failed download leaves the previous
 * snapshot untouched.
 */

const SOURCE_URL = "https://data.etabus.gov.hk/v1/transport/kmb/stop";
const DATASET_PAGE = "https://data.gov.hk/en-data/dataset/hk-td-tis_21-etakmb";
const SNAPSHOT_PATH = path.join(
  process.cwd(),
  "data",
  "transit-stops.snapshot.json",
);

type KmbStop = {
  stop?: unknown;
  name_en?: unknown;
  name_tc?: unknown;
  lat?: unknown;
  long?: unknown;
};

type TransitStop = {
  externalId: string;
  operator: string;
  nameEn: string;
  nameTc: string | null;
  lat: number;
  lng: number;
};

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function asNumber(value: unknown): number | null {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

async function main() {
  const response = await fetch(SOURCE_URL, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(60_000),
  });

  if (!response.ok) {
    throw new Error(`Bus stop download failed (${response.status}).`);
  }

  const payload = (await response.json()) as { data?: KmbStop[] };

  if (!Array.isArray(payload.data) || payload.data.length < 1_000) {
    throw new Error(
      `Bus stop payload looks truncated (${payload.data?.length ?? 0} records).`,
    );
  }

  const stops: TransitStop[] = [];
  let skipped = 0;

  for (const record of payload.data) {
    const externalId = asString(record.stop);
    const nameEn = asString(record.name_en);
    const lat = asNumber(record.lat);
    const lng = asNumber(record.long);

    // Hong Kong bounding box: reject malformed or swapped coordinates.
    const inHongKong = lat !== null && lng !== null && lat > 22.1 && lat < 22.6 && lng > 113.8 && lng < 114.5;

    if (!externalId || !nameEn || !inHongKong) {
      skipped += 1;
      continue;
    }

    stops.push({
      externalId,
      operator: "KMB/LWB",
      nameEn,
      nameTc: asString(record.name_tc),
      lat: lat as number,
      lng: lng as number,
    });
  }

  if (stops.length < 1_000) {
    throw new Error(`Only ${stops.length} usable stops after validation.`);
  }

  stops.sort((a, b) => a.externalId.localeCompare(b.externalId));

  const snapshot = {
    source: {
      name: "Bus stop locations (KMB / LWB)",
      provider: "Transport Department / Kowloon Motor Bus",
      url: SOURCE_URL,
      datasetPage: DATASET_PAGE,
      licence:
        "Refer to the DATA.GOV.HK terms of use for this dataset; not redistributed as a statutory dataset.",
      scope:
        "Bus stops only. MTR station coordinates are not published in MTR open data and require the CSDI GeoPortal API.",
      retrievedAt: new Date().toISOString(),
      count: stops.length,
      skipped,
    },
    checksumSha256: crypto
      .createHash("sha256")
      .update(JSON.stringify(stops))
      .digest("hex"),
    stops,
  };

  fs.mkdirSync(path.dirname(SNAPSHOT_PATH), { recursive: true });
  const tempPath = `${SNAPSHOT_PATH}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(snapshot));
  fs.renameSync(tempPath, SNAPSHOT_PATH);

  const sizeMb = (fs.statSync(SNAPSHOT_PATH).size / 1024 / 1024).toFixed(2);

  console.log(
    `Wrote ${stops.length} bus stops (${skipped} skipped) to ${SNAPSHOT_PATH} (${sizeMb} MB).`,
  );
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
