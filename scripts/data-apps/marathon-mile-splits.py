"""Write public/data-apps/marathon-mile-splits/data.json from the original data.

Usage: python scripts/data-apps/marathon-mile-splits.py <Book6_519.twbx | extract.hyper | marathon_splits_clean.csv>

Reading a .twbx or .hyper needs `pip install tableauhyperapi`; a .csv needs nothing extra.
Exits non-zero and writes nothing unless the data matches the checked profile of the source.
"""
import csv
import json
import shutil
import sys
import tempfile
import zipfile
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / "public/data-apps/marathon-mile-splits/data.json"

# Checked facts from the app's data-profile.md. Times are in seconds.
EXPECTED = {
    "rows": 7315,
    "runners": 297,
    "men": 111,
    "women": 186,
    "men DNF": 26,
    "women DNF": 34,
    "men's winning time": 7748,
    "women's winning time": 8738,
    "men's slowest finish": 9741,
    "women's slowest finish": 11252,
    "faster second half": 10,
    "slower second half": 227,
}
MILES = [float(m) for m in range(1, 27)] + [26.2]


def seconds(ts):
    """Tableau stores these durations as 1899-12-30 timestamps."""
    return ts.hour * 3600 + ts.minute * 60 + ts.second


def read_hyper(path):
    from tableauhyperapi import Connection, HyperProcess, Telemetry

    with HyperProcess(Telemetry.DO_NOT_SEND_USAGE_DATA_TO_TABLEAU, parameters={"log_config": ""}) as hp:
        with Connection(hp.endpoint, str(path)) as conn:
            rows = conn.execute_list_query(
                'SELECT "Place", "Gender", "First Name", "Last Name", "Mile", "Time", "Split Time" '
                'FROM "Extract"."Extract"'
            )
    return [
        (f"{first} {last}", gender, str(place), float(mile.replace("Mile ", "")), seconds(split), seconds(elapsed))
        for place, gender, first, last, mile, elapsed, split in rows
    ]


def read_csv(path):
    with open(path, newline="", encoding="utf-8-sig") as f:
        return [
            (r["name"], r["gender"], r["place"], float(r["mile_number"]),
             int(r["split_time_seconds"]), int(r["elapsed_time_seconds"]))
            for r in csv.DictReader(f)
        ]


def read(path):
    kind = path.suffix.lower()
    if kind == ".csv":
        return read_csv(path)
    if kind not in (".twbx", ".hyper"):
        sys.exit(f"Expected a .twbx, .hyper or .csv file, got {path}")
    with tempfile.TemporaryDirectory() as tmp:
        copy = Path(tmp) / "extract.hyper"  # never open the original in place
        if kind == ".hyper":
            shutil.copyfile(path, copy)
        else:
            with zipfile.ZipFile(path) as z:
                extracts = [n for n in z.namelist() if n.lower().endswith(".hyper")]
                if len(extracts) != 1:
                    sys.exit(f"Expected one .hyper inside {path}, found {extracts}. Unzip it and pass the right one.")
                copy.write_bytes(z.read(extracts[0]))
        return read_hyper(copy)


def group(rows):
    runners = {}
    for name, gender, place, mile, split, elapsed in rows:
        r = runners.setdefault(name, {"name": name, "gender": gender, "place": place, "splits": []})
        if (r["gender"], r["place"]) != (gender, place):
            sys.exit(f"{name} has more than one gender or place")
        r["splits"].append([int(mile) if mile.is_integer() else mile, split, elapsed])
    # A .hyper returns rows in no fixed order, so sort to give the same file every time.
    for r in runners.values():
        r["splits"].sort()
    return sorted(runners.values(), key=lambda r: (r["gender"], r["place"].zfill(3), r["name"]))


def profile(rows, runners):
    men = [r for r in runners if r["gender"] == "Male"]
    women = [r for r in runners if r["gender"] == "Female"]
    finishers = [r for r in runners if r["place"] != "DNF"]
    for r in runners:
        miles = sorted(s[0] for s in r["splits"])
        if len(set(miles)) != len(miles) or not set(miles) <= set(MILES):
            sys.exit(f"{r['name']} has repeated or unknown mile markers")
        if r in finishers and miles != MILES:
            sys.exit(f"{r['name']} has a finishing place but not all 27 mile markers")

    def finish_times(group_):
        return [s[2] for r in group_ if r in finishers for s in r["splits"] if s[0] == 26.2] or [None]

    def fade(r):  # miles 14-26 minus miles 1-13; the last 0.2 miles is left out
        return sum(s[1] if s[0] > 13 else -s[1] for s in r["splits"] if s[0] != 26.2)

    return {
        "rows": len(rows),
        "runners": len(runners),
        "men": len(men),
        "women": len(women),
        "men DNF": sum(r["place"] == "DNF" for r in men),
        "women DNF": sum(r["place"] == "DNF" for r in women),
        "men's winning time": min(finish_times(men)),
        "women's winning time": min(finish_times(women)),
        "men's slowest finish": max(finish_times(men)),
        "women's slowest finish": max(finish_times(women)),
        "faster second half": sum(fade(r) < 0 for r in finishers),
        "slower second half": sum(fade(r) > 0 for r in finishers),
    }


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    rows = read(Path(sys.argv[1]))
    runners = group(rows)
    found = profile(rows, runners)
    wrong = [f"  {k}: expected {v}, found {found[k]}" for k, v in EXPECTED.items() if found[k] != v]
    if wrong:
        sys.exit("Data does not match the checked profile, nothing written:\n" + "\n".join(wrong))
    text = json.dumps({"runners": runners}, ensure_ascii=False, separators=(",", ":"))
    OUT.write_text(text + "\n", encoding="utf-8")
    print(f"Wrote {OUT} ({OUT.stat().st_size:,} bytes, {len(rows):,} rows). All {len(EXPECTED)} checks passed.")


if __name__ == "__main__":
    main()
