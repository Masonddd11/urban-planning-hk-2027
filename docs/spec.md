# Spec: Hong Kong 3D AI Urban Planning Advisor

Status: MVP phases 0–5 implemented and verified against local Docker PostGIS. Source docs: `hk_3d_city_planning_ai_spec.md` (v1.2), `hk_3d_city_planning_ai_prd.md` (v1.0), `hk_3d_city_planning_ai_app_flow.md` (v1.0), `hk_3d_city_planning_ai_implementation_plan.md` (v1.0).

## Objective

Build a web-based 3D urban-planning decision-support workspace for Hong Kong. Planners and consultants inspect statutory OZP land-use zones over real 3D building massing, select a rural or underutilized parcel, and receive deterministic spatial metrics plus an AI planning recommendation grounded in the parcel's statutory Notes.

MVP scope: San Tin Technopole, Kwu Tung North, North District (Fanling / Sheung Shui, Fanling North, Kwu Tung South), and Hung Shui Kiu/Ha Tsuen. Desktop-first at 1280px+. Territory-wide coverage is out of scope.

## Tech Stack

- Next.js App Router, TypeScript, Tailwind CSS
- shadcn/ui primitives (Radix) for HUD controls, cards and dialogs
- PostgreSQL + PostGIS (Supabase free tier)
- Drizzle ORM + drizzle-kit
- CesiumJS for CSDI 3D Tiles; 2.5D OZP fallback if tiles fail (Deck.gl + MapLibre is an alternative engine)
- Gemini/OpenAI with structured JSON output, validated by Zod
- npm as package manager

## Commands

```bash
npm install
npm run dev            # Next.js dev server
npm run build          # production build / typecheck
npm run lint           # ESLint
npm run typecheck      # tsc --noEmit
npm run db:init        # enable PostGIS
npm run db:push        # drizzle-kit push
npm run db:seed        # seed the seven target OZP plans + rules
npm run db:verify      # verify schema, indexes, SRIDs, MultiPolygon validity
npm run db:verify-ozp  # verify seeded geometry bounds and rule coverage
npm run audit:advisor # 15-parcel grounding audit using the local advisor
npm run db:generate    # generate SQL migrations
npm run db:studio      # Drizzle Studio
```

Local PostGIS: `docker compose up -d db` (see `docker-compose.yml`). Set `DATABASE_URL` in `.env.local`.

## Project Structure

```text
src/app/                 Next.js pages and API route handlers
src/components/ui/       shadcn/ui + Radix primitives
src/components/map/      CityMapCanvas, ZoneLegend, DistrictSwitcher
src/components/advisor/  ParcelInspector, PlanningAdvisorPanel, RezoneSimulator
src/db/                  Drizzle client, custom PostGIS types, schema
src/lib/                 spatial SQL, advisor prompt/schema, zone colors
scripts/                 DB init/verify and OZP seed scripts
public/data/             static fallback GeoJSON
docs/                    specification and planning docs
```

## Code Style

- TypeScript strict mode; avoid `any` in application code.
- Server-only DB/LLM code stays under `src/db`, `src/lib`, and route handlers.
- Spatial SQL uses Drizzle's `sql` template tag; no string interpolation of user input.
- Land-use colors come from one shared mapping, never per-component literals.
- API responses use explicit types and Zod validation at boundaries.

## Testing Strategy

No unit-test framework is configured yet. Verification is:

1. `npm run build`, `npm run lint`, and `npm run typecheck` pass.
2. `npm run db:init` enables PostGIS.
3. `npm run db:push` succeeds with no PostGIS system-table warnings.
4. `npm run db:verify` inserts a dummy MultiPolygon and confirms `ST_IsValid` is true.
5. `npm run db:seed` seeds 749 OZP polygons and 126 rule rows.
6. `npm run db:verify-ozp` confirms zero invalid geometries, 749 zones, rule coverage, and centroid bounds inside Hong Kong.
7. `npm run audit:advisor` checks 15 parcels for schema validity, 100%-summing mixes, and pathway consistency.
8. API smoke checks cover `/api/v1/zones`, `/api/v1/zones/[id]`, `/api/v1/analyze-parcel`, `/api/v1/simulate-rezone`, and `/api/v1/scenarios`.

The 15-parcel grounding audit remains a manual Phase 4 acceptance gate. Add automated unit/integration tests as the next engineering step.

## Boundaries

- Always: run `npm run build` before committing; cite data source and as-of date in AI output; keep the advisory disclaimer visible.
- Ask first: schema changes beyond the documented tables, adding paid infrastructure, changing the MVP district scope.
- Never: commit `.env*` secrets or API keys; fabricate zoning data or statutory permissions; let the LLM answer from memory; expose server keys to client components.

## Success Criteria — MVP

- 3D CSDI building tiles load over the four target districts with color-coded OZP polygons (2.5D fallback if tiles fail).
- 749 seeded OZP zones and 126 rule rows; zero invalid geometries and all zone codes have a rule row.
- Parcel click opens the inspector with Plan No., Zone Code, area, 1 km / 2 km mix, OZP Notes, and adjacent constraints.
- AI advisor returns a Zod-valid response grounded in PostGIS context and loaded Notes; local fallback is used when no LLM key is configured.
- What-if simulation returns before/after 1 km and 2 km deltas; saved scenarios persist to `planning_scenarios`.
- URL state restores district, selected parcel, and proposed category.
- `npm run build`, `npm run lint`, and `npm run typecheck` pass; no secrets checked in.

## Open Questions

- Supabase project URL/keys are not yet supplied; local Docker PostGIS is used until then.
- Set `GEMINI_API_KEY` or `OPENAI_API_KEY` to enable live advisory output; without one the deterministic fallback is used.
- Annotated `OU`, `CDA`, `C/R`, `REC`, and `R(D)` zones intentionally have empty Column 1/2 lists; plan-specific Notes should be loaded before claiming permissions.
- The standardized MSN lists may differ from plan-specific Notes; run the 15-parcel audit before relying on precise Column 1/2 pathways.
