import json
from collections import Counter
from pathlib import Path

RAW_PATH = Path("data/raw/Nedgravde_containere.geojson")

def main() -> None:
    if not RAW_PATH.exists():
        raise FileNotFoundError(f"Missing raw file: {RAW_PATH}")

    with RAW_PATH.open("r", encoding="utf-8") as f:
        data = json.load(f)

    features = data.get("features", [])
    print(f"Type: {data.get('type')}")
    print(f"Feature count: {len(features)}")

    fractions = Counter()
    dates = []
    temps = []
    fillheights = []
    missing_geom = 0
    coord_mismatches = 0

    for feat in features:
        props = feat.get("properties", {}) or {}
        geom = feat.get("geometry") or {}
        coords = geom.get("coordinates")

        if not isinstance(coords, list) or len(coords) < 2:
            missing_geom += 1
        else:
            lon, lat = coords[0], coords[1]
            p_lon = props.get("LONGITUDE")
            p_lat = props.get("LATITUDE")
            if p_lon is not None and p_lat is not None:
                if abs(lon - p_lon) > 1e-5 or abs(lat - p_lat) > 1e-5:
                    coord_mismatches += 1

        fractions[props.get("FRACTION")] += 1
        if props.get("DATE") is not None:
            dates.append(str(props.get("DATE")))
        if isinstance(props.get("TEMPERATURE"), (int, float)):
            temps.append(props.get("TEMPERATURE"))
        if isinstance(props.get("FILLHEIGHT"), (int, float)):
            fillheights.append(props.get("FILLHEIGHT"))

    print(f"Missing/invalid geometry: {missing_geom}")
    print(f"Coordinate mismatches vs properties: {coord_mismatches}")
    print("Top fractions:", fractions.most_common(10))

    if dates:
        print(f"DATE range: {min(dates)} -> {max(dates)}")
    if temps:
        print(f"TEMPERATURE min/max: {min(temps)} -> {max(temps)} (n={len(temps)})")
    if fillheights:
        print(f"FILLHEIGHT min/max: {min(fillheights)} -> {max(fillheights)} (n={len(fillheights)})")

if __name__ == "__main__":
    main()