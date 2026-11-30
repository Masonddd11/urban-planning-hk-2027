# Next Implementation Phases

> **Superseded for feature direction by [`docs/spec-v2.md`](./spec-v2.md)**, which
> adopts the v2.0 Phase 6–10 roadmap and records what is actually data-available.
> The test/CI plan below (Phase 7 here) is still the reference for engineering
> rigour and is folded into spec-v2 as a parallel track.

Baseline as of 2026-12-01: MVP phases 0–5 are implemented. The app has 749 OZP
zones across seven plans, 126 rule rows, CesiumJS 3D tiles, the spatial engine,
parcel inspector, local-heuristic advisor, what-if simulation, saved scenarios,
and URL state. Local Docker PostGIS is verified; Supabase and live LLM output
are not yet configured. There is no CI or automated test framework.

The recommended order is 6 → 7 → 8/9 in parallel → 10. Phase 6 is the highest
data-quality risk; Phase 7 makes every later change safe.

## Phase 6 — North District completeness and plan-specific statutory rules

**Goal:** move from a convincing prototype to defensible planning data.

**Tasks**

1. Decide the North District boundary for the MVP:
   - Current core: Fanling / Sheung Shui, Fanling North, Kwu Tung South.
   - Candidate additions: Ping Che & Ta Kwu Ling (`S/NE-TKL/14`), Ta Kwu Ling
     North (`S/NE-TKLN/2`), Sha Tau Kok (`S/NE-STK/2`), Man Kam To
     (`S/NE-MKT/7`), Lin Ma Hang (`S/NE-LMH/2`), Fu Tei Au & Sha Ling
     (`S/NE-FTA/18`), and Lok Ma Chau Loop (`S/LMCL/2`).
2. Replace the standardized Master Schedule of Notes lists with plan-specific
   Column 1/2 extracts for all seeded plans.
3. Fill the intentionally empty rule rows for `OU`, `CDA`, `C/R`, `REC`, and
   `R(D)` using the plan-specific Notes and annotations.
4. Add rule provenance fields (`sourceUrl`, `asOf`, `quality`) or a
   `data_sources` table; record which plan and Notes page supplied each rule.
5. Add a repeatable OZP refresh script: download, validate geometry, update
   `data/`, re-seed, and record checksums/retrieval dates.
6. Expand the advisor audit from 15 to 25–30 parcels spanning every plan and
   every rule family.

**Acceptance**

- Every seeded zone has a plan-specific rule row; no `UNKNOWN` rule fallback.
- Zero invalid geometries and zone-code coverage remains complete.
- The advisor audit has zero invented permissions across the expanded set.
- `data/README.md` records source, licence, retrieval date, and plan scope.
- Adding the remaining North District plans is an explicit scope decision, not
  a silent omission.

## Phase 7 — Test and CI foundation

**Goal:** make changes verifiable before adding more data or AI behavior.

**Tasks**

1. Add Vitest for unit tests: zone-code normalization, category mapping,
   advisor schema/pathway reconciliation, rezone aggregation, bbox parsing.
2. Add API integration tests against a seeded PostGIS container:
   `/api/v1/zones`, `/api/v1/zones/[id]`, `/api/v1/analyze-parcel`,
   `/api/v1/simulate-rezone`, `/api/v1/scenarios`.
3. Add Playwright E2E coverage for:
   - initial map + CSDI/OZP status
   - North District quick-jump
   - parcel click → inspector
   - Ask AI with `ADVISOR_PROVIDER=local`
   - simulate → save → URL state
   - 2.5D fallback when tiles are unavailable
4. Add GitHub Actions: `npm ci`, lint, typecheck, build, DB init/push/seed,
   `db:verify-ozp`, `audit:advisor`, and tests.
5. Add error boundaries and empty/error states for API/DB/LLM failures.

**Acceptance**

- CI is green on the default branch.
- A fresh checkout can seed a test database and run the suite repeatably.
- Critical map, parcel, advisor, simulation, and fallback paths are covered.
- No live AI key is required for CI.

## Phase 8 — Live AI, citations, and evaluation

**Goal:** turn the provider-ready advisor into a live, auditable feature.

**Tasks**

1. Configure a Gemini or OpenAI key as a server-only secret and validate the
   live provider path against the same Zod schema.
2. Add prompt versioning and an evaluation fixture set; record provider/model,
   latency, schema pass/fail, and fallback reasons.
3. Show citations in the advisor drawer: plan number, zone code, 1 km / 2 km
   metrics, and which statutory Notes were used.
4. Add confidence/uncertainty labels, especially for empty or plan-specific
   rule rows.
5. Add rate limiting, request timeouts, cost logging, and redaction.
6. Run the expanded 25–30 parcel grounding audit with the live provider.

**Acceptance**

- Live AI passes the Zod schema on ≥90% of first attempts.
- Zero invented zone codes or permissions on the expanded audit.
- Parcel analysis completes in under 8 seconds for the MVP districts.
- No AI or database key is exposed to client components.
- The UI clearly distinguishes live AI from local-heuristic fallback.

## Phase 9 — Product completion and map performance

**Goal:** close the remaining P2/experience gaps and make territory-scale use
plausible.

**Tasks**

1. Refactor the map to fetch zones by viewport bbox with debounce/caching; it
   currently loads all 749 zones once.
2. Add parcel/plan search, plan filters, and a clearer selected-parcel
   highlight.
3. Add custom polygon draw across multiple parcels (P2).
4. Add feasibility brief export as Markdown/PDF (P2).
5. Add scenario history detail and side-by-side scenario comparison.
6. Improve camera framing, 3D massing styling, layer opacity, and 2.5D
   fallback messaging.
7. Verify ≥30 FPS while orbiting, <500 ms viewport zones, and desktop 1280px+
   layout.

**Acceptance**

- Viewport requests stay under 500 ms and do not return the full territory.
- P2 export and polygon-draw flows work end to end.
- Saved scenarios can be reopened and compared.
- Desktop map holds ≥30 FPS with overlays active.

## Phase 10 — Production deployment and operations

**Goal:** move from local Docker to a reproducible deployed environment.

**Tasks**

1. Provision Supabase; switch from `drizzle-kit push` to generated migrations
   and a migration runner for dev/staging/prod.
2. Deploy the Next.js app, configure environment variables, security headers,
   CORS, and image/tile caching.
3. Add structured logs, error tracking, health checks, and alerts for API
   latency, AI failures, and database wakeups.
4. Add backups/restores and a scheduled OZP refresh job.
5. Decide whether authentication/rate limiting is needed before public access;
   MVP currently excludes auth/RBAC.
6. Document rollback and incident procedures.

**Acceptance**

- A fresh environment can be created from migrations and seed scripts.
- Deployed app has monitoring, backups, and a tested rollback.
- OZP data refresh is reproducible and does not require a redeploy.
- Public access has an explicit auth/rate-limit decision.

## Open decisions

- Full North District coverage vs the current Fanling / Sheung Shui–Kwu Tung
  South development core.
- Supabase project URL and credentials.
- Live LLM provider, model, and key ownership.
- Deployment target and whether the demo is public or internal.
- Whether P2 features (custom polygon, export) come before or after live AI.

## Immediate next step

Start Phase 6 by adding the remaining North District plans and replacing the
standardized rule lists with plan-specific OZP Notes. Phase 7 should land
immediately after so the expanded data and AI behavior are covered by CI.
