# REN Nedgravde Containere — Data Pipeline

End-to-end pipeline and read API for Stavanger’s underground waste containers (`REN_Nedgravde containere`), supporting a resident status map and municipal triage.

## Architecture

- **Ingestion & Rules (Python):** Loads GeoJSON into SQLite (`data/containers.db`) and runs the `v1-initial` rules engine via `scripts/apply_rules.py`.
- **Storage (SQLite, gitignored):**
  - `containers_latest` — current status, fill categories, and maintenance flags
  - `container_snapshots` — historical readings
- **Serving API (.NET 10 + EF Core):** Minimal API in `src/StavangerContainers.Api` using `Microsoft.EntityFrameworkCore.Sqlite` (`10.0.x`).

## Project Structure

- `data/raw/` — Immutable source GeoJSON snapshots (gitignored)
- `data/processed/` — Staging tables
- `data/exports/` — Task-specific exports (CSV, Parquet, GeoJSON)
- `scripts/` — Ingestion, validation, rules (`apply_rules.py`), and export scripts
- `src/StavangerContainers.Api/` — .NET 10 Web API

## Source & Verified Snapshot Profile (2026-12-18)

- **Source:** REN (`REN_Nedgravde containere`), GeoJSON `FeatureCollection` (`Point`, `CRS84` / WGS84 `[lon, lat]`), read-only raw drops in `data/raw/`.
- **Geometry & IDs:** 3,280 features, 0 invalid geometries, 0 coordinate mismatches, 3,280 unique `CONTAINERNUMBER` values.
- **Date range:** `20190723` to `20261218` (freshness vs. `2026-12-22`: 2,982 in 2–7d, 23 in 8–30d, 139 in 31–365d, 136 in >365d).
- **Top fractions:** Restavfall (934), Papir (797), Bio (695), Glass/metall (278), Rest-næring (277), Papir-næring (199), Bio-næring (56), Rest-vask (23), Plast (18), Plast-næring (2).
- **Sensors:** `TEMPERATURE` 0–78 across 469 records (~86% missing/non-numeric; verify scale and outliers); `FILLHEIGHT` 0–2,431 across 3,280 records (2,972 zeros / 90.6%, `p50=0.0`, `p90=0.0`, `p99=2,304.2`; units/zero-meaning still unconfirmed).

## Rules Summary (`v1-initial`) & Known Outliers

- **Fill statuses:** `zero_unverified`, `stale_offline`, `overflow_risk`, `high`, `medium`, `low`.
- **Alerts:** 326 flagged containers (`lid_alert_flag` / `lid_alert_reason`).
- **Known checks:** Container `4077` (78.0°C, fresh) and `2909` (48.0°C, stale).

## Prerequisites

- Python 3.x
- [.NET 10 SDK](https://dotnet.microsoft.com/) (`10.0.x` LTS)

## Running the Pipeline & API

From the repository root (`containers-pipeline`):

```powershell
python .\scripts\ingest_geojson.py
python .\scripts\apply_rules.py