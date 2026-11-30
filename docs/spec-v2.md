# v2.0 Roadmap — Phases 6–10

Source: shared Gemini plan "v2.0 Implementation Phases (Phases 6–10)" retrieved
2026-12-01, then validated against the live datasets and this codebase. Where the
source plan assumed data that is not actually available, the deviation is
recorded below rather than silently implemented.

Baseline: MVP phases 0–5 are complete (749 OZP zones / seven plans, PostGIS
spatial engine, CesiumJS map, grounded advisor, what-if simulation, scenarios).

## Status

| Phase | Focus | Status |
| --- | --- | --- |
| 6 | Transit, terrain, census layers | **Partial** — transit + terrain shipped; census blocked |
| 7 | TPB precedent engine | **Blocked** — location geometry blocked |
| 8 | Custom site drawing + 3D massing | **Complete** — massing sandbox, drawn sites, custom-site analysis |
| 9 | Multi-agent debate + brief export | **Complete** — three-lens review + Markdown brief |
| 10 | MVT streaming, auth, workspaces | **Partial** — MVT endpoint shipped; auth/workspaces blocked on Supabase |

## Data source verification (2026-12-01)

| Dataset | Source | Works? | Notes |
| --- | --- | --- | --- |
| KMB/LWB bus stops | `data.etabus.gov.hk/v1/transport/kmb/stop` | Yes | 6,746 stops with lat/lng, updated daily, no key |
| MTR station coordinates | MTR open data | No | `mtr_lines_and_stations.csv` has names/codes but **no coordinates** |
| DTM 5 m | Lands Department `Whole_HK_DTM_5m.zip` | Yes | 28.7 MB zip → one 302 MB ASCII grid, EPSG:2326 |
| STPU statistics | Census 2021 `STPUG_21C.zip` | Yes | CSV/XLSX, **no boundary geometry** |
| STPU boundaries | CSDI GeoPortal | Blocked | `Token Required` (499) without a valid API token |
| TPB decisions | `ozp.tpb.gov.hk/api/APPStatistic?...&type=xml` | Yes | App no., zoning, use, site area, decision, date — **no coordinates** |
| TPB application locations | CSDI GeoPortal | Blocked | Same CSDI token requirement |
| CSDI API (sample key) | Provided in chat | No | Returns `Invalid Token`; WFS on public layers works without a token |

Consequences:

- Transit access is **bus-only** until rail coordinates are available. The UI and
  advisor label it that way; never describe it as total public transport access.
- The census jobs/residents ratio cannot be computed without STPU boundaries.
  It is deliberately absent rather than estimated.
- TPB precedents can be ingested by plan/address today, but map pins and
  "within 500 m" ranking need application geometry.

## Phase 6 — what shipped

**Schema** (`src/db/schema.ts`)

- `transit_stops`: `external_id`, `operator`, `name_en`, `name_tc`, `lat`, `lng`,
  `geom_4326`, `geom_2326` (GiST indexed), unique `external_id`.
- `ozp_zones` gains `avg_slope_deg`, `max_slope_deg`, `mean_elevation_m`,
  `terrain_samples` (nullable; populated after re-seeding).

**Ingestion**

- `npm run data:transit` → `data/transit-stops.snapshot.json` (committed,
  ~0.95 MB, checksummed). A failed download leaves the previous snapshot intact.
- `npm run db:seed-transit` → loads the snapshot into PostGIS.
- `npm run data:terrain` → streams the DTM from `data/raw/` (gitignored),
  samples slope at 10 m across the zone bboxes, writes
  `data/terrain-zone-stats.json` (committed).
- `npm run db:seed-terrain` → applies those stats to `ozp_zones`.

Order matters: `db:push` → `db:seed` → `db:seed-transit` → `data:terrain` →
`db:seed-terrain`. Re-running `db:seed` replaces zone ids, so re-run
`db:seed-terrain` afterwards.

**Spatial engine** (`src/lib/spatial.ts`)

- `getTransitAccess(zoneId)`: nearest stop distance from the zone **boundary**,
  stop name/operator, counts within 500 m and 1 km. Straight-line, not routing.
- Terrain is read from `ozp_zones` into `ZoneDetail` and `SpatialContext`.
- `ZonesResponse` (`/api/v1/zones/[id]`) now returns `transitAccess`; terrain
  arrives through `zone`.

**UI** (`ParcelInspector`)

- Four KPI tiles: nearest bus stop, stops within 500 m, average slope, mean
  elevation — with explicit caveats under the grid.

**Advisor**

- `SpatialContext.transitAccess` and `SpatialContext.terrain` are injected into
  the prompt. The system prompt forbids inventing rail links or turning the DTM
  into a geotechnical assessment.
- Local heuristic: transit adjusts fit scores (+5 ≤300 m, +2 ≤800 m, −3 ≤1200 m,
  −8 beyond) and steep sites (≥15°) penalise heavy-footprint uses (−6, or −10
  at ≥20°). No seeded industrial zone currently exceeds 10.5°, so this only
  binds when the advisor proposes heavy uses on steeper green/rural parcels.

**Verification**

- 6,746 stops loaded; 749/749 zones have terrain samples (307,785 samples).
- Zone detail request: ~230–280 ms locally.
- Advisor fallback: 200–650 ms, no LLM key required.

## Phase 6 — remaining

1. **Census (blocked).** Needs a valid CSDI token to pull STPU boundaries.
   Then: `stpu_demographics` table, `resident/working` ratio around a parcel,
   and a jobs-housing sentence in the advisor.
2. **Rail transit.** Either a CSDI rail layer or a curated official coordinate
   list. Add `mode` to `transit_stops` so bus and rail are counted separately.
3. **Map layer toggles.** `LayerToggles` for stops and density, client-side only
   (no refetch on toggle).
4. **Transit frequency.** Stop presence is not service quality. The next honest
   step is route-stop counts, which needs the route-stop dataset keyed by stop.

## Phase 7 — precedent engine, when unblocked

The decisions XML gives outcomes but not geometry. Two viable paths:

- **With CSDI token:** pull the application layer, store `geom_4326` /
  `geom_2326`, serve `/api/v1/zones/[id]/precedents` with `ST_DWithin(..., 500)`,
  and render pins.
- **Without:** match decisions to plans by zone code and address string, show an
  approval-rate table in a Precedents tab, and do **not** claim proximity.

Do not geocode free-text addresses to fake a distance.

## Phase 8 — what shipped

**Deterministic math** — `src/lib/planning-math.ts` is pure TypeScript with no
Cesium or fetch dependency: footprint from coverage, GFA from footprint ×
storeys, implied plot ratio, height, jobs/flats capacity, and an approximate
ring area for drawn sites. Four templates (logistics, I&T campus, residential,
mixed) carry default storeys, coverage, floor-to-floor and an **indicative**
benchmark plot ratio. Ten `node:test` cases run with `npm test`.

**Live 3D** — `CityMapCanvas` accepts an optional `massing` overlay. It scales
the outline about its centre by `sqrt(coverage)` so the footprint carries the
requested share of site area, then extrudes it. Slider changes mutate the
existing entity in place; parcel and drawn-site overlays share the same path.

**Controls** — `MassingControls` sits in both drawers: template selector,
storeys and coverage sliders, a 3D switch, and live GFA / plot ratio / height /
capacity. It warns above the template's indicative benchmark and states that the
arithmetic is not a statutory control.

**Custom site drawing** — `DrawSiteTool` runs inside the Cesium canvas:
click to add vertices, click the first point or double-click to close, Esc to
cancel. It draws points, a live preview line and a persistent outline/fill, and
caps the ring at 400 points server-side.

**Custom-site analysis** — `POST /api/v1/analyze-custom-site` takes the ring,
clips it against OZP zones in EPSG:2326, and returns site-wide composition
(including an explicit "Outside OZP" share), zones crossed with overlap shares,
250 m constraints, nearest bus stop, area-weighted terrain, and a grounded
advisor response. Because a site can cross several plans, statutory permission
lists are deliberately **not merged** — the advisor returns "Not loaded" rather
than applying one plan's Column 1/2 list to the whole boundary.

**Design limits**

- The drawn polygon is a screening boundary, not a surveyed lot; the API caps it
  at 500 ha and requires 3–400 points.
- Drawing is pointer-only; there is no keyboard vertex placement yet.
- A custom site's advisor uses the dominant zone category for template choice
  but never claims statutory permissions.

## Phase 9 — what shipped

**Three-lens review** — `src/lib/advisor-agents.ts` produces economist,
environmental and statutory perspectives plus a consensus verdict from the same
`SpatialContext` the advisor uses. It is one structured LLM call when a key is
configured, and a deterministic fallback otherwise (provider badge stays
honest). `POST /api/v1/planning-debate` accepts either `parcelId` or a drawn
polygon, so both drawers share it.

**Debate UI** — `DebateTabs` renders the three lenses plus Consensus in a
segmented control, with fit score, conditions and a refresh action.

**Feasibility brief** — `src/lib/brief.ts` is a pure Markdown builder covering
site facts, composition, zones crossed, constraints, the massing scenario, the
advisor result and the three-lens review, with the advisory disclaimer repeated
at the end. The drawer exports it as a `.md` download.

**Deviation from the source plan**

- Export is Markdown only. The plan suggested a canvas snapshot for a PDF; that
  would require `preserveDrawingBuffer` on the Cesium canvas (a permanent
  performance cost) and a PDF renderer. The Markdown brief carries the same
  facts and can be printed, and no numbers are lost.
- The source plan proposed three independent agent calls. One grounded call
  avoids three divergent context payloads and triple token cost; the lenses are
  still separated in the schema and UI.

## Phase 10 — what shipped

**MVT endpoint** — `GET /api/v1/tiles/[z]/[x]/[y]` cuts PostGIS geometry with
`ST_TileEnvelope`, transforms to Web Mercator (3857), simplifies with
`ST_AsMVTGeom` (4096 extent, 64 px buffer) and returns a `zones` layer via
`ST_AsMVT`, with feature id and `plan_no` / `zone_code` / `zone_category` /
`area_sqm` properties. Responses are cached for a day
(`s-maxage=86400, stale-while-revalidate=604800`); empty tiles return 204.

Verified locally: z12 San Tin tile 64 KB in ~120 ms, z8 overview 48 KB, ocean
tile 204.

**Blocked**

- Auth and team workspaces need a Supabase project. The local Docker PostGIS has
  no auth schema, so `workspaces`, `workspace_scenarios`, the `/workspaces`
  dashboard and signed-in portfolios are not built.
- The Cesium client still loads OZP through `/api/v1/zones?bbox=...` (749 zones,
  one request). Consuming MVT requires a vector-tile renderer (MapLibre/Deck.gl)
  or a custom Cesium loader; the endpoint is ready for that switch, but changing
  the 3D engine is a separate decision.

## Parallel track: test and CI foundation

The earlier `docs/next-phases.md` plan is superseded for feature direction, but
its Phase 7 (Vitest + API integration tests + Playwright + GitHub Actions) stays
on the critical path. Recommended order:

1. Vitest for zone-code normalization, category mapping, pathway reconciliation,
   rezone aggregation, and bbox parsing.
2. API integration tests against a seeded PostGIS container, including transit
   and terrain fields.
3. Playwright for map/boot, parcel selection, local advisor, simulate/save.
4. CI with `db:push`, `db:seed`, `db:seed-transit`, `db:seed-terrain`,
   `db:verify-ozp`, `audit:advisor`.

## Open decisions

- CSDI API token ownership (needed for census boundaries, TPB geometry, rail).
- Whether TPB precedents ship as an address/plan table before geometry exists.
- Whether Phase 8 (draw + massing) or the CI track comes next.
