"""Build the JSON behind public/data-apps/measles-came-back/ from the "Measles came back" CSV
(Our World in Data's reported measles cases by US state and year, CC BY 4.0).

Usage: python3 scripts/data-apps/measles-came-back.py path/to/measles-came-back.csv

Writes nothing, and exits non-zero, unless the figures match the ones the app was built on, because
many of them are also written into the page's text.
"""
import csv
import json
import math
import sys
from collections import defaultdict
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / "public/data-apps/measles-came-back/data/cells.json"
PLACE, YEAR, CASES, RATE = "country", "year", "case_count", "case_rate"
TERRITORIES = {"American Samoa", "Guam", "Northern Mariana Islands", "Puerto Rico", "Virgin Islands, U.S."}
DC = "District of Columbia"
FIRST = 1928  # the page starts here


def read(path):
    with open(path, encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        missing = [name for name in (PLACE, YEAR, CASES, RATE) if name not in (reader.fieldnames or [])]
        if missing:
            sys.exit(f"Nothing written. The CSV has no column {missing}; it has {reader.fieldnames}")
        rows = []
        for raw in reader:
            try:
                rate = float(raw[RATE]) if raw[RATE].strip() else None
                if rate is not None and not math.isfinite(rate):
                    raise ValueError
                rows.append((raw[PLACE].strip(), int(raw[YEAR]), int(raw[CASES]), rate))
            except (ValueError, TypeError, AttributeError):
                sys.exit(f"Nothing written. Line {reader.line_num} can't be read: {raw}")
    return sorted(rows, key=lambda row: row[:2])


def populations(rows):
    """One state's people each year, worked back from cases and rate. A year with no cases has a rate of 0,
    so it takes its figure from the known years either side, evenly spaced by row (as the page does)."""
    known = [(i, cases / rate * 1e5) for i, (_, cases, rate) in enumerate(rows) if rate > 0]
    out = []
    for i in range(len(rows)):
        before = [k for k in known if k[0] <= i][-1:]
        after = [k for k in known if k[0] >= i][:1]
        (a, low), (b, high) = (before or after)[0], (after or before)[0]
        out.append(low if a == b else low + (high - low) * (i - a) / (b - a))
    return out


def fell_below_a_fifth(rows):
    """The states whose 1968-77 rate was under a fifth of their 1953-62 rate."""
    by_state = defaultdict(list)
    for place, year, cases, rate in rows:
        if place not in TERRITORIES and rate is not None:
            by_state[place].append((year, cases, rate))
    fell = set()
    for state, mine in by_state.items():
        if not any(rate > 0 for _, _, rate in mine):
            continue
        people = populations(mine)

        def mean(start, end):
            chosen = [(cases, p) for (year, cases, _), p in zip(mine, people) if start <= year <= end]
            return sum(c for c, _ in chosen) / sum(p for _, p in chosen) if chosen else None

        before, after = mean(1953, 1962), mean(1968, 1977)
        if before is not None and after is not None and after < before / 5:
            fell.add(state)
    return fell


def problems(rows):
    """Every way the data differs from the run's facts.json."""
    places = {row[0] for row in rows}
    states = places - TERRITORIES - {DC}
    total = defaultdict(int)  # the 50 states and DC, by year
    for place, year, cases, _ in rows:
        if place not in TERRITORIES:
            total[year] += cases
    new_york = sum(cases for place, year, cases, _ in rows if (place, year) == ("New York", 2019))
    years = [row[1] for row in rows]
    checks = [
        ("rows", len(rows), 6103),
        ("place-years on more than one row", len(rows) - len({row[:2] for row in rows}), 0),
        ("places", len(places), 56),
        ("territories left out", len(places & TERRITORIES), 5),
        ("states", len(states), 50),
        ("DC present", DC in places, True),
        ("first and last year", (min(years, default=None), max(years, default=None)), (1888, 2022)),
        ("total cases", sum(row[2] for row in rows), 23842411),
        ("rows with no rate", sum(row[3] is None for row in rows), 425),
        ("average a year, 1953 to 1962", round(sum(total[y] for y in range(1953, 1963)) / 10), 520154),
        ("average a year, 2013 to 2022", round(sum(total[y] for y in range(2013, 2023)) / 10), 308),
        ("cases in 1983", total[1983], 1013),
        ("cases in 1990", total[1990], 17619),
        ("cases in 2000", total[2000], 65),
        ("cases in 2019", total[2019], 1275),
        ("New York's % of 2019", round(100 * new_york / total[2019]) if total[2019] else None, 71),
        ("states whose rate didn't fall under a fifth", sorted(states - fell_below_a_fifth(rows)), []),
    ]
    return [f"{what}: got {got}, expected {want}" for what, got, want in checks if got != want]


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    rows = read(sys.argv[1])
    wrong = problems(rows)
    if wrong:
        sys.exit("Nothing written. The CSV does not match the figures the app was built on:\n- " + "\n- ".join(wrong))
    # The rows and column names the app's Tableau query returned. No rate stays null, which is not a rate of 0.
    kept = [row for row in rows if row[1] >= FIRST and row[0] not in TERRITORIES]
    table = {"columns": [PLACE, YEAR, f"SUM({CASES})", f"MIN({RATE})"], "rows": kept}
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(table, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{OUT}: {len(kept)} rows, {OUT.stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
