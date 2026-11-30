import { sql } from "drizzle-orm";
import { db } from "@/db";

/**
 * PostGIS Mapbox Vector Tiles for the OZP layer.
 *
 * This is the territory-scale alternative to /api/v1/zones?bbox=...: the
 * client asks for one tile instead of a full GeoJSON collection. Geometry is
 * transformed to Web Mercator (3857) only for tile cutting; the source stays
 * in 4326/2326.
 */

const MAX_ZOOM = 22;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ z: string; x: string; y: string }> },
) {
  const { z: rawZ, x: rawX, y: rawY } = await params;
  const z = Number(rawZ);
  const x = Number(rawX);
  const y = Number(rawY);

  if (
    !Number.isInteger(z) ||
    !Number.isInteger(x) ||
    !Number.isInteger(y) ||
    z < 0 ||
    z > MAX_ZOOM
  ) {
    return Response.json({ error: "invalid_tile" }, { status: 400 });
  }

  const span = 2 ** z;

  if (x < 0 || x >= span || y < 0 || y >= span) {
    return Response.json({ error: "tile_out_of_range" }, { status: 400 });
  }

  try {
    const result = await db.execute<{ tile: Buffer | null }>(sql`
      WITH bounds AS (
        SELECT ST_TileEnvelope(${z}, ${x}, ${y}) AS geom
      ),
      mvtgeom AS (
        SELECT
          z.id,
          z.plan_no,
          z.zone_code,
          z.zone_category,
          z.area_sqm,
          ST_AsMVTGeom(
            ST_Transform(z.geom_4326, 3857),
            bounds.geom,
            4096,
            64,
            true
          ) AS geom
        FROM ozp_zones z
        CROSS JOIN bounds
        WHERE ST_Intersects(ST_Transform(z.geom_4326, 3857), bounds.geom)
      )
      SELECT ST_AsMVT(mvtgeom, 'zones', 4096, 'geom', 'id') AS tile
      FROM mvtgeom
      WHERE geom IS NOT NULL;
    `);

    const tile = result.rows[0]?.tile;

    if (!tile || tile.length === 0) {
      return new Response(null, {
        status: 204,
        headers: {
          "Cache-Control":
            "public, s-maxage=86400, stale-while-revalidate=604800",
        },
      });
    }

    return new Response(new Uint8Array(tile), {
      headers: {
        "Content-Type": "application/vnd.mapbox-vector-tile",
        "Content-Length": String(tile.length),
        "Cache-Control":
          "public, s-maxage=86400, stale-while-revalidate=604800",
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";

    return Response.json(
      { error: "tile_unavailable", message },
      { status: 503 },
    );
  }
}
