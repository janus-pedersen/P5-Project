# Edge device

A Raspberry Pi in the van with a GPS and an RFID reader, running two containers:

- **sensors** reads the GPS and the RFID reader, and sends the readings to sync every second, with the time from the GPS.
- **sync** turns the readings into packets for the server, keeps them in SQLite, and uploads them when the Pi has internet.

## What sync saves

- A GPS position every 10 seconds while driving, and none while parked (when the van has moved less than 20 metres).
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
