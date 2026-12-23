"""Build the JSON behind public/data-apps/twelve-days-bill/ from the "Twelve Days of Christmas" CSV (PNC Christmas Price Index 2026).

Usage: python3 scripts/data-apps/twelve-days-bill.py path/to/twelve-days-christmas.csv

Writes nothing, and exits non-zero, unless the figures match the ones the app was built on, because
many of them are also written into the page's text.
"""
import csv
import json
import sys
from decimal import Decimal, InvalidOperation
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / "public/data-apps/twelve-days-bill/data/gifts.json"
DAY, GIFT, VALUE = "Day", "Gift Received", "2026 Estimated Value"


def read(path):
    with open(path, encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        missing = [name for name in (DAY, GIFT, VALUE) if name not in (reader.fieldnames or [])]
        if missing:
            sys.exit(f"Nothing written. The CSV has no column {missing}; it has {reader.fieldnames}")
        rows = []
        for raw in reader:
            try:
                rows.append((int(raw[DAY]), raw[GIFT].strip(), Decimal(raw[VALUE])))
            except (ValueError, TypeError, AttributeError, InvalidOperation):
                sys.exit(f"Nothing written. Line {reader.line_num} can't be read: {raw}")
    return sorted(rows, key=lambda row: row[0])


def problems(rows):
    """Every way the data differs from the run's facts.json."""
    if [day for day, _, _ in rows] != list(range(1, 13)):
        return [f"need 12 rows, one for each day 1 to 12, but got days {[day for day, _, _ in rows]}"]
    price = {day: value for day, _, value in rows}
    name = {day: gift for day, gift, _ in rows}
    cost = {day: sum(price[d] for d in range(1, day + 1)) for day in price}  # each verse repeats the ones before
    checks = [
        ("different gifts", len(set(name.values())), 12),
        ("day 7's gift", name[7], "Seven swans a-swimming"),
        ("day 10's gift", name[10], "Ten lords a-leaping"),
        ("whole song", sum(cost.values()), Decimal("223602.76")),
        ("gifts over the song", sum(day * (13 - day) for day in price), 364),
        ("one set of each", cost[12], Decimal("52983.24")),
        ("day 7 alone", cost[7], Decimal("18107.54")),
        ("days 1 to 6 together", sum(cost[day] for day in range(1, 7)), Decimal("13800.76")),
        ("swans over the song", price[7] * 6, 80325),
        ("one set of lords", price[10], 17000),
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
    table = {"columns": [DAY, GIFT, f"SUM({VALUE})"], "rows": [[day, gift, float(value)] for day, gift, value in rows]}
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(table, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{OUT}: {len(rows)} rows, {OUT.stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
