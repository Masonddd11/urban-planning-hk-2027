# AGENTS.md

## Project

`urban-planning-hk-2027` is a T3 Code project for a 3D Hong Kong urban-planning advisor. The MVP targets the Northern Metropolis corridor — San Tin Technopole, Kwu Tung North, North District (Fanling / Sheung Shui, Fanling North, Kwu Tung South), and Hung Shui Kiu/Ha Tsuen: users inspect color-coded statutory OZP zones on a 3D map, select a parcel, and receive PostGIS-derived spatial context plus an AI planning recommendation.

## Current state

- MVP phases 0–5 are implemented: Next.js 16.4.6 App Router + Tailwind, 749 seeded OZP zones across seven plans (126 rule rows), CesiumJS 3D map, PostGIS spatial engine, parcel inspector, grounded advisor with local fallback, what-if simulation, saved scenarios, and URL state. v3 Phase 11 (site opportunity scanner) is complete; v3 Phases 12–14 are queued (see `docs/spec-v3.md`). v2 status: Phase 6 is partial (transit + terrain live, census blocked on a CSDI token); Phase 7 is blocked (TPB decisions have no coordinates); Phase 8 is complete (massing sandbox, drawn sites, custom-site analysis); Phase 9 is complete (three-lens review + Markdown feasibility brief); Phase 10 is partial (MVT endpoint live, auth/workspaces blocked on Supabase).
- Agreed stack: Next.js App Router + TypeScript + Tailwind CSS; shadcn/ui primitives (Radix) composed into the HUD material system; Drizzle ORM + PostgreSQL/PostGIS (Supabase free tier); CesiumJS for CSDI 3D Tiles with a 2.5D OZP fallback; Gemini/OpenAI structured output; Zod validation. Deck.gl + MapLibre remains an alternative engine if Cesium is replaced.
- Commands: `npm run dev`, `npm run build`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run db:init`, `npm run db:push`, `npm run db:seed`, `npm run db:verify`, `npm run db:verify-ozp`, `npm run data:transit`, `npm run db:seed-transit`, `npm run data:terrain`, `npm run db:seed-terrain`, `npm run db:refresh-scanner`, `npm run audit:advisor`; local database via `docker compose up -d db`. Unit tests use the Node test runner through `tsx`; there is no browser E2E yet.
- `docs/spec.md` is the consolidated MVP spec, `docs/spec-v2.md` covers Phases 6–10, and `docs/spec-v3.md` covers Phases 11–14. `docs/next-phases.md` is superseded for feature direction but its CI/test plan is still referenced. This file is the quick reference for decisions an agent is likely to break.

## MVP scope and priorities

- P0: 3D map, color-coded OZP overlay with opacity and category filters, four district quick-jumps, parcel inspector, grounded AI advisor. P1: what-if rezoning, custom follow-up questions, saved scenario history. P2: custom polygon draw, feasibility brief export. Build P0 first.
- Desktop-first at 1280px+; do not spend MVP effort on mobile layouts.
- Explicitly out of scope: auth/RBAC/multi-user, traffic/daylight/wind simulation, land-price/ownership/lease data, and full territory-wide OZP PDF parsing. Seed the four target areas incrementally (seven plans).
- Acceptance targets: initial map under 3 s, viewport zones under 500 ms, AI analysis under 8 s, ≥30 FPS while orbiting; Zod schema pass rate ≥90% and zero invented permissions on the 15-parcel audit.
- Keep the MVP at a $0 baseline for map, data, and database; only variable LLM token cost is expected.

## Implementation order

Risk-first vertical slices; all six phases are implemented. Preserve this order for future changes: fix data/spatial foundations before UI polish.

- Phase 0: Next.js/Tailwind/Drizzle/Supabase foundation. Enable PostGIS, set `extensionsFilters: ["postgis"]` before the first `drizzle-kit push`, and verify GiST indexes on both geometry columns.
- Phase 1: seed the four target areas (seven OZP plans). Normalize imports with `ST_Multi(ST_MakeValid(...))`, derive `geom_4326` / `geom_2326` via `ST_Transform`, and compute `area_sqm` from `geom_2326`; give every distinct zone code an `ozp_rules` row. Keep `public/data/northern_metropolis_fallback.geojson`.
- Phase 2: 3D vertical slice. Align CSDI tiles with OZP polygons, add `DistrictSwitcher`, `ZoneLegend`, hover/click picking, and the bbox zones route.
- Phase 3: spatial engine and inspector. Compute clipped 1 km buffer intersections, 2 km metrics, and 250 m proximity checks for `CA`, `CPA`, `GB`, and `V`; render the drawer.
- Phase 4: Geo-RAG advisor. Strict Zod schema, injected `spatial_context` + OZP Notes, and the 15-parcel audit across `AGR`, `GB`, `I`, `OU`, `R(A)`, and `U`.
- Phase 5: what-if simulator, `GET/POST /api/v1/scenarios`, URL sync, `Cache-Control` on zones, and cold-wake/demo fallbacks.

## Architecture

- `src/app` — pages and API route handlers; `src/components/ui` — shadcn/Radix primitives; `src/components/map` — `CityMapCanvas`, `ZoneLegend`, `DistrictSwitcher`, `DrawSiteControl`; `src/components/advisor` — `ParcelInspector`, `CustomSitePanel`, `PlanningAdvisorPanel`, `MassingControls`, `DebateTabs`, `RezoneSimulator`, `ScenarioHistory`; `src/db` — Drizzle schema/client; `src/lib/spatial.ts` — PostGIS SQL; `src/lib/site.ts` — custom-site clipping; `src/lib/advisor.ts` / `advisor-agents.ts` — prompts and Zod schemas; `src/lib/planning-math.ts` — massing arithmetic; `src/lib/brief.ts` — Markdown brief.
- Endpoints: `GET /api/v1/zones?bbox=...`, `GET /api/v1/zones/[id]`, `POST /api/v1/analyze-parcel`, `POST /api/v1/analyze-custom-site`, `POST /api/v1/planning-debate`, `POST /api/v1/simulate-rezone`, `GET/POST /api/v1/scenarios`, `GET /api/v1/tiles/[z]/[x]/[y]`, `POST /api/v1/scanner`. Keep zone responses bbox-scoped and simplified (`ST_SimplifyPreserveTopology(geom_4326, 0.00005)`); never return the full territory per request. Custom sites are capped at 500 ha and 400 vertices.
- Cache `/api/v1/zones` with `Cache-Control: public, s-maxage=3600, stale-while-revalidate=86400`; statutory boundaries change infrequently.
- Compute 1 km / 2 km buffer composition, constraints, and OZP rules deterministically in PostGIS before any LLM call. OZP ingestion is offline/scheduled ETL; never make the app depend on a live CSDI or TPB portal request.
- 3D massing comes from CSDI 3D Tiles (use the 2.5D fallback if tiles fail). OZP zones stay 2D MultiPolygons (overlaid or extruded for display); keep spatial analysis on the 2D geometry.
- Never override the CSDI tileset with a flat `Cesium3DTileStyle` colour. It replaces the building materials/shading and makes the tiles look invisible against bright imagery; toggle `tileset.show` for the legend switch instead.
- UI is a full-bleed map with floating HUD: top-left district presets (default San Tin Technopole), bottom-left legend toggles, right 440px slide-over parcel/AI drawer, and a 1 km analysis ring on selection. Render OZP fills at ~55% opacity so 3D buildings remain readable. Do not wrap it in a generic dashboard shell.

## App flow and state

- Keep a single `/` canvas with URL-synced state: `?district=kwu-tung-north`, `?parcel=<id>`, and `?parcel=<id>&mode=simulate&proposed=industrial`. Sync with `useSearchParams` + shallow `router.replace`; do not add page transitions that reset the 3D camera.
- Parcel selection is deterministic-first: frame the parcel, draw the 1 km ring, load PostGIS stats and OZP Notes; only call the LLM after "Ask AI" or a custom question.
- Model the UI explicitly: `LOADING_MAP → IDLE_EXPLORE → PARCEL_SELECTED → ANALYZING_AI → AI_RESULTS_READY → SIMULATING_REZONE`, plus `ERROR_FALLBACK`.
- Filter and opacity changes are client-side only; do not refetch zones for legend toggles.
- Failure behavior is non-blocking: 3D tile failure keeps interactive 2.5D zoning with a status pill; unzoned sea/country-park clicks show a toast, not an empty drawer; AI failure keeps deterministic stats/Notes and offers retry; DB cold start after 2 s shows "Waking spatial database..." and falls back to `public/data/`.

## Non-obvious constraints

- Next.js 16.4.6 differs from older App Router APIs; read `node_modules/next/dist/docs/` before changing pages, layouts, route handlers, or config.
- `.env.local` points at local Docker PostGIS and is gitignored. `.env.example` is the only committed template; never commit real credentials.
- OZP seed data lives in `data/ozp_northern_metropolis.geojson`; rules live in `data/ozp-rules.seed.json`. `npm run db:seed` reloads PostGIS and regenerates the public fallback; update the `data/` files only through the ingestion script or a curated rule change.
- Rules come from the standardized Master Schedule of Notes, not per-plan PDFs. Annotated `OU`, `CDA`, `C/R`, `REC`, and `R(D)` zones intentionally have empty Column 1/2 lists; do not infer permissions from the label.
- Cesium loads its static assets/workers from the jsDelivr CDN via `CESIUM_BASE_URL` in `src/lib/map-config.ts`; importing the npm package alone is not enough. Keep the CDN version aligned with the installed `cesium` package.
- Live advisor output requires `GEMINI_API_KEY` or `OPENAI_API_KEY`; without one the route returns a clearly labelled `local-heuristic` response built from PostGIS context.
- WebGL map components access `window`: load them with `next/dynamic(..., { ssr: false })`.
- Drizzle's built-in `geometry()` is point-oriented. Define a `customType` for `geometry(MultiPolygon, srid)` and set `extensionsFilters: ["postgis"]` in `drizzle.config.ts`.
- Store each OZP geometry twice: `geom_4326` for GeoJSON serving and `geom_2326` for metric work. Use `ST_Area` / `ST_DWithin` only on EPSG:2326; GiST-index both columns.
- For land-use mixes, sum clipped `ST_Area(ST_Intersection(zone.geom_2326, ST_Buffer(target.geom_2326, buffer_m)))` by category. Never sum whole polygon areas inside `ST_DWithin`; large adjacent polygons otherwise skew the percentages.
- OZP Notes split into `column1Uses` (always permitted) and `column2Uses` (Section 16 permission required); Section 12A is rezoning. Retrieve these from the DB; never let the model recall statutory rules.
- Every AI response must pass a Zod schema and include `recommended_uses` (`use_name`, fit_score 0–100, rationale, statutory_pathway, key_risks), `district_balance_assessment`, and `environmental_and_buffer_flags`. Keep the advisory-only banner visible.
- Outputs are exploratory advice, not legal advice or Town Planning Board determinations.
- Keep LLM API keys in server-only env; never expose them to client components. Any CSDI key is server-only and belongs in `.env.local`, never in code or a committed file.
- Supabase free projects pause after 7 days idle; wake the database before demos and keep a static `public/data/` fallback.
- Prefer official sources (CSDI 3D Tiles, DATA.GOV.HK/TPB OZP GIS, Master Schedule of Notes); record licence and retrieval date. Never fabricate zones, geometries, statistics, or approvals.
- `transit_stops` contains KMB/LWB bus stops only (6,746, refreshed by `npm run data:transit`). MTR open data publishes station names but no coordinates, so never label the metric "public transport access" or imply rail. Distance is straight-line from the zone boundary, not a walking route.
- Terrain comes from the Lands Department 5 m DTM, which includes vegetation and elevated roads (±5 m). `avg_slope_deg` is a screening flag; never present it as a geotechnical or engineering finding.
- STPU boundaries and TPB application locations are CSDI-only and return `Token Required` without a valid token. The sample key `3967f8f3…` in chat history is invalid; do not retry it. The census jobs/residents ratio must stay absent, not estimated.
- Seed order is `db:push` → `db:seed` → `db:seed-transit` → `data:terrain` → `db:seed-terrain`. `db:seed` deletes and reinserts zones, so terrain stats must be reapplied afterwards. `data/raw/` (the 302 MB DTM) is gitignored; only derived snapshots are committed.

## Interface design system

The HUD follows the `apple-design` skill (installed at `~/.config/opencode/skills/apple-design/SKILL.md`): restraint, material hierarchy, physical motion and size-specific type. Interface primitives are shadcn/ui + Radix components under `src/components/ui`, composed with the HUD material classes.

- Use the shadcn primitives in `src/components/ui` (`Button`, `Input`, `Select`, `Slider`, `Switch`, `Tabs`, `Accordion`, `Badge`, `Card`) instead of raw HTML controls; add new ones with `npx shadcn@latest add <name>`.
- Use the system font stack (`--font-sans`); no webfont. Section labels use `.label` (9.5px, 0.085em tracking); figures use `.num` (tabular). Do not track all sizes at 0.16em+ — that is the old look.
- Two materials only: `.hud-material` for floating chrome (panels, drawer, status pill, loading card) and `.hud-surface` for grouped content inside it. Never stack a light translucent surface on another.
- Buttons and rows use `.pressable` so feedback lands on pointer-down, not release.
- The drawer enters from the right with `.drawer-enter`; any future exit must leave the same way.
- `.scroll-fade` replaces hard dividers at the drawer's scroll edge.
- `prefers-reduced-motion`, `prefers-reduced-transparency` and `prefers-contrast` are handled in `globals.css`; keep them working when adding components.
- This is still a full-bleed map HUD (top-left districts, bottom-left legend, right 440px drawer). Do not turn it into a dashboard shell.

## Land-use palette

Single source for map, legend, filters, and AI context: Residential `#F4A261` · Industrial/I&T/Logistics `#6D597A` · Commercial/Mixed `#E76F51` · G/IC `#457B9D` · Green Belt/Conservation/Agriculture `#2A9D8F` · Open Space `#8AB17D` · Undetermined/Rural `#E9C46A`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
