# Web map

Run the web and server workers together from `code` with `pnpm dev` so the web Worker's `SERVER` service binding can forward `/api` requests. The app discovers registered devices using `GET /device` and loads each device's history with `GET /device/:cn/packets`. GPS_UPDATE packets form each route, sorted by packet timestamp. Use Refresh devices to reload the list and histories.

In production, the frontend Worker owns `rfidtool.app/*` and forwards `/api` and `/api/*` to the server through the `SERVER` service binding, removing the `/api` prefix. Static assets and SPA navigation are served by the frontend Worker. The more-specific `/device`, `/device/*`, `/tool` and `/tool/*` routes remain on the server Worker for existing direct clients. Cloudflare must have a proxied DNS record for `rfidtool.app` for Worker routes to run.

To transfer the existing catch-all route, deploy the server's updated route configuration first, then build and deploy the frontend Worker. There can be a short gap between those deployments when the catch-all route is not assigned. Existing direct device and tool paths remain routed to the server. Check any Cloudflare mTLS or firewall rules for the hostname and test certificate-authenticated requests before relying on the new `/api/device/*` path.

When deploying manually from `code`, use `pnpm --filter @rfidtool/server run deploy` followed by `pnpm --filter @rfidtool/web run deploy`. The explicit `run` invokes the package scripts instead of pnpm's own `deploy` command.

The prototype snaps GPS to roads with the public FOSSGIS [Valhalla](https://valhalla1.openstreetmap.de) service (`trace_attributes`, car profile). Recorded routes appear as soon as the server data has loaded, and the road-matched route replaces each one in the background. A van stands on the matched road at its latest fix and faces the road's direction. Show raw GPS points draws every fix as a dot; pointing at one (or tapping it on a touch screen) shows when it was recorded, the speed, the accuracy and how far it is from the route. Whether the van is moving is judged from how far it got between the minute before and the minute after each fix (using medians, so single wild fixes do not count), not from its momentary speed, so slow city driving, turns and traffic lights stay on the road. Fixes while parked are grouped into one stop, drawn at the centre of its fixes and matched once. A parked GPS can wander a couple of hundred metres, sometimes with believable speeds, so the van only counts as having left once it gets more than 300 metres away or settles more than 150 metres from the stop; anything less is part of the stop (a genuine move of under 150 metres is therefore not shown). A stop within 15 metres of a road is drawn on it (traffic, kerbside parking); otherwise the van keeps its own spot, such as a yard. On two-way streets, which OpenStreetMap draws as one centre line, the van and its route are drawn 1.75 metres to the right of the direction of travel; one-way streets and the separate carriageways of divided roads are used as drawn. Fixes reporting accuracy worse than 50 metres are not used to place the van. Moving fixes are moved onto a road by at most 25 to 50 metres depending on reported accuracy, and road paths more than twice as long as the straight line between fixes (plus 50 metres) are dropped in favour of a straight line. The route line breaks where the tracker was silent for more than five minutes, rather than guessing where the van went.

Successful matches are cached in browser storage for seven days and reused only when the device, service and recorded positions and times are unchanged. GPS traces are sent to that service and may be logged by its operator. Each trip (the fixes between two silences of more than five minutes) is sent in its own request, so where the van was parked cannot pull the start of the next trip onto another road; a trip over 2,000 fixes or 150 km is split. Trips already matched are kept, so a new fix only sends the trip it belongs to. Requests are serialized and spaced by at least 1.1 seconds within a page, and across same-origin tabs when Web Locks is available. When the service responds with HTTP 429, each affected request is retried once after the indicated cooldown (up to five minutes), with a small random delay. If the retry fails, the recorded GPS remains visible; use Refresh to try again later. This is not a global rate limit across browsers, users, or devices. See the [FOSSGIS usage terms](https://www.fossgis.de/arbeitsgruppen/osm-server/nutzungsbedingungen/). Use this setup only for small-scale prototyping.

Each van has a list of its trips, and a trip can be opened on its own on the map (`#/fleet/<van>/trips` and `#/map/van/<van>/trip/<start time>`). The map of one trip can replay it; the map of the whole fleet always shows the latest. Trips are not stored anywhere: the browser groups the recorded positions into trips each time, in `src/lib/trips.ts`, using the same five-minute rule as above. A drive that never gets 200 metres from where it began is left out, which hides a parked GPS wandering. Distances are measured along the recorded positions. The street names come from the same matching answer as the road, so they cost no extra requests; until it arrives the list holds their place, and if it fails the list shows the time of the trip instead. A tool counts as left behind on a trip when it was taken out after the previous trip ended and was not back in the van by the end of this one.

To use a self-hosted Valhalla server instead, set `VITE_MATCHING_URL` to its browser-accessible URL when starting Vite, for example:

```sh
VITE_MATCHING_URL=http://127.0.0.1:8002 pnpm --filter @rfidtool/web dev
```

For a local Denmark instance (the first start downloads the extract and builds routing tiles, which takes disk space and time):

```sh
docker run --rm -p 127.0.0.1:8002:8002 -v "$PWD/valhalla-data:/custom_files" -e tile_urls=https://download.geofabrik.de/europe/denmark-latest.osm.pbf ghcr.io/valhalla/valhalla-scripted:latest
```

Run this from `code`. Keep the routing server running and the data outside version control. The configured service receives the GPS traces, so use a trusted service; deployed HTTPS sites require an HTTPS endpoint with appropriate CORS. Matches are estimates, and the original stored packets are unchanged.

The fleet panel searches loaded vans by device CN. The tools panel searches the loaded tools by name, description or tag EPC. The current tool-list endpoint returns at most ten tools, so the list and search cover only those loaded tools. The tag panel can show tags linked to those tools or registered during the current session; the API does not provide a complete tag list. Tool history uses the tool-packets endpoint for RFID add/remove events and matching snapshots. Markers represent attached GPS fixes, whose timestamps and accuracy can differ from the events. The UI shows last reports rather than claiming confirmed current inventory.

Run the frontend checks from `code` with `pnpm --filter @rfidtool/web lint`, `pnpm --filter @rfidtool/web test` and `pnpm --filter @rfidtool/web build`.

## CI and production deployment

The repository's `.github/workflows/app.yml` runs the shared-package builds, API type-check and dry-run bundle, frontend lint/tests/build, and local D1 migrations on pull requests and pushes to `main`. A successful push to `main` then applies remote D1 migrations, deploys the API Worker, deploys the already-built frontend Worker, and checks `/` and `/api/`. Production deployments are serialized. There is no staging environment.

Add these GitHub repository secrets before the first deployment:

- `CLOUDFLARE_API_TOKEN`: scoped to the account and zone, with **Account → D1 → Edit**, permission to deploy both Workers, and permission to update Worker routes for `rfidtool.app`.
- `CLOUDFLARE_ACCOUNT_ID`: the Cloudflare account ID containing the Workers and D1 database.

The CI job uses Wrangler's `d1_migrations` history and the nested SQL files in `apps/server/drizzle`. Before enabling the first `main` deployment, inspect the remote database's migration history and run `pnpm --filter @rfidtool/server exec wrangler d1 migrations list DB --remote` to confirm that Wrangler's pending list matches the actual schema. In particular, if the remote database was previously migrated with Drizzle's separate migration tracking, reconcile the histories before using the automated migration step. CI does not generate migrations; commit generated migration files alongside schema changes.

Only mark a migration as applied in Wrangler after confirming that the corresponding Drizzle migration was applied and its recorded hash matches the committed SQL file. Leave all other migrations pending so the workflow can apply them in order.

If the migration step fails with Cloudflare error `7403`, check that the token has D1 Edit access to the account that owns the database and that `CLOUDFLARE_ACCOUNT_ID` identifies that account. Update the GitHub secret if you created a new token, then rerun the failed workflow from the GitHub Actions page.

Use backwards-compatible migrations, as the existing API continues running until the new Worker is deployed. The first deployment also transfers the catch-all route to the frontend as described above; configure a proxied DNS record and verify any mTLS/firewall rules before relying on device traffic through `/api`.
