import { customType } from "drizzle-orm/pg-core";

/**
 * Drizzle's built-in geometry column is point-oriented. OZP zoning boundaries
 * are MultiPolygons, so keep the SQL type explicit and pass WKT/EWKT strings.
 */
export const multiPolygon = (name: string, srid: number) =>
  customType<{ data: string; driverData: string }>({
    dataType() {
      return `geometry(MultiPolygon, ${srid})`;
    },
  })(name);

export const point = (name: string, srid: number) =>
  customType<{ data: string; driverData: string }>({
    dataType() {
      return `geometry(Point, ${srid})`;
    },
  })(name);
