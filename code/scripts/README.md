# Local Denmark demo data

From `code`, start the server once to create and migrate its local Wrangler D1 database, then run:

```sh
python3 scripts/seed_denmark_demo.py
```

The script adds 11 demo vans, 33 tagged tools, eight additional unassigned tags, GPS fixes roughly 50 metres apart, and RFID add/remove events with GPS fixes. Routes cover Copenhagen, Aarhus, Odense, Aalborg, Esbjerg, Vejle, Kolding, Randers, Herning, Roskilde and Rønne. The route geometries were generated with the public FOSSGIS OSRM service using OpenStreetMap data; they are stored locally so rerunning the seed does not make network requests. Locations and tool names are fictional.

Only the local Wrangler database is targeted. The script requires exactly one local database containing the expected tables, runs in a transaction, and preserves existing records. Rerunning it does not duplicate or shift the demo history. Starting with a fresh local database creates new timestamps relative to the time of seeding.

The existing tool-list API returns at most ten tools, and it has no endpoint for listing all tags, so the current UI cannot display the entire seeded inventory or the unassigned tags. The frontend road-matches each route using its configured Valhalla service, one request per van spaced about a second apart, so all routes appear on roads within a few seconds of loading.
