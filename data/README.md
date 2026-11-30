# Northern Metropolis OZP data

These files are derived from the Town Planning Board's statutory planning data
and are used by Phase 1 of the MVP.

## Plans

| Plan | Area | Source |
| --- | --- | --- |
| `S/STT/2` | San Tin Technopole | TPB `OZP_PLAN` ArcGIS layer |
| `S/KTN/4` | Kwu Tung North | TPB `OZP_PLAN` ArcGIS layer |
| `S/FSS/28` | Fanling / Sheung Shui | TPB `OZP_PLAN` ArcGIS layer |
| `S/FSSE/2` | Fanling / Sheung Shui Extension Area | TPB `OZP_PLAN` ArcGIS layer |
| `S/FLN/5` | Fanling North | TPB `OZP_PLAN` ArcGIS layer |
| `S/NE-KTS/22` | Kwu Tung South | TPB `OZP_PLAN` ArcGIS layer |
| `S/HSK/4` | Hung Shui Kiu and Ha Tsuen | TPB `OZP_PLAN` ArcGIS layer |

## Files

- `ozp_northern_metropolis.geojson` — 749 zoning polygons, EPSG:4326, with
  normalized `planNo`, `zoneCode`, `baseZoneCode`, `zoneCategory`, and
  `spuseEng` properties.
- `ozp-rules.seed.json` — standardized Column 1/2 schedules and planning
  intentions from the Town Planning Board Master Schedule of Notes (MSN).
  Annotated `OU`, `CDA`, `C/R`, `REC`, and `R(D)` zones intentionally have no
  inferred permissions; the app asks the user to consult the plan-specific
  Notes instead.
- `transit-stops.snapshot.json` — 6,746 KMB/LWB bus stops (WGS84 lat/lng),
  normalised and checksummed by `scripts/fetch-transit.ts`. Bus stops only; MTR
  station coordinates are not published in MTR open data.
- `terrain-zone-stats.json` — per-zone average/max slope and mean elevation
  sampled at 10 m from the Lands Department 5 m DTM, produced by
  `scripts/compute-terrain.ts`. Screening values, not an engineering survey.

## Retrieval

- Zoning polygons:
  `https://www.ozp.tpb.gov.hk/arcgis2/rest/services/SPP3/OZP_PLAN/MapServer/1000/query`
  with `f=geojson`, `outSR=4326`, filtered by `OZP_PLAN_NO`.
- Plan Notes:
  `https://www.ozp.tpb.gov.hk/api/Plan/PlanNote?planNo=<encoded plan number>`
- Master Schedule of Notes:
  `https://www.tpb.gov.hk/en/resources/master_schedule_of_notes.html`

Retrieved 2026-12-01.

## v2 layers

- Bus stops: `https://data.etabus.gov.hk/v1/transport/kmb/stop` (KMB/LWB stop
  list, JSON, refreshed daily; dataset page
  `https://data.gov.hk/en-data/dataset/hk-td-tis_21-etakmb`). Raw download is
  transient; only the normalised snapshot is committed.
- Terrain: `https://www.landsd.gov.hk/landsd_psi_data/SMO/data/Whole_HK_DTM_5m.zip`
  (dataset page `https://data.gov.hk/en-data/dataset/hk-landsd-openmap-5m-grid-dtm`).
  The 28.7 MB archive expands to a ~302 MB ASCII grid kept in `data/raw/`
  (gitignored); only the derived per-zone statistics are committed.
- DTM caveat: the model includes vegetation and elevated roads and is accurate
  to about ±5 m, so slope is a screening flag for the advisor, not a
  geotechnical finding.

## Not yet available

- STPU boundary geometry (census jobs/residents ratio) and TPB application
  locations are only published through the CSDI GeoPortal, which requires a
  valid API token. `portal.csdi.gov.hk` returns `Token Required` / `Invalid
  Token` without one. Do not approximate these layers.

## Licensing

The HKSAR Government's digital planning data is published for re-use under the
DATA.GOV.HK Terms and Conditions and the Town Planning Board's digital planning
data terms. This repository keeps only the filtered MVP subset; do not remove
attribution or represent AI output as a Town Planning Board determination.
