import json
import math
import os
from collections import Counter
from datetime import date, datetime, timezone
from pathlib import Path

RAW_PATH = Path(
    os.environ.get(
        "RAW_GEOJSON_PATH",
        "data/raw/Nedgravde_containere.geojson",
    )
)


def percentile(values: list[float], p: float) -> float:
    if not values:
        return float("nan")
    s = sorted(values)
    k = (len(s) - 1) * (p / 100.0)
    f = math.floor(k)
    c = math.ceil(k)
    if f == c:
        return float(s[int(k)])
    return float(s[f] + (k - f) * (s[c] - s[f]))


def parse_yyyymmdd(val: object) -> date | None:
    if val is None:
        return None
    s = str(val).strip()
    if len(s) != 8 or not s.isdigit():
        return None
    try:
        return datetime.strptime(s, "%Y%m%d").date()
    except ValueError:
        return None


def main() -> None:
    if not RAW_PATH.exists():
        raise FileNotFoundError(f"Missing raw file: {RAW_PATH}")

    with RAW_PATH.open("r", encoding="utf-8") as f:
        data = json.load(f)

    features = data.get("features", [])
    today_utc = datetime.now(timezone.utc).date()

    non_zero_fills: list[float] = []
    fills_by_fraction: dict[str, list[float]] = {}
    counters: list[float] = []
    counter_zeros = 0
    high_temps: list[tuple[float, str, str, str, float | None]] = []
    dates_parsed: list[date] = []
    invalid_dates = 0

    for feat in features:
        props = feat.get("properties", {}) or {}
        cid = str(props.get("CONTAINERNUMBER", "")).strip()
        frac = str(props.get("FRACTION", "unknown")).strip() or "unknown"
        addr = str(props.get("ADDRESS", "")).strip()

        fh = props.get("FILLHEIGHT")
        fh_val: float | None = None
        if isinstance(fh, (int, float)) and not isinstance(fh, bool):
            fh_val = float(fh)
            if fh_val > 0:
                non_zero_fills.append(fh_val)
                fills_by_fraction.setdefault(frac, []).append(fh_val)

        cnt = props.get("COUNTER")
        if isinstance(cnt, (int, float)) and not isinstance(cnt, bool):
            cval = float(cnt)
            counters.append(cval)
            if cval == 0:
                counter_zeros += 1

        temp = props.get("TEMPERATURE")
        if isinstance(temp, (int, float)) and not isinstance(temp, bool):
            tval = float(temp)
            if tval > 40:
                high_temps.append((tval, cid, frac, addr, fh_val))

        d = parse_yyyymmdd(props.get("DATE"))
        if d is None:
            invalid_dates += 1
        else:
            dates_parsed.append(d)

    print(f"File: {RAW_PATH} | Features: {len(features)}")

    print("\n--- Non-zero FILLHEIGHT ---")
    print(f"Count: {len(non_zero_fills)}")
    if non_zero_fills:
        print(
            f"min={min(non_zero_fills):.1f}, p10={percentile(non_zero_fills, 10):.1f}, "
            f"p50={percentile(non_zero_fills, 50):.1f}, p90={percentile(non_zero_fills, 90):.1f}, "
            f"max={max(non_zero_fills):.1f}"
        )
        print("By FRACTION (count / min / p50 / max):")
        for frac, vals in sorted(
            fills_by_fraction.items(), key=lambda kv: len(kv[1]), reverse=True
        ):
            print(
                f"  {frac}: n={len(vals)}, min={min(vals):.1f}, "
                f"p50={percentile(vals, 50):.1f}, max={max(vals):.1f}"
            )

    print("\n--- COUNTER ---")
    print(f"Numeric count: {len(counters)} | zeros: {counter_zeros}")
    if counters:
        print(
            f"min={min(counters):.1f}, p50={percentile(counters, 50):.1f}, "
            f"p90={percentile(counters, 90):.1f}, max={max(counters):.1f}"
        )

    print("\n--- TEMPERATURE > 40 ---")
    high_temps.sort(key=lambda x: x[0], reverse=True)
    print(f"Count: {len(high_temps)}")
    for tval, cid, frac, addr, fh_val in high_temps[:15]:
        print(f"  temp={tval} | id={cid} | fraction={frac} | fill={fh_val} | addr={addr}")

    print("\n--- DATE Freshness (vs UTC today) ---")
    print(f"Valid dates: {len(dates_parsed)} | invalid/missing: {invalid_dates}")
    if dates_parsed:
        buckets = Counter()
        for d in dates_parsed:
            age_days = (today_utc - d).days
            if age_days <= 1:
                buckets["<=1d"] += 1
            elif age_days <= 7:
                buckets["2-7d"] += 1
            elif age_days <= 30:
                buckets["8-30d"] += 1
            elif age_days <= 365:
                buckets["31-365d"] += 1
            else:
                buckets[">365d"] += 1
        print(f"Newest: {max(dates_parsed)} | Oldest: {min(dates_parsed)}")
        for k in ["<=1d", "2-7d", "8-30d", "31-365d", ">365d"]:
            print(f"  {k}: {buckets[k]}")


if __name__ == "__main__":
    main()