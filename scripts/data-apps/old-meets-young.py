"""Build the JSON behind public/data-apps/old-meets-young/ from Our World in Data's "Population by age group" CSV.

Usage: python3 scripts/data-apps/old-meets-young.py path/to/population-by-age-group.csv

Writes one file per query the app makes. Writes nothing, and exits non-zero, unless the figures match
the ones the app was built on, because many of them are also written into the page's text.
"""
import csv
import json
import re
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / "public/data-apps/old-meets-young/data"
FIRST, LAST = 1950, 2023
QUICK = ("Japan", "Central African Republic", "United Kingdom", "United States")
REGIONS = ("Africa (UN)", "Asia (UN)", "Europe (UN)", "Latin America and the Caribbean (UN)", "Northern America (UN)", "Oceania (UN)")

# App column name -> what its CSV header must contain, after normalise(). In the order the app's query lists them.
BANDS = {
    "Over65": r"(?<!\d)65 ?(\+|plus|(years )?(and|or) (over|older|above))",
    "Age25to64": r"(?<!\d)25-64(?!\d)",
    "Age15to24": r"(?<!\d)15-24(?!\d)",
    "Age5to14": r"(?<!\d)5-14(?!\d)",
    "Under5": r"(?<!\d)0-4(?!\d)|(under|below|younger than)[ -](the age of )?(5|five)(?!\d)",
}
# OWID puts UN projections in columns of their own, blank up to 2023.
PROJECTION = r"variant:? (low|medium|high)|projection"


def normalise(header):
    text = re.sub(r"[_\s]+", " ", header.lower()).strip()
    return re.sub(r"(\d) ?(?:-|\u2013|to| ) ?(?=\d)", r"\1-", text)


def find_columns(headers):
    """Map each field to exactly one CSV header, or stop."""
    names = {h: normalise(h) for h in headers}
    found = {
        "Entity": [h for h, n in names.items() if n in ("entity", "country")],
        "Code": [h for h, n in names.items() if n in ("code", "entity code")],
        "Year": [h for h, n in names.items() if n == "year"],
    }
    for band, pattern in BANDS.items():
        found[band] = [h for h, n in names.items() if re.search(pattern, n) and not re.search(PROJECTION, n)]
    wrong = {field: hits for field, hits in found.items() if len(hits) != 1}
    columns = {field: hits[0] for field, hits in found.items() if len(hits) == 1}
    if wrong or len(set(columns.values())) != len(found) or len(names) != len(headers):
        sys.exit(f"Need exactly one CSV column for each field.\nUnclear: {wrong}\nMatched: {columns}\nHeaders: {headers}")
    return columns


def whole(text, where):
    try:
        value = float(text)
        if value == int(value) and value >= 0:
            return int(value)
    except (ValueError, OverflowError):
        pass
    sys.exit(f"{where}: {text!r} is not a whole number")


def read(path):
    with open(path, encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        columns = find_columns(list(reader.fieldnames or []))
        rows = []
        for raw in reader:
            row = {field: (raw[header] or "").strip() for field, header in columns.items()}
            row["Year"] = whole(row["Year"], f"line {reader.line_num}, Year")
            if not FIRST <= row["Year"] <= LAST:
                continue
            for band in BANDS:
                row[band] = whole(row[band], f"line {reader.line_num}, {band}")
            row["Code"] = row["Code"] or None
            row["Total"] = sum(row[band] for band in BANDS)
            rows.append(row)
    print("Columns:", json.dumps(columns, ensure_ascii=False))
    return sorted(rows, key=lambda r: (r["Entity"], r["Year"]))


def is_country(row):
    code = row["Code"] or ""
    return bool(code) and (code == "OWID_KOS" or not code.startswith(("OWID_", "UN_")))


def build(rows):
    """The app's four queries, as {name: list of row dicts}."""
    countries = [r for r in rows if is_country(r)]
    crossed = []
    for year in range(FIRST, LAST + 1):
        places = [r for r in countries if r["Year"] == year]
        crossed.append({"Year": year, "Crossed": sum(r["Over65"] > r["Under5"] for r in places), "Places": len(places)})

    def pick(row, *fields):
        return {field: row[field] for field in fields}

    return {
        "first": [pick(r, "Entity", "Code", "Year", *BANDS) for r in rows if r["Year"] in (FIRST, LAST) or r["Entity"] in ("World", "Ecuador")],
        "quick": [pick(r, "Entity", "Year", "Over65", "Under5", "Total") for r in sorted(rows, key=lambda r: r["Year"]) if r["Entity"] in QUICK],
        "crossed": crossed,
        "allyears": [pick(r, "Entity", "Year", "Over65", "Under5", "Total") for r in countries],
    }


def problems(rows, queries):
    """Every way the data differs from the run's data-profile.md and facts.json."""
    at = {(r["Entity"], r["Year"]): r for r in rows}
    if len(at) != len(rows):
        return [f"{len(rows) - len(at)} rows repeat an Entity and Year"]
    missing = [(e, y) for e in ("World", "Ecuador", *QUICK, *REGIONS) for y in range(FIRST, LAST + 1) if (e, y) not in at]
    if missing:
        return [f"no row for {missing[:5]} ({len(missing)} missing)"]

    def under15(entity, year):
        return at[entity, year]["Under5"] + at[entity, year]["Age5to14"]

    def region_share(entity, year):
        return round(100 * under15(entity, year) / sum(under15(r, year) for r in REGIONS), 1)

    def first_cross(entity):
        return next((y for y in range(FIRST, LAST + 1) if at[entity, y]["Over65"] > at[entity, y]["Under5"]), None)

    old, new = at["World", FIRST], at["World", LAST]
    peak = max((at["World", y] for y in range(FIRST, LAST + 1)), key=lambda r: r["Under5"])
    crossed = {r["Year"]: (r["Crossed"], r["Places"]) for r in queries["crossed"]}
    checks = [
        ("rows", len(rows), 19388),
        ("entities", len({r["Entity"] for r in rows}), 262),
        ("rows in each query", {name: len(q) for name, q in queries.items()}, {"first": 668, "quick": 296, "crossed": 74, "allyears": 17538}),
        ("World 2023, 65+", new["Over65"], 808366312),
        ("World 2023, under 5", new["Under5"], 654028322),
        ("World 2023, all ages", new["Total"], 8091185162),
        ("World 1950, 65+", old["Over65"], 126304100),
        ("World 1950, all ages", old["Total"], 2493078259),
        ("World peak of under-5s", (peak["Year"], peak["Under5"]), (2017, 697928078)),
        ("World first crossover", first_cross("World"), 2019),
        ("Ecuador first crossover", first_cross("Ecuador"), 2023),
        ("countries crossed in 2023", crossed[LAST], (130, 237)),
        ("countries crossed in 1950", crossed[FIRST], (18, 237)),
        ("countries of 1 million or more", sum(is_country(r) and r["Year"] == LAST and r["Total"] >= 1e6 for r in rows), 161),
        ("Africa's people under 15, 2023", under15("Africa (UN)", LAST), 583925019),
        ("Africa's share of under-15s, 1950 and 2023", (region_share("Africa (UN)", FIRST), region_share("Africa (UN)", LAST)), (10.9, 28.8)),
        ("Europe's share of under-15s, 1950 and 2023", (region_share("Europe (UN)", FIRST), region_share("Europe (UN)", LAST)), (16.8, 5.7)),
    ]
    return [f"{what}: got {got}, expected {want}" for what, got, want in checks if got != want]


def write(queries, out):
    out.mkdir(parents=True, exist_ok=True)
    for name, rows in queries.items():
        table = {"columns": list(rows[0]), "rows": [list(r.values()) for r in rows]}
        path = out / f"{name}.json"
        path.write_text(json.dumps(table, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        print(f"{path}: {len(rows)} rows, {path.stat().st_size:,} bytes")


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    rows = read(sys.argv[1])
    queries = build(rows)
    wrong = problems(rows, queries)
    if wrong:
        sys.exit("Nothing written. The CSV does not match the figures the app was built on:\n- " + "\n- ".join(wrong))
    write(queries, OUT)


if __name__ == "__main__":
    main()
