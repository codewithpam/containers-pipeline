# REN Nedgravde Containere — Data Pipeline

## Overview
Pipeline to ingest underground waste container (`REN_Nedgravde containere`) GeoJSON data, validate records, and export tables or converted files for analysis.

## Source & Live Data
- **Source:** REN (`REN_Nedgravde containere`)
- **Input format:** GeoJSON `FeatureCollection` (`Point` geometries, `CRS84` / WGS84 `[longitude, latitude]`)
- **Update mode:** TBD (live API/WFS URL or manual file drops)
- **Raw file location:** `data/raw/` (treated as read-only)

## Project Structure
- `data/raw/` — Immutable source snapshots
- `data/processed/` — Canonical/cleaned staging tables
- `data/exports/` — Task-specific outputs (CSV, Parquet, GeoJSON, etc.)
- `scripts/` — Ingestion, validation, and export scripts

## Provisional Schema (To Be Verified)
Each GeoJSON feature contains `geometry` coordinates plus these properties:
- `CONTAINERNUMBER` — Container identifier (verify uniqueness per container vs. per fraction)
- `ADDRESS` — Street/site address
- `LATITUDE`, `LONGITUDE` — Coordinates (verify consistency with `geometry.coordinates`)
- `FRACTION` — Waste fraction (e.g., *Restavfall*, *Papir*, *Bio*, *Glass/metall*, *Plast*, commercial/wash variants)
- `COUNTER` — Sensor/event counter (verify meaning and type)
- `FILLHEIGHT` — Fill level reading (verify units, range, and sentinel/missing values)
- `DATE` — Date string (`YYYYMMDD`; convert to ISO `YYYY-MM-DD` in staging)
- `TEMPERATURE` — Temperature reading (verify units, range, and sentinel/missing values)

## Planned Outputs
- [ ] Validation report (row count, nulls, duplicates, coordinate checks)
- [ ] Staged canonical table (e.g., Parquet or DuckDB/SQLite)
- [ ] Exported files (e.g., CSV summary, filtered GeoJSON)

## Known Caveats & Status
- Status: Skeleton only; schema values and edge cases are unverified.
- Note: Early inspection showed a truncated copy around container `4061` (*Hana Skole og idrettshall*), so confirm full file integrity before exporting.

## How to Run
Commands will be added once the ingestion and export scripts are created.

## Verified Snapshot Profile (2026-12-18)
- **Features:** 3,280 `Point` features (`FeatureCollection`), 0 invalid geometries, 0 coordinate mismatches
- **IDs:** 3,280 distinct `CONTAINERNUMBER` values (0 missing, 0 duplicates; safe primary key for `containers_latest`)
- **Date range:** `20190723` to `20261218`
- **Top fractions:** Restavfall (934), Papir (797), Bio (695), Glass/metall (278), Rest-næring (277), Papir-næring (199), Bio-næring (56), Rest-vask (23), Plast (18), Plast-næring (2)
- **TEMPERATURE:** 0 to 78 across 469 records (~86% missing/non-numeric; verify scale and outliers)
- **FILLHEIGHT:** 0 to 2,431 across 3,280 records — 2,972 zeros (90.6%), `p50=0.0`, `p90=0.0`, `p99=2,304.2` (not confirmed as %; verify units and whether `0` means empty vs. offline)
- **Date freshness:** (vs. 2026-12-22): 2,982 in 2-7d (newest 2026-12-18), 23 in 8-30d, 139 in 31-365d, 136 in >365d (0 invalid).