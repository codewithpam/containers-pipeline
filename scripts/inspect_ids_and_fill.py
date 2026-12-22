import json
import math
from collections import Counter
from pathlib import Path

RAW_PATH = Path("data/raw/Nedgravde_containere.geojson")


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


def main() -> None:
    if not RAW_PATH.exists():
        raise FileNotFoundError(f"Missing raw file: {RAW_PATH}")

    with RAW_PATH.open("r", encoding="utf-8") as f:
        data = json.load(f)

    features = data.get("features", [])
    ids = []
    id_fraction_pairs = []
    fills = []
    zero_fills = 0
    null_or_missing_ids = 0

    for feat in features:
        props = feat.get("properties", {}) or {}
        cid = props.get("CONTAINERNUMBER")
        frac = props.get("FRACTION")

        if cid is None or str(cid).strip() == "":
            null_or_missing_ids += 1
        else:
            cid_str = str(cid).strip()
            ids.append(cid_str)
            id_fraction_pairs.append((cid_str, str(frac or "")))

        fh = props.get("FILLHEIGHT")
        if isinstance(fh, (int, float)) and not isinstance(fh, bool):
            val = float(fh)
            fills.append(val)
            if val == 0:
                zero_fills += 1

    id_counts = Counter(ids)
    pair_counts = Counter(id_fraction_pairs)

    dup_ids = {k: v for k, v in id_counts.items() if v > 1}
    dup_pairs = {k: v for k, v in pair_counts.items() if v > 1}

    print(f"Total features: {len(features)}")
    print(f"Missing/empty CONTAINERNUMBER: {null_or_missing_ids}")
    print(f"Distinct CONTAINERNUMBER: {len(id_counts)}")
    print(f"Duplicate CONTAINERNUMBER count: {len(dup_ids)}")
    print("Top duplicate CONTAINERNUMBERs:", Counter(dup_ids).most_common(10))
    print(f"Duplicate (CONTAINERNUMBER, FRACTION) pairs: {len(dup_pairs)}")
    print("Top duplicate pairs:", Counter(dup_pairs).most_common(10))

    print(f"FILLHEIGHT numeric count: {len(fills)}")
    print(f"FILLHEIGHT == 0 count: {zero_fills}")
    if fills:
        print(f"FILLHEIGHT min/max: {min(fills)} -> {max(fills)}")
        print(
            f"FILLHEIGHT p50={percentile(fills, 50):.1f}, "
            f"p90={percentile(fills, 90):.1f}, "
            f"p99={percentile(fills, 99):.1f}"
        )


if __name__ == "__main__":
    main()