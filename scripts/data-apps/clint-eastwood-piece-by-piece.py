"""Build the JSON behind public/data-apps/clint-eastwood-piece-by-piece/ from the harness's
clint-eastwood-career.csv (titles: Wikidata, CC0; Oscars: DLu/oscar_data, BSD-2-Clause).

Usage: python3 scripts/data-apps/clint-eastwood-piece-by-piece.py path/to/clint-eastwood-career.csv

Writes nothing, and exits non-zero, unless the figures match the ones the app was built on, because
many of them are also written into the page's text.
"""
import csv
import json
import sys
from pathlib import Path
from statistics import median

OUT = Path(__file__).resolve().parents[2] / "public/data-apps/clint-eastwood-piece-by-piece/data/titles.json"
TITLE, YEAR, AGE, ROLE = "title", "year", "age_turned_that_year", "eastwood_role"
WESTERN, HARRY = "is_western", "dirty_harry_series"
SCORE, NOMINATIONS, WINS = "critic_score_pct", "oscar_nominations", "oscar_wins"
TEXT, WHOLE = (TITLE, ROLE, WESTERN, HARRY), (YEAR, AGE, NOMINATIONS, WINS)
COLUMNS = [TITLE, YEAR, AGE, ROLE, WESTERN, HARRY, SCORE, NOMINATIONS, WINS]


def read(path):
    with open(path, encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        missing = [name for name in COLUMNS if name not in (reader.fieldnames or [])]
        if missing:
            sys.exit(f"Nothing written. The CSV has no column {missing}; it has {reader.fieldnames}")
        rows = []
        for raw in reader:
            try:
                row = {name: raw[name].strip() for name in TEXT} | {name: int(raw[name]) for name in WHOLE}
                row[SCORE] = int(raw[SCORE]) if raw[SCORE].strip() else None  # no score is not a score of 0
            except (ValueError, TypeError, AttributeError):
                sys.exit(f"Nothing written. Line {reader.line_num} can't be read: {raw}")
            rows.append(row)
    return sorted(rows, key=lambda row: (row[YEAR], row[TITLE]))


def problems(rows):
    """Every way the data differs from the run's facts.json and the figures in the page's text."""
    before = [r for r in rows if r[AGE] < 62]
    late = [r for r in rows if r[AGE] >= 62]

    def span(name):
        return min((r[name] for r in rows), default=None), max((r[name] for r in rows), default=None)

    def middle(some):
        return median([r[SCORE] for r in some if r[SCORE] is not None] or [None])

    def acted(some):
        return sum(r[ROLE] == "Acted only" for r in some)

    def westerns(some):
        return sum(r[WESTERN] == "Yes" for r in some), len(some)

    score = {r[TITLE]: r[SCORE] for r in rows}
    checks = [
        ("titles", len(rows), 77),
        ("different titles", len({r[TITLE] for r in rows}), 77),
        ("first and last year", span(YEAR), (1955, 2024)),
        ("youngest and oldest", span(AGE), (25, 94)),
        ("ages that aren't the year minus 1930", [r[TITLE] for r in rows if r[AGE] != r[YEAR] - 1930], []),
        ("roles", sorted({r[ROLE] for r in rows}), ["Acted and directed", "Acted only", "Directed only"]),
        ("Yes and No columns", sorted({r[c] for r in rows for c in (WESTERN, HARRY)}), ["No", "Yes"]),
        ("scores outside 0 to 100", [r[TITLE] for r in rows if r[SCORE] is not None and not 0 <= r[SCORE] <= 100], []),
        ("titles with no critic score", sum(r[SCORE] is None for r in rows), 11),
        ("titles scoring under 50", sum(r[SCORE] is not None and r[SCORE] < 50 for r in rows), 11),
        ("titles from 62", len(late), 27),
        ("titles after 60", sum(r[AGE] > 60 for r in rows), 27),
        ("nominations and wins before 62", (sum(r[NOMINATIONS] for r in before), sum(r[WINS] for r in before)), (0, 0)),
        ("nominations and wins from 62", {r[TITLE]: (r[NOMINATIONS], r[WINS]) for r in late if r[NOMINATIONS] or r[WINS]},
         {"Unforgiven": (3, 2), "Mystic River": (2, 0), "Million Dollar Baby": (3, 2),
          "Letters from Iwo Jima": (2, 0), "American Sniper": (1, 0)}),
        ("middle score before 62", middle(before), 79),
        ("middle score from 62", middle(late), 76),
        ("directed before 62", len(before) - acted(before), 15),
        ("acted only before 60", acted([r for r in rows if r[AGE] < 60]), 35),
        ("acted only from 60", acted([r for r in rows if r[AGE] >= 60]), 2),
        ("westerns before 40", westerns([r for r in rows if r[AGE] < 40]), (9, 20)),
        ("westerns from 40", westerns([r for r in rows if r[AGE] >= 40]), (7, 57)),
        ("Dirty Harry films", [(r[YEAR], r[SCORE]) for r in rows if r[HARRY] == "Yes"],
         [(1971, 89), (1973, 67), (1976, 69), (1983, 51), (1988, 53)]),
        ("The Rookie's and Unforgiven's scores", (score.get("The Rookie"), score.get("Unforgiven")), (29, 96)),
    ]
    return [f"{what}: got {got}, expected {want}" for what, got, want in checks if got != want]


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    rows = read(sys.argv[1])
    wrong = problems(rows)
    if wrong:
        sys.exit("Nothing written. The CSV does not match the figures the app was built on:\n- " + "\n- ".join(wrong))
    # The column names the app's Tableau query returned.
    names = [f"SUM({name})" if name in (NOMINATIONS, WINS) else name for name in COLUMNS]
    table = {"columns": names, "rows": [[row[name] for name in COLUMNS] for row in rows]}
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(table, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{OUT}: {len(rows)} rows, {OUT.stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
