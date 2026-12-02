# Web map

Run the web and server workers together from `code` with `pnpm dev` so the web Worker's `SERVER` service binding can forward `/api` requests. The app discovers registered devices using `GET /device` and loads each device's history with `GET /device/:cn/packets`. GPS_UPDATE packets form each route, sorted by packet timestamp. Use Refresh devices to reload the list and histories.

The prototype uses the public FOSSGIS OSRM car service for road matching. Recorded routes appear as soon as the server data has loaded, and each matched route replaces its recorded route in the background. Successful matches are cached in browser storage for seven days and reused only when the device, service and matching inputs are unchanged. GPS traces are sent to that service and may be logged by its operator. Requests are serialized and spaced by at least 1.1 seconds within a page, and across same-origin tabs when Web Locks is available. When the service responds with HTTP 429, each affected batch is retried once after the indicated cooldown (up to five minutes), with a small random delay. If the retry fails, the recorded GPS remains visible; use Refresh to try again later. This is not a global rate limit across browsers, users, or devices: the public service permits at most one request per second and no heavy use. See its [usage and privacy information](https://routing.openstreetmap.de/about.html). Use this setup only for small-scale prototyping.

To use a self-hosted OSRM server instead, set `VITE_OSRM_URL` to its browser-accessible URL when starting Vite, for example:

```sh
VITE_OSRM_URL=http://127.0.0.1:5000 pnpm --filter @rfidtool/web dev
```

For a local Denmark instance, download an OpenStreetMap extract and prepare it with OSRM (this takes disk space and time):

```sh
mkdir -p osrm-data
curl -L https://download.geofabrik.de/europe/denmark-latest.osm.pbf -o osrm-data/denmark-latest.osm.pbf
docker run --rm -v "$PWD/osrm-data:/data" ghcr.io/project-osrm/osrm-backend osrm-extract -p /opt/car.lua /data/denmark-latest.osm.pbf
docker run --rm -v "$PWD/osrm-data:/data" ghcr.io/project-osrm/osrm-backend osrm-partition /data/denmark-latest.osrm
docker run --rm -v "$PWD/osrm-data:/data" ghcr.io/project-osrm/osrm-backend osrm-customize /data/denmark-latest.osrm
docker run --rm -p 127.0.0.1:5000:5000 -v "$PWD/osrm-data:/data" ghcr.io/project-osrm/osrm-backend osrm-routed --algorithm mld /data/denmark-latest.osrm
```

Run these commands from `code`. Keep the routing server running and the extracted data outside version control. The configured service receives the GPS traces, so use a trusted service; deployed HTTPS sites require an HTTPS endpoint with appropriate CORS. Matches are estimates, and the original stored packets are unchanged. The app preserves split matches and falls back to recorded GPS points if matching fails. A single GPS point remains unsnapped because it cannot establish a route or direction.

The fleet panel searches loaded vans by device CN. The tools panel searches the loaded tools by name, description or tag EPC. The current tool-list endpoint returns at most ten tools, so the list and search cover only those loaded tools. The tag panel can show tags linked to those tools or registered during the current session; the API does not provide a complete tag list. Tool history uses the tool-packets endpoint for RFID add/remove events and matching snapshots. Markers represent attached GPS fixes, whose timestamps and accuracy can differ from the events. The UI shows last reports rather than claiming confirmed current inventory.

Run the frontend checks from `code` with `pnpm --filter @rfidtool/web lint`, `pnpm --filter @rfidtool/web test` and `pnpm --filter @rfidtool/web build`.
