# Edge device

A Raspberry Pi in the van with a GPS and an RFID reader, running two containers:

- **sensors** reads the GPS and the RFID reader, and sends the readings to sync every second (never two sends at once, so the order stays right), with the time from the GPS. Whenever the GPS has sent no error estimate (GST) for 10 seconds (it starts without our settings, and loses them in a power dip), it sets up the u-blox NEO-6M for driving: the automotive motion model, holding the position still below 0.8 m/s (so a parked van does not wander), ignoring satellites below 10° (their signals bounce off buildings), marking 2D fixes (too few satellites) and fixes worse than 50 m or PDOP 10 as invalid, corrections from the EGNOS satellites in use today (PRN 121, 136, and 123 once it leaves testing; the module's built-in list has none of them), and GST messages, whose error estimate becomes the reading's accuracy. Invalid fixes are skipped.
- **sync** turns the readings into packets for the server, keeps them in SQLite, and uploads them when the Pi has internet.

## What sync saves

- A GPS position every 5 seconds while driving (after moving at least 20 metres), and one at every turn of 20 degrees or more (at least 10 metres apart), so the map can follow the road around corners.
- Where the van stopped, once, when its speed drops below 1 m/s, and then none while parked, as a parked GPS wanders. The next position is saved once the van is 40 metres away (also when it moved while the GPS was off), because a parked GPS can wrongly claim to be moving.
- A tag as added after 2 reads, and as removed after 60 seconds without reads. An added tag has the newest position, and a removed tag has the position where it was last seen.
- A snapshot of all tags a minute after the Pi starts, and then every hour.

Each packet's `counter` is its number in the database, which is never reused, so the server can skip packets it got twice.

## Updates

When code in `apps/edge` reaches `main`, GitHub builds new images for both containers. Watchtower on the Pi checks for new images every hour and restarts the containers with them. The packets in the database are kept.

## Commands

```sh
pnpm test                      # in sensors or sync
pnpm db:generate               # in sync, after changing src/db/schema.ts
docker compose up --build      # both containers on a laptop
docker compose -f compose.yaml -f compose.prod.yaml up -d   # on the Pi
```
