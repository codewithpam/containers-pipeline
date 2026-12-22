import hashlib
import json
import os
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

RAW_PATH = Path(
    os.environ.get(
        "RAW_GEOJSON_PATH",
        "data/raw/Nedgravde_containere.geojson",
    )
)
DB_PATH = Path(os.environ.get("SQLITE_DB_PATH", "data/containers.db"))

SCHEMA_SQL = """
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS ingestion_batches (
    snapshot_batch_id  TEXT PRIMARY KEY,
    source_file        TEXT NOT NULL,
    file_sha256        TEXT NOT NULL,
    feature_count      INTEGER NOT NULL,
    ingested_at_utc    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS containers_latest (
    container_number   TEXT PRIMARY KEY,
    fraction           TEXT,
    address            TEXT,
    latitude           REAL NOT NULL,
    longitude          REAL NOT NULL,
    counter_raw        INTEGER,
    fillheight_raw     REAL,
    temperature_raw    REAL,
    source_date_raw    TEXT,
    reading_date       TEXT,
    snapshot_batch_id  TEXT NOT NULL,
    ingested_at_utc    TEXT NOT NULL,
    fill_percent       REAL,
    fill_status        TEXT NOT NULL DEFAULT 'unknown',
    lid_alert_flag     INTEGER NOT NULL DEFAULT 0,
    lid_alert_reason   TEXT,
    rule_version       TEXT NOT NULL DEFAULT 'v0-uncalibrated'
);

CREATE TABLE IF NOT EXISTS container_snapshots (
    snapshot_batch_id  TEXT NOT NULL,
    container_number   TEXT NOT NULL,
    fraction           TEXT,
    address            TEXT,
    latitude           REAL NOT NULL,
    longitude          REAL NOT NULL,
    counter_raw        INTEGER,
    fillheight_raw     REAL,
    temperature_raw    REAL,
    source_date_raw    TEXT,
    reading_date       TEXT,
    ingested_at_utc    TEXT NOT NULL,
    PRIMARY KEY (snapshot_batch_id, container_number)
);

CREATE INDEX IF NOT EXISTS idx_containers_latest_fraction
    ON containers_latest (fraction);

CREATE INDEX IF NOT EXISTS idx_containers_latest_reading_date
    ON containers_latest (reading_date);

CREATE INDEX IF NOT EXISTS idx_snapshots_container_date
    ON container_snapshots (container_number, reading_date);
"""


def parse_iso_date(raw_date: object) -> str | None:
    if raw_date is None:
        return None
    s = str(raw_date).strip()
    if len(s) != 8 or not s.isdigit():
        return None
    try:
        return datetime.strptime(s, "%Y%m%d").strftime("%Y-%m-%d")
    except ValueError:
        return None


def to_float_or_none(val: object) -> float | None:
    if isinstance(val, (int, float)) and not isinstance(val, bool):
        return float(val)
    return None


def to_int_or_none(val: object) -> int | None:
    if isinstance(val, int) and not isinstance(val, bool):
        return val
    if isinstance(val, float) and val.is_integer():
        return int(val)
    return None


def compute_sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def extract_coords(feat: dict, props: dict) -> tuple[float, float]:
    geom = feat.get("geometry") or {}
    coords = geom.get("coordinates")
    if isinstance(coords, list) and len(coords) >= 2:
        lon, lat = float(coords[0]), float(coords[1])
        return lat, lon
    lat = to_float_or_none(props.get("LATITUDE"))
    lon = to_float_or_none(props.get("LONGITUDE"))
    if lat is None or lon is None:
        raise ValueError(f"Missing coordinates for container {props.get('CONTAINERNUMBER')}")
    return lat, lon


def main() -> None:
    if not RAW_PATH.exists():
        raise FileNotFoundError(f"Missing raw file: {RAW_PATH}")

    file_hash = compute_sha256(RAW_PATH)
    ingested_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    batch_id = f"{datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')}_{file_hash[:8]}"

    with RAW_PATH.open("r", encoding="utf-8") as f:
        payload = json.load(f)

    if payload.get("type") != "FeatureCollection":
        raise ValueError(f"Expected FeatureCollection, got {payload.get('type')}")

    features = payload.get("features")
    if not isinstance(features, list) or not features:
        raise ValueError("GeoJSON features array is empty or invalid")

    rows: list[tuple] = []
    seen_ids: set[str] = set()

    for feat in features:
        props = feat.get("properties") or {}
        cid = str(props.get("CONTAINERNUMBER") or "").strip()
        if not cid:
            raise ValueError("Encountered feature with missing CONTAINERNUMBER")
        if cid in seen_ids:
            raise ValueError(f"Duplicate CONTAINERNUMBER in single snapshot: {cid}")
        seen_ids.add(cid)

        lat, lon = extract_coords(feat, props)
        fraction = str(props.get("FRACTION") or "").strip() or None
        address = str(props.get("ADDRESS") or "").strip() or None
        counter_raw = to_int_or_none(props.get("COUNTER"))
        fillheight_raw = to_float_or_none(props.get("FILLHEIGHT"))
        temperature_raw = to_float_or_none(props.get("TEMPERATURE"))
        source_date_raw = str(props.get("DATE") or "").strip() or None
        reading_date = parse_iso_date(source_date_raw)

        rows.append(
            (
                batch_id,
                cid,
                fraction,
                address,
                lat,
                lon,
                counter_raw,
                fillheight_raw,
                temperature_raw,
                source_date_raw,
                reading_date,
                ingested_at,
            )
        )

    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(DB_PATH) as conn:
        conn.executescript(SCHEMA_SQL)

        existing = conn.execute(
            "SELECT snapshot_batch_id FROM ingestion_batches WHERE file_sha256 = ?",
            (file_hash,),
        ).fetchone()
        if existing:
            print(
                f"Skipped: identical file already ingested under batch '{existing[0]}'."
            )
            return

        conn.execute(
            """
            INSERT INTO ingestion_batches (
                snapshot_batch_id, source_file, file_sha256, feature_count, ingested_at_utc
            ) VALUES (?, ?, ?, ?, ?)
            """,
            (batch_id, str(RAW_PATH), file_hash, len(rows), ingested_at),
        )

        conn.executemany(
            """
            INSERT INTO container_snapshots (
                snapshot_batch_id, container_number, fraction, address,
                latitude, longitude, counter_raw, fillheight_raw,
                temperature_raw, source_date_raw, reading_date, ingested_at_utc
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            rows,
        )

        conn.executemany(
            """
            INSERT INTO containers_latest (
                snapshot_batch_id, container_number, fraction, address,
                latitude, longitude, counter_raw, fillheight_raw,
                temperature_raw, source_date_raw, reading_date, ingested_at_utc
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(container_number) DO UPDATE SET
                fraction          = excluded.fraction,
                address           = excluded.address,
                latitude          = excluded.latitude,
                longitude         = excluded.longitude,
                counter_raw       = excluded.counter_raw,
                fillheight_raw    = excluded.fillheight_raw,
                temperature_raw   = excluded.temperature_raw,
                source_date_raw   = excluded.source_date_raw,
                reading_date      = excluded.reading_date,
                snapshot_batch_id = excluded.snapshot_batch_id,
                ingested_at_utc   = excluded.ingested_at_utc
            """,
            rows,
        )

        latest_count = conn.execute("SELECT COUNT(*) FROM containers_latest").fetchone()[0]
        snap_count = conn.execute("SELECT COUNT(*) FROM container_snapshots").fetchone()[0]

    print(f"Batch ID: {batch_id}")
    print(f"Ingested {len(rows)} features into {DB_PATH}")
    print(f"containers_latest rows: {latest_count} | container_snapshots rows: {snap_count}")


if __name__ == "__main__":
    main()