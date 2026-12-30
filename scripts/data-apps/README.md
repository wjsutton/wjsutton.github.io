# Data apps for Tableau Public

Static copies of the data apps built in
[tableau-data-apps-harness](https://github.com/wjsutton/tableau-data-apps-harness), hosted here so a
Tableau Public dashboard can show them in a Web Page object. Each one lives in
`public/data-apps/<name>/` and reads its data from JSON files beside it, not from Tableau Cloud.

| App | Link (live once merged to `master`) | Dashboard size |
|---|---|---|
| Marathon mile splits | https://wjsutton.github.io/data-apps/marathon-mile-splits/ | 1200 x 900 |
| Old Meets Young | https://wjsutton.github.io/data-apps/old-meets-young/ | 1200 x 800 |
| The Twelve Days Bill | https://wjsutton.github.io/data-apps/twelve-days-bill/ | 1200 x 1200 |
| Measles came back | https://wjsutton.github.io/data-apps/measles-came-back/ | 1280 x 800 |
| Clint Eastwood, piece by piece | https://wjsutton.github.io/data-apps/clint-eastwood-piece-by-piece/ | 1280 x 800 |

## Add one to Tableau Public

1. Open the link in a private window and check that it loads.
2. Set the dashboard's Size to Fixed size, using the size in the table.
3. Float an Image object at the back with the app's screenshot: x 0, y 0, full size, no border, outer
   padding 0.
4. Float a Web Page object on top with the link: x 0, y 0, full size, no border. Change its outer
   padding from 4 to 0.
5. Publish, then test it on Tableau Public itself, and on a phone.

## Rebuild the data

Each script checks the source file against the figures quoted in the app, and writes nothing if they
don't match. Everything in `public/` can be downloaded by anyone.

```bash
# The original Tableau Public workbook (.twbx), its .hyper, or the harness's cleaned CSV.
# A .twbx or .hyper needs: pip install tableauhyperapi
python3 scripts/data-apps/marathon-mile-splits.py path/to/source

# https://ourworldindata.org/grapher/population-by-age-group.csv
python3 scripts/data-apps/old-meets-young.py path/to/population-by-age-group.csv

# The harness's twelve-days-christmas.csv (PNC Christmas Price Index 2026)
python3 scripts/data-apps/twelve-days-bill.py path/to/twelve-days-christmas.csv

# The harness's measles-came-back.csv (Our World in Data, CC BY 4.0). The 2023 to 2026 figures
# are written into story.js, so this script doesn't update them.
python3 scripts/data-apps/measles-came-back.py path/to/measles-came-back.csv

# The harness's clint-eastwood-career.csv (Wikidata, CC0; DLu/oscar_data, BSD-2-Clause)
python3 scripts/data-apps/clint-eastwood-piece-by-piece.py path/to/clint-eastwood-career.csv
```
