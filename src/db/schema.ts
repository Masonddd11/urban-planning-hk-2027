import {
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { multiPolygon, point } from "./custom-types";

// Statutory zoning polygons imported from DATA.GOV.HK / TPB.
export const ozpZones = pgTable(
  "ozp_zones",
  {
    id: serial("id").primaryKey(),
    planNo: varchar("plan_no", { length: 32 }).notNull(),
    zoneCode: varchar("zone_code", { length: 32 }).notNull(),
    zoneCategory: varchar("zone_category", { length: 64 }).notNull(),
    areaSqm: doublePrecision("area_sqm").notNull(),
    geom4326: multiPolygon("geom_4326", 4326).notNull(),
    geom2326: multiPolygon("geom_2326", 2326).notNull(),
    avgSlopeDeg: doublePrecision("avg_slope_deg"),
    maxSlopeDeg: doublePrecision("max_slope_deg"),
    meanElevationM: doublePrecision("mean_elevation_m"),
    terrainSamples: integer("terrain_samples"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  },
  (table) => [
    index("idx_ozp_zones_geom_4326").using("gist", table.geom4326),
    index("idx_ozp_zones_geom_2326").using("gist", table.geom2326),
  ],
);

// Parsed Town Planning Board Notes per plan and zone code.
export const ozpRules = pgTable("ozp_rules", {
  id: serial("id").primaryKey(),
  planNo: varchar("plan_no", { length: 32 }).notNull(),
  zoneCode: varchar("zone_code", { length: 32 }).notNull(),
  planningIntention: text("planning_intention"),
  column1Uses: text("column_1_uses").array(),
  column2Uses: text("column_2_uses").array(),
  remarks: text("remarks"),
});

// Public transport stop locations (currently KMB / LWB bus stops).
export const transitStops = pgTable(
  "transit_stops",
  {
    id: serial("id").primaryKey(),
    externalId: varchar("external_id", { length: 32 }).notNull(),
    operator: varchar("operator", { length: 32 }).notNull(),
    nameEn: text("name_en").notNull(),
    nameTc: text("name_tc"),
    lat: doublePrecision("lat").notNull(),
    lng: doublePrecision("lng").notNull(),
    geom4326: point("geom_4326", 4326).notNull(),
    geom2326: point("geom_2326", 2326).notNull(),
  },
  (table) => [
    uniqueIndex("uq_transit_stops_external_id").on(table.externalId),
    index("idx_transit_stops_geom_2326").using("gist", table.geom2326),
  ],
);

// Saved AI evaluations and what-if scenarios.
export const planningScenarios = pgTable("planning_scenarios", {
  id: uuid("id").defaultRandom().primaryKey(),
  parcelZoneId: integer("parcel_zone_id").references(() => ozpZones.id),
  userQuery: text("user_query").notNull(),
  spatialContext: jsonb("spatial_context").notNull(),
  aiRecommendation: jsonb("ai_recommendation").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
});
