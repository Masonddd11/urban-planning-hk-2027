# urban-planning-hk-2027

<img src="assets/icon.svg" width="64" height="64" alt="">

A 3D Hong Kong urban-planning decision-support workspace. The MVP targets the
Northern Metropolis corridor: San Tin Technopole, Kwu Tung North, North
District (Fanling / Sheung Shui, Fanling North, Kwu Tung South), and Hung Shui
Kiu/Ha Tsuen.

Planners inspect color-coded statutory OZP zones over real 3D building massing,
select a rural or underutilized parcel, and receive deterministic PostGIS
metrics plus an AI recommendation grounded in the parcel's Town Planning Board
Notes.

## Current status

MVP phases 0–5 are implemented: the Next.js workspace, seven-plan OZP seed
(749 zones), CesiumJS 3D map, PostGIS spatial context engine, parcel inspector,
grounded AI advisor, what-if rezoning simulation, saved scenarios, and
URL-synced state. The database is verified against local Docker PostGIS; swap
in a Supabase `DATABASE_URL` when the project is provisioned.

v2 Phase 6 is partial: 6,746 KMB/LWB bus stops and per-zone slope/elevation
statistics from the Lands Department 5 m DTM are wired into the inspector and
advisor. The census jobs/residents layer is blocked until a valid CSDI API
token is available — see [docs/spec-v2.md](docs/spec-v2.md).

v2 Phase 8 is complete: a massing sandbox lets you pick a use template, drag
storeys and site coverage, and see an extruded block with live GFA, plot ratio,
height and capacity — on a parcel or on a custom drawn site. Drawn sites get the
same PostGIS clipping and grounded AI analysis as parcels.

v2 Phase 9 is complete: a three-lens review (economy, environment, statutory)
adds a consensus verdict, and both drawers export a Markdown feasibility brief.
Phase 10 ships a PostGIS MVT endpoint; auth and workspaces await Supabase.

v3 Phase 11 is complete: a territory-wide site scanner ranks all seeded OZP
parcels against area, slope, transit and conservation filters, draws numbered
pins on the map, and opens the full inspector from a ranked result.

The AI advisor uses Gemini or OpenAI when a key is configured. Without a key it
returns a deterministic heuristic built from the PostGIS context and loaded OZP
Notes, clearly labelled as a fallback.

## Screenshots

![3D OZP map over the North District](docs/screenshots/v7-3d-san-tin.png)

![Parcel inspector with transit, terrain, and the grounded advisor](docs/screenshots/v3-parcel.png)

![Massing sandbox with a live extruded block](docs/screenshots/v4-massing-tall.png)

![Drawn custom site with clipped composition and massing](docs/screenshots/v5-custom-site.png)

![Three-lens review and consensus verdict](docs/screenshots/v6-debate-consensus.png)

![Site opportunity scanner with ranked candidates](docs/screenshots/v8-scanner.png)

## Stack

- Next.js App Router + TypeScript + Tailwind CSS
- shadcn/ui primitives (Radix) composed into the custom HUD material system
- PostgreSQL + PostGIS via Supabase or local Docker
- Drizzle ORM + drizzle-kit
- CesiumJS for CSDI 3D Tiles with 2.5D OZP fallback
- Gemini/OpenAI structured output validated with Zod

## Quick start

```bash
npm install
docker compose up -d db
cp .env.example .env.local   # PowerShell: Copy-Item .env.example .env.local
npm run db:init              # enable PostGIS
npm run db:push              # create tables and GiST indexes
npm run db:seed              # seed the target OZP plans + rules
npm run data:transit         # download + normalise the KMB/LWB bus stop snapshot
npm run db:seed-transit      # load bus stops into PostGIS
npm run data:terrain         # derive per-zone slope stats from the DTM (optional)
npm run db:seed-terrain      # apply terrain stats to ozp_zones
npm run db:verify-ozp        # verify geometry, CRS bounds, and rule coverage
npm run db:verify            # insert a test MultiPolygon and validate it
npm run dev
```

`npm run data:terrain` expects `data/raw/Whole_HK_DTM_5m.zip` from
<https://www.landsd.gov.hk/landsd_psi_data/SMO/data/Whole_HK_DTM_5m.zip>
(28.7 MB, expands to ~302 MB). Skip the two terrain steps to run without it;
the inspector shows "Terrain not loaded" rather than inventing values.

Open <http://localhost:3000>.

To use Supabase instead, replace `DATABASE_URL` in `.env.local` with the
project connection string, then run `npm run db:init`, `npm run db:push`,
`npm run db:seed`, `npm run db:verify-ozp`, and `npm run db:verify`.

## Live demo

<https://urban-planning-hk-2027.vercel.app>

Deployed on Vercel with a Neon PostGIS database connected through the Vercel
Marketplace. The database holds the 749 OZP zones, 6,746 bus stops and the
per-zone terrain statistics; the scanner materialised view is rebuilt after
seeding. The production deployment uses **DeepSeek (`deepseek-chat`)** through
the OpenAI-compatible provider path; without a key the advisor returns the
labelled `local-heuristic` fallback.

Suggested 3-minute recording flow:

1. Land on San Tin Technopole, click an `OU` parcel, show transit and slope.
2. Open **Massing sandbox**, drag storeys/coverage, switch **Show in 3D**.
3. **Find sites** → **Scan sites** → select #1; the camera flies and the
   inspector opens.
4. **Ask AI** (fallback badge), then **Convene review panel** → Consensus.
5. **Export feasibility brief (.md)**.

Redeploy with `vercel --prod`. If the zones are re-seeded, note that serial ids
change: rerun `db:seed-terrain` and `db:refresh-scanner` against that database.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Next.js dev server |
| `npm run build` | Production build and typecheck |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript without emitting |
| `npm test` | Unit tests with the Node test runner |
| `npm run db:init` | Enable the PostGIS extension |
| `npm run db:push` | Push the Drizzle schema to PostgreSQL |
| `npm run db:seed` | Seed the seven target OZP plans |
| `npm run data:transit` | Download and normalise the KMB/LWB bus stop snapshot |
| `npm run db:seed-transit` | Load the transit snapshot into PostGIS |
| `npm run data:terrain` | Derive per-zone slope/elevation stats from the 5 m DTM |
| `npm run db:seed-terrain` | Apply terrain stats to `ozp_zones` |
| `npm run db:refresh-scanner` | Rebuild the scanner materialised view |
| `npm run db:verify-ozp` | Verify OZP geometry, CRS bounds, and rule coverage |
| `npm run audit:advisor` | Run the 15-parcel grounding audit with the local advisor |
| `npm run db:generate` | Generate SQL migrations |
| `npm run db:studio` | Open Drizzle Studio |
| `npm run db:verify` | Verify schema, indexes, SRIDs, and MultiPolygon validity |

## Project layout

```text
src/app/                 pages and API route handlers
src/components/ui/       shadcn/ui primitives
src/components/map/      Cesium map canvas, legend, district switcher
src/components/advisor/  parcel inspector, AI advisor, what-if simulator
src/db/                  Drizzle client, PostGIS custom types, schema
src/lib/                 spatial queries, advisor logic, shared zone colors
scripts/                 database init/verification and OZP ingestion
public/data/             static GeoJSON fallback
docs/                    specification
```

## Documentation

- [docs/spec.md](docs/spec.md) — consolidated MVP specification
- [docs/spec-v2.md](docs/spec-v2.md) — v2 Phase 6–10 roadmap, data-source verification, blockers
- [docs/next-phases.md](docs/next-phases.md) — earlier post-MVP plan; superseded for features, still the reference for CI/tests
- [AGENTS.md](AGENTS.md) — working rules and non-obvious constraints

## Data

Use official HKSAR sources: CSDI 3D Tiles, DATA.GOV.HK / Town Planning Board
statutory plan GIS, and the Master Schedule of Notes. Record licence and
retrieval date for any checked-in dataset. AI output is exploratory planning
advice, not a Town Planning Board determination.
