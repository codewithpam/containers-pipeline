# REN Nedgravde Containere — Data Pipeline

An end-to-end data pipeline and interactive geospatial dashboard for monitoring underground waste containers (`REN_Nedgravde containere`) in Stavanger, Norway. Built with **Python**, **.NET 10**, **SQLite**, **React**, **TypeScript**, and **Leaflet**, featuring a zero-backend static demo deployed on **GitHub Pages**.

🔗 **Live Interactive Demo:** [codewithpam.github.io/containers-pipeline](https://codewithpam.github.io/containers-pipeline/)

## Architecture

- **Ingestion & Rules (Python):** Loads GeoJSON into SQLite (`data/containers.db`) and runs the `v1-initial` rules engine via `scripts/apply_rules.py`.
- **Storage (SQLite, gitignored):**
  - `containers_latest` — current status, fill categories, and maintenance flags
  - `container_snapshots` — historical readings
- **Serving API (.NET 10 + EF Core):** Minimal API in `src/StavangerContainers.Api` using `Microsoft.EntityFrameworkCore.Sqlite` (`10.0.x`).
- **Frontend UI (React + Leaflet):** Interactive map with Kartverket address search, alert filters, and automatic fallback to static JSON snapshots (`public/demo-data/`).

## Key Features

- **Interactive Geospatial Map (Leaflet):** Visualizes Stavanger's underground waste containers color-coded by fill status and waste fraction.
- **Address Search (Kartverket API):** Real-time Norwegian address lookup powered by Kartverket's open geocoding API to quickly locate nearby containers.
- **Operational Alerts & Filtering:** Filter containers by waste fraction or fill status, and surface high-fill, temperature/lid anomaly, and offline/stale sensor alerts.
- **Container Inspection & History:** Inspect individual container telemetry snapshots (fill height, temperature, counter readings, and timestamps).
- **Dual-Mode Architecture (Live API + Static Snapshot):** Automatically switches between the local .NET 10 REST API during development and static JSON snapshots (`public/demo-data/`) for uninterrupted serverless hosting on GitHub Pages.

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React, TypeScript, Vite, Leaflet, Kartverket Address API |
| **Backend & Ingestion** | Python, .NET 10 (ASP.NET Core Minimal API), EF Core, C# |
| **Storage** | SQLite (`containers.db`) |
| **CI/CD & Hosting** | GitHub Actions (`deploy-pages.yml`), GitHub Pages |

## Project Structure

```text
containers-pipeline/
├── .github/workflows/
│   └── deploy-pages.yml          # Automated GitHub Pages build & deployment
├── scripts/
│   ├── ingest_geojson.py         # GeoJSON ingestion into SQLite
│   └── apply_rules.py            # v1-initial status & alert rules engine
├── src/
│   ├── StavangerContainers.Api/  # .NET 10 REST API & EF Core SQLite access
│   └── StavangerContainers.Ui/   # React + TypeScript + Leaflet dashboard
│       ├── public/demo-data/     # Static JSON snapshots for serverless demo mode
│       └── src/api.ts            # API client with automatic demo-mode fallback
└── README.md