# v3.0 Roadmap — Phases 11–14

Source: shared Gemini plan "v3.0 Implementation Plan (Phases 11–14)" retrieved
2026-12-01. Prerequisite Phases 0–10 are implemented except the externally
blocked pieces (see `docs/spec-v2.md`).

## Status

| Phase | Focus | Status |
| --- | --- | --- |
| 11 | Proactive Site Opportunity Scanner | **Complete** — materialised view, ranking API, filter panel, ranked map pins |
| 12 | Infrastructure & environmental impact | Not started — PG 12C / 13G availability not yet verified |
| 13 | Financial pro-forma & yield calculator | Not started |
| 14 | Production launch, ETL, ops | Not started — auth/workspaces still blocked on Supabase |

## Phase 11 — what shipped

**Feature table** — `scripts/refresh-scanner.ts` builds
`mv_parcel_features` (749 rows): parcel id, plan, zone, area, average slope,
centroid, nearest bus stop within 3 km, and a CA/CPA flag within 200 m. It uses
the existing `ozp_zones` slope columns and `transit_stops`, so no new data
ingest was needed. Run `npm run db:refresh-scanner` after `db:seed` and after a
terrain refresh.

**Ranking API** — `POST /api/v1/scanner` accepts
`zoneCategories`, `minAreaHa`, `maxSlopeDeg`, `maxTransitM` and
`excludeConservation`, and returns up to 20 parcels ordered by an explicit
suitability score:

```
35 × min(area_ha / 5, 1)
+ 30 × max(0, 1 − avg_slope_deg / 25)
+ 35 × max(0, 1 − nearest_transit_m / 3000)
```

Warm requests take ~30 ms against the materialised view (target was <200 ms).
The API always returns the components alongside the score; it is labelled a
screening score, not a planning merit score.

**UI** — `SiteScannerPanel` is a modal with category chips, area/slope/transit
sliders and a conservation switch. Results are ranked rows; selecting one flies
the camera and opens the inspector. `CityMapCanvas` renders numbered `#1–#20`
label pins and picks them back to their parcel.

**Verified** — 20 candidates returned for the default filter; #1 was
`S/FSS/28 · I`, 32.6 ha, 1.9° slope, 0 m to a bus stop, score 97.7. Clicking it
flew to Fanling and loaded the full inspector. No console errors.

## Phase 12 — next

The Deep Bay PG 12C and PG 13G datasets are the gating item. The DATA.GOV.HK
links point at CSDI-hosted layers, which are token-only (the same blocker as
STPU and TPB application geometry). The implementation should not begin until
the layers are confirmed downloadable; otherwise the "overlap %" would have to
be fabricated.

## Phase 13 — next

`src/lib/proforma.ts` should stay pure (GFA × efficiency → NLA → GDV/TDC →
margin and yield-on-cost) with unit tests, and every market assumption must be
an editable input with a disclaimer. It plugs into the existing massing metrics
without a network call and should join the feasibility brief.

## Phase 14 — next

Rate limiting and the cached `/demo` route are implementable now. GitHub Actions
ETL depends on the ingestion scripts being stable, and auth/workspaces still
require a Supabase project. Do not claim production readiness before those
exist.
