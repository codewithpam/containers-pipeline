import os
import sqlite3
from datetime import datetime
from pathlib import Path

DB_PATH = Path(os.environ.get("SQLITE_DB_PATH", "data/containers.db"))

RULE_VERSION = "v1-initial"
MAX_FILLHEIGHT_MM = 2400.0
STALE_DAYS_THRESHOLD = 30
HIGH_TEMP_THRESHOLD = 45.0


def evaluate_container(
    fillheight: float | None,
    temperature: float | None,
    reading_date_str: str | None,
    snapshot_max_date: datetime,
) -> tuple[float | None, str, int, str | None]:
    reasons: list[str] = []
    age_days: int | None = None

    if reading_date_str:
        rd = datetime.strptime(reading_date_str, "%Y-%m-%d")
        age_days = (snapshot_max_date - rd).days

    if age_days is None or age_days > STALE_DAYS_THRESHOLD:
        reasons.append(f"stale_telemetry_{age_days}d" if age_days is not None else "missing_date")

    if temperature is not None and temperature > HIGH_TEMP_THRESHOLD:
        reasons.append(f"high_temp_{temperature:.1f}")

    # Compute fill_percent and fill_status
    fill_percent: float | None = None
    if age_days is None or age_days > STALE_DAYS_THRESHOLD:
        fill_status = "stale_offline"
    elif fillheight is None:
        fill_status = "unknown"
    elif fillheight == 0:
        fill_status = "zero_unverified"
    else:
        fill_percent = round(min((fillheight / MAX_FILLHEIGHT_MM) * 100.0, 100.0), 1)
        if fill_percent >= 90.0:
            fill_status = "overflow_risk"
            reasons.append(f"high_fill_{fill_percent}%")
        elif fill_percent >= 70.0:
            fill_status = "high"
        elif fill_percent >= 35.0:
            fill_status = "medium"
        else:
            fill_status = "low"

    lid_alert_flag = 1 if reasons else 0
    lid_alert_reason = ";".join(reasons) if reasons else None
    return fill_percent, fill_status, lid_alert_flag, lid_alert_reason


def main() -> None:
    if not DB_PATH.exists():
        raise FileNotFoundError(f"Database not found: {DB_PATH}")

    with sqlite3.connect(DB_PATH) as conn:
        max_date_row = conn.execute(
            "SELECT MAX(reading_date) FROM containers_latest"
        ).fetchone()
        if not max_date_row or not max_date_row[0]:
            raise ValueError("No valid reading_date found in containers_latest")

        snapshot_max_date = datetime.strptime(max_date_row[0], "%Y-%m-%d")

        rows = conn.execute(
            """
            SELECT container_number, fillheight_raw, temperature_raw, reading_date
            FROM containers_latest
            """
        ).fetchall()

        updates: list[tuple] = []
        for cid, fh, temp, rdate in rows:
            fp, status, flag, reason = evaluate_container(
                fh, temp, rdate, snapshot_max_date
            )
            updates.append((fp, status, flag, reason, RULE_VERSION, cid))

        conn.executemany(
            """
            UPDATE containers_latest
            SET fill_percent     = ?,
                fill_status      = ?,
                lid_alert_flag   = ?,
                lid_alert_reason = ?,
                rule_version     = ?
            WHERE container_number = ?
            """,
            updates,
        )

        status_counts = conn.execute(
            """
            SELECT fill_status, COUNT(*)
            FROM containers_latest
            GROUP BY fill_status
            ORDER BY COUNT(*) DESC
            """
        ).fetchall()

        alert_count = conn.execute(
            "SELECT COUNT(*) FROM containers_latest WHERE lid_alert_flag = 1"
        ).fetchone()[0]

    print(f"Applied {RULE_VERSION} (reference date: {max_date_row[0]})")
    print("fill_status breakdown:")
    for status, cnt in status_counts:
        print(f"  {status}: {cnt}")
    print(f"Total municipal alerts (lid_alert_flag = 1): {alert_count}")


if __name__ == "__main__":
    main()