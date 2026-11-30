import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { createReadStream } from "node:fs";
import { config } from "dotenv";
import { Pool } from "pg";

config({ path: [".env.local", ".env"], quiet: true });

/**
 * Derives per-OZP-zone terrain statistics from the Lands Department 5 m DTM.
 *
 * The source is a single ~300 MB ESRI ASCII grid in HK80 / EPSG:2326.
 * We stream only the rows/columns covering the seeded zones, sample every
 * STRIDE cells (default 2 => 10 m), and test each sample against the zone
 * polygons in EPSG:2326. Output is a small committed JSON file; the raw grid
 * stays in data/raw/ and is gitignored.
 *
 * Caveat: the DTM is a terrain surface that includes vegetation and elevated
 * roads, and is accurate to about +/-5 m. Slope is a screening flag, not an
 * engineering survey.
 */

const DTM_PATH = path.join(process.cwd(), "data", "raw", "Whole_HK_DTM_5m.zip");
const OUTPUT_PATH = path.join(
  process.cwd(),
  "data",
  "terrain-zone-stats.json",
);
const STRIDE = 2;
const NODATA = -9999;

type Ring = number[][];
type ZoneGeometry = {
  id: number;
  rings: Ring[];
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
};

type ZoneStats = {
  avgSlopeDeg: number;
  maxSlopeDeg: number;
  minElevationM: number;
  meanElevationM: number;
  samples: number;
};

function pointInRing(x: number, y: number, ring: Ring) {
  let inside = false;

  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];

    const intersects =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;

    if (intersects) inside = !inside;
  }

  return inside;
}


async function loadZones(pool: Pool): Promise<ZoneGeometry[]> {
  const result = await pool.query<{ id: number; geom: string }>(
    "SELECT id, ST_AsGeoJSON(geom_2326) AS geom FROM ozp_zones ORDER BY id;",
  );

  return result.rows.map((row) => {
    const geometry = JSON.parse(row.geom) as {
      type: string;
      coordinates: number[][][][];
    };

    const polygons =
      geometry.type === "MultiPolygon"
        ? geometry.coordinates
        : [geometry.coordinates as unknown as number[][][]];

    const rings: Ring[] = [];

    for (const polygon of polygons) {
      for (const ring of polygon) {
        rings.push(ring as Ring);
      }
    }

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const ring of rings) {
      for (const [x, y] of ring) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }

    return { id: row.id, rings, minX, minY, maxX, maxY };
  });
}

const INDEX_CELL_M = 500;

class ZoneIndex {
  private buckets = new Map<number, ZoneGeometry[]>();

  constructor(zones: ZoneGeometry[]) {
    for (const zone of zones) {
      const gxMin = Math.floor(zone.minX / INDEX_CELL_M);
      const gxMax = Math.floor(zone.maxX / INDEX_CELL_M);
      const gyMin = Math.floor(zone.minY / INDEX_CELL_M);
      const gyMax = Math.floor(zone.maxY / INDEX_CELL_M);

      for (let gx = gxMin; gx <= gxMax; gx += 1) {
        for (let gy = gyMin; gy <= gyMax; gy += 1) {
          const key = gx * 100_000 + gy;
          const bucket = this.buckets.get(key);

          if (bucket) bucket.push(zone);
          else this.buckets.set(key, [zone]);
        }
      }
    }
  }

  find(x: number, y: number) {
    const key =
      Math.floor(x / INDEX_CELL_M) * 100_000 + Math.floor(y / INDEX_CELL_M);

    return findZone(x, y, this.buckets.get(key) ?? []);
  }
}

/** Point-in-multipolygon that respects holes via even-odd across all rings. */
function findZone(x: number, y: number, zones: ZoneGeometry[]) {
  for (const zone of zones) {
    if (x < zone.minX || x > zone.maxX || y < zone.minY || y > zone.maxY) {
      continue;
    }

    let crossings = 0;

    for (const ring of zone.rings) {
      if (pointInRing(x, y, ring)) crossings += 1;
    }

    if (crossings % 2 === 1) return zone;
  }

  return null;
}

type Header = {
  ncols: number;
  nrows: number;
  xll: number;
  yll: number;
  cellsize: number;
};

function parseHeader(line: string, header: Partial<Header>) {
  const [rawKey, rawValue] = line.trim().split(/\s+/);
  const key = rawKey.toLowerCase();
  const value = Number(rawValue);

  if (!Number.isFinite(value)) return;

  if (key === "ncols") header.ncols = value;
  if (key === "nrows") header.nrows = value;
  if (key === "xllcorner" || key === "xllcenter") header.xll = value;
  if (key === "yllcorner" || key === "yllcenter") header.yll = value;
  if (key === "cellsize") header.cellsize = value;
}

async function main() {
  if (!fs.existsSync(DTM_PATH)) {
    throw new Error(
      `Missing ${DTM_PATH}. Download Whole_HK_DTM_5m.zip from data.gov.hk into data/raw/.`,
    );
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set.");

  const pool = new Pool({ connectionString });
  const zones = await loadZones(pool);
  await pool.end();

  if (!zones.length) throw new Error("No OZP zones found in the database.");

  const zoneIndex = new ZoneIndex(zones);

  const bounds = {
    minX: Math.min(...zones.map((zone) => zone.minX)),
    minY: Math.min(...zones.map((zone) => zone.minY)),
    maxX: Math.max(...zones.map((zone) => zone.maxX)),
    maxY: Math.max(...zones.map((zone) => zone.maxY)),
  };

  // Unzip the single .asc entry to a scratch file next to the archive so the
  // readline stream can seek through it cheaply.
  const extractedPath = path.join(path.dirname(DTM_PATH), "Whole_HK_DTM_5m.asc");

  if (!fs.existsSync(extractedPath)) {
    const { execFileSync } = await import("node:child_process");
    console.log("Extracting DTM archive...");
    execFileSync("tar", ["-xf", DTM_PATH, "-C", path.dirname(DTM_PATH)], {
      stdio: "inherit",
    });
  }

  const stream = createReadStream(extractedPath, { encoding: "utf8" });
  const lines = readline.createInterface({ input: stream, crlfDelay: Infinity });

  const header: Partial<Header> = {};
  let dtm: Header | null = null;
  let headerLines = 0;
  let rowIndex = 0;
  let rowStart = 0;
  let rowEnd = 0;
  let colStart = 0;
  let colEnd = 0;
  let rows: Array<Float32Array | null> = [];
  const accumulators = new Map<number, ZoneStats & { sumElev: number }>();
  let sampled = 0;
  let skippedNoData = 0;

  for await (const line of lines) {
    if (header.ncols === undefined || headerLines < 6) {
      parseHeader(line, header);
      headerLines += 1;

      if (headerLines === 6) {
        if (
          header.ncols === undefined ||
          header.nrows === undefined ||
          header.xll === undefined ||
          header.yll === undefined ||
          header.cellsize === undefined
        ) {
          throw new Error("DTM header is incomplete.");
        }

        dtm = {
          ncols: header.ncols,
          nrows: header.nrows,
          xll: header.xll,
          yll: header.yll,
          cellsize: header.cellsize,
        };

        rowStart = Math.max(
          0,
          Math.floor((dtm.yll + dtm.nrows * dtm.cellsize - bounds.maxY) / dtm.cellsize) - 1,
        );
        rowEnd = Math.min(
          dtm.nrows - 1,
          Math.ceil((dtm.yll + dtm.nrows * dtm.cellsize - bounds.minY) / dtm.cellsize) + 1,
        );
        colStart = Math.max(
          0,
          Math.floor((bounds.minX - dtm.xll) / dtm.cellsize) - 1,
        );
        colEnd = Math.min(
          dtm.ncols - 1,
          Math.ceil((bounds.maxX - dtm.xll) / dtm.cellsize) + 1,
        );

        console.log(
          `DTM ${dtm.ncols}x${dtm.nrows} @ ${dtm.cellsize} m; sampling rows ${rowStart}-${rowEnd}, cols ${colStart}-${colEnd}.`,
        );
      }

      continue;
    }

    const isNeeded = rowIndex >= rowStart && rowIndex <= rowEnd;
    rowIndex += 1;

    if (!isNeeded) continue;

    const grid = dtm as Header;
    const values = line.trim().split(/\s+/);
    const row = new Float32Array(colEnd - colStart + 1);

    for (let column = colStart; column <= colEnd; column += 1) {
      row[column - colStart] = Number(values[column]);
    }

    rows.push(row);

    if (rows.length < 3) continue;

    const [prev, cur, next] = rows;

    if (prev && cur && next) {
      const cellsize: number = grid.cellsize;
      const currentRowIndex = rowIndex - 2;

      // Sample every STRIDE-th row as well as every STRIDE-th column so the
      // grid is uniform (STRIDE 2 at 5 m => 10 m sample spacing).
      if (currentRowIndex % STRIDE !== 0) {
        rows = [cur, next];
        continue;
      }

      for (let column = 1; column < cur.length - 1; column += 1) {
        if ((column + colStart) % STRIDE !== 0) continue;

        const center = cur[column];
        const north = prev[column];
        const south = next[column];
        const west = cur[column - 1];
        const east = cur[column + 1];
        const northWest = prev[column - 1];
        const northEast = prev[column + 1];
        const southWest = next[column - 1];
        const southEast = next[column + 1];

        if (
          center === NODATA ||
          north === NODATA ||
          south === NODATA ||
          west === NODATA ||
          east === NODATA ||
          northWest === NODATA ||
          northEast === NODATA ||
          southWest === NODATA ||
          southEast === NODATA
        ) {
          skippedNoData += 1;
          continue;
        }

        const dzdx = (east - west) / (2 * cellsize);
        const dzdy = (north - south) / (2 * cellsize);
        const slopeDeg = (Math.atan(Math.hypot(dzdx, dzdy)) * 180) / Math.PI;

        const worldX = grid.xll + (column + colStart + 0.5) * cellsize;
        const worldY =
          grid.yll + (grid.nrows - currentRowIndex - 0.5) * cellsize;

        const zone = zoneIndex.find(worldX, worldY);
        if (!zone) continue;

        const existing = accumulators.get(zone.id) ?? {
          avgSlopeDeg: 0,
          maxSlopeDeg: 0,
          minElevationM: Infinity,
          meanElevationM: 0,
          samples: 0,
          sumElev: 0,
        };

        existing.samples += 1;
        existing.sumElev += center;
        existing.maxSlopeDeg = Math.max(existing.maxSlopeDeg, slopeDeg);
        existing.minElevationM = Math.min(existing.minElevationM, center);
        existing.avgSlopeDeg += slopeDeg;
        accumulators.set(zone.id, existing);

        sampled += 1;
      }
    }

    rows = [cur, next];
  }

  lines.close();
  stream.close();

  const stats: Record<string, ZoneStats> = {};

  for (const zone of zones) {
    const value = accumulators.get(zone.id);
    if (!value || value.samples === 0) continue;

    stats[String(zone.id)] = {
      avgSlopeDeg: Math.round((value.avgSlopeDeg / value.samples) * 10) / 10,
      maxSlopeDeg: Math.round(value.maxSlopeDeg * 10) / 10,
      minElevationM: Math.round(value.minElevationM * 10) / 10,
      meanElevationM: Math.round((value.sumElev / value.samples) * 10) / 10,
      samples: value.samples,
    };
  }

  const output = {
    source: {
      name: "Digital Terrain Model (DTM) 5 m grid",
      provider: "Lands Department, HKSAR",
      url: "https://www.landsd.gov.hk/landsd_psi_data/SMO/data/Whole_HK_DTM_5m.zip",
      datasetPage:
        "https://data.gov.hk/en-data/dataset/hk-landsd-openmap-5m-grid-dtm",
      retrievedAt: new Date().toISOString(),
      crs: "EPSG:2326 (HK80 Grid)",
      cellsizeM: header.cellsize,
      sampleStride: STRIDE,
      caveat:
        "DTM includes vegetation and elevated roads and is accurate to about +/-5 m; slope values are a screening indicator, not an engineering survey.",
    },
    summary: {
      zones: zones.length,
      zonesWithSamples: Object.keys(stats).length,
      samples: sampled,
      skippedNoData,
    },
    stats,
  };

  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(output));

  console.log(
    `Wrote terrain stats for ${output.summary.zonesWithSamples}/${zones.length} zones (${sampled} samples) to ${OUTPUT_PATH}.`,
  );
  console.log(
    `${zones.length - output.summary.zonesWithSamples} zones had no sample cells; inspect them before relying on terrain in the advisor.`,
  );
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
