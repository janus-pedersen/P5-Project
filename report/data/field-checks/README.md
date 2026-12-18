# Retention, route display and equipment checks

We retrieved 5,635 packets for the test vehicle on 15 December 2026. The reduced files omit coordinates, vehicle identifiers, absolute timestamps, tag identifiers and credential material. The server export is private. The figures below refer to that export, so late arrivals could change a later analysis.

## Supplementary simulations of registration

These two checks used the [tracker](../../../code/apps/edge/sync/src/tracker.ts) directly with synthetic readings. They are separate from the automated test totals and the field measurements. Each check began with an empty inventory and no saved position. Times are seconds from the first reply.

- **Departure (N1).** From 0 to 10 seconds inclusive, supply one GPS reading followed by one reply from the same tag every second. Set the speed to zero until departure at 5 seconds and to 8 m/s from then on. No addition had been recorded at departure. The only addition was recorded at 10 seconds.
- **Registration time (F6).** Supply replies at 0 and 10 seconds, the first GPS position at 20 seconds and another reply at 60 seconds. The tracker saved a GPS position and a snapshot containing the tag. It saved no addition event. The snapshot timestamp was 60 seconds, and the tag entry contained only its identifier and signal strength.

## Supplementary software checks

These checks used revision `a8fbd40` with synthetic data on a development machine. They are separate from the field measurements and the automated test totals. All 17 sensor, 23 synchronisation and 59 web tests passed. The local checks below exercised the software without a real reader, vehicle, network outage or browser.

### Upload timing and sensor status

- **Periodic delivery (F2).** Run the [upload loop](../../../code/apps/edge/sync/src/index.ts) with a fresh SQLite queue, one pending packet and a simulated server. Return HTTP 503 on the first attempt. On the second attempt, queue another packet and acknowledge the first. Acknowledge the third request as well. The three attempts occurred at 0, 10,003 and 20,014 ms relative to the first. They carried the first packet, the first packet again and the second packet, respectively. Both were marked sent. These timings describe one run.
- **Sensor faults (F18).** Run the [sensor software](../../../code/apps/edge/sensors/src/index.ts) with two mock serial ports. With both open and no GPS messages, the first status reported RFID `OK` and GPS `NO_DATA`. Close the RFID port and send the valid GPS sentence without a position from the [driver tests](../../../code/apps/edge/sensors/tests/drivers.test.ts). The next status reported RFID `DISCONNECTED` and GPS `NO_FIX`. A reader that stops detecting tags while its port stays open remains outside this check.

### Inventory and tool records

Use the [tracker](../../../code/apps/edge/sync/src/tracker.ts) and [uploader](../../../code/apps/edge/sync/src/upload.ts) with an empty SQLite database. Route requests to the [backend](../../../code/apps/server/src/index.ts) with the project migrations applied to a local D1 database in Miniflare. Supply simulated certificate metadata for Van-01. This setup tests record handling, not certificate verification.

1. Register Van-01 and Van-02 with distinct device identifiers and fingerprints. The device list returned both identities (F10). Only Van-01 uploaded data in the initial inventory check.
2. Provide a GPS fix at time zero. At 0, 10 and 11 seconds, supply four identical replies per tag for `E2000001` and `E2000002`. Provide another fix at 60 seconds and upload. Each tag produced one automatic addition and appeared once in the snapshot (F5, F11).
3. Use the [web client](../../../code/apps/web/src/lib/tools.ts) to save the tags as Drill and Saw, with descriptions “Blue drill” and “Red saw”, both assigned to Van-01. Reload the tool list. Both identifiers, names and descriptions matched (F9).
4. At 190 seconds, supply a reply from the drill only. At 192 seconds, move the GPS position from 57° N to 57.002° N at 10° E and upload again. After each upload, compare the local packet log with the server records and reconstruct the inventory using the [web inventory logic](../../../code/apps/web/src/lib/vanInventory.ts). Both sides contained the drill and saw after the first upload and only the drill after the second (N2). Repeating each upload with an empty queue added no records.
5. Apply the [tool list](../../../code/apps/web/src/pages/ToolsPage.tsx) search and filter expressions to the two retrieved tools and their calculated statuses (F12). All five checks below returned the expected result. The checks exercised the filtering logic directly.

| Search | Status filter | Result |
|---|---|---|
| drill | All | Drill |
| RED | Missing | Saw |
| E2000001 | Missing | No matches |
| Van-01 | In their van | Drill |
| E2000002 | All | Saw |

**Snapshot boundary (F11).** Start a fresh tracker with a GPS fix. Supply a third tag at 50 and 60 seconds. The second reply confirmed the tag just as the first snapshot became due. The server received the same identifier in an addition and a snapshot with the same timestamp. These were distinct packets from one reading, so the test supports one registration but does not establish one transmitted occurrence per scan.

### Transfer between two simulated vans (F14)

The follow-up check used the saw from the inventory check and the same simulated clock for both vans. Times are relative to the first GPS reading in Van-01.

1. Retrieve the saw's history with the web client. Van-01 registered the saw at 10 seconds, included it in a snapshot at 60 seconds and recorded its removal at 192 seconds.
2. Start a second tracker with an empty SQLite database. At 300 seconds, supply a stationary GPS fix at 57.002° N, 10° E. Supply the saw's tag (`E2000002`) at 300 and 310 seconds. Upload to the same backend with simulated certificate metadata for Van-02.
3. Retrieve the same tag history again. All three original records remained unchanged, and Van-02 registered the saw at 310 seconds. The [inventory logic](../../../code/apps/web/src/lib/vanInventory.ts) placed the saw in Van-01 alone at 100 seconds, neither van at 200 seconds and Van-02 alone at 320 seconds.

The removal and registration together document the change of vehicle. The backend does not create a separate transfer event.

### Inventory accessibility (N3)

A local check rendered React components to static HTML. The [search input](../../../code/apps/web/src/components/SearchField.tsx) had the accessible name “Search this van’s tools”. The [status button](../../../code/apps/web/src/components/ToolList.tsx) labelled “In the van” exposed `aria-pressed` as true when selected and false when deselected. The [status badges](../../../code/apps/web/src/components/ToolStatusBadge.tsx) included “Missing” and “In its van” in both compact and full layouts. These checks did not assess keyboard navigation, screen reader behaviour or usability with participants.

## Delivery

The server supplies a receipt time and the device packet carries a recording time and a counter. We checked for duplicate counters over the entire export before selecting the two intervals in `delivery.csv`. No counter occurred twice. Each series includes one surrounding packet on either side of the interval assessed.

- `receipt_offset_ms` is relative to the first receipt in each backlog. A negative value denotes the preceding receipt.
- `inventory_age_ms` is receipt time minus device time for tag events and snapshots. Status packets can use the Pi clock before synchronisation, so we excluded their ages.
- `pending_before_status` counts unsent rows before the Pi stores the status packet itself. Zero denotes an empty queue. A blank denotes another packet type.

The longest gap between server receipts was 99,348,660 ms. Counter 4117 reported 710 pending records. Including the status packet gives counters 3407–4117. The server received them over 838 ms in seven groups of 100 and one of 11. Packet 4118 reported an empty queue. Of 13 snapshots and one removal, five snapshots and the removal had ages above 86,400,000 ms. The removal (3419) had an age of 93,249,168 ms. This measures retention of recorded packets. Neither continuous loss of Internet access nor uninterrupted power can be inferred from the receipt gap.

For the separate [box test](../field-test-2026-12-14/README.md), status packet 4533 reported 375 pending records, so the comparison excludes the status packet and covers 4158–4532. Both removal counters (4206 and 4304) are present.

## Urban trip

Trip `1797329081000` was identified with the application's `vanTrips` method at commit `2348cb7`. The start and arrival fixes have counters 5480 and 5635. We included both, excluded the intervening status packet and omitted seven later parked fixes. The 155 rows of `urban.csv` give the GPS packet counter and receiver estimate in metres. We used unrounded values to count estimates above 10 m. The comparator is the complete 899-fix [follow-up sample](../gps-comparison-2026-12-11/followup.csv). These are different journeys, not a controlled comparison of environments.

Route recognition, poorer agreement in the city and the apparent alignment of some outlying points with aerial imagery outside the city are driver observations. No surveyed positions or matched pairs of imagery and fixes were available to measure map error.

## Equipment checks

The driver washed one tagged water bottle by hand to simulate rain exposure for N15. The reader detected the tag before washing. The tag remained attached afterwards, but the reader could no longer detect it. The cause of the failure is unknown. This was a single, non-standardised wet-exposure test. Dust exposure was not tested.

### Device authentication (N16)

Two curl requests submitted the same schema-valid empty batch (`{"packets":[]}`) to the configured HTTPS upload endpoint. Server certificate verification remained enabled and redirects were not followed. The request without a client credential returned HTTP 302 to Cloudflare Access. The request with the device credential returned HTTP 200 and `{"success":true}`. No application records were submitted.

The private key had been exposed in version control. Commit `5016f3b` removed the certificate and key from the working tree. The project team reported revocation of the certificate. The original test did not establish exclusive control of the key, and no subsequent test of the deployed endpoint used the revoked certificate or a replacement.

A separate local check invoked the [upload handler](../../../code/apps/server/src/device.ts) with the same empty batch and simulated Cloudflare certificate metadata. With the development bypass disabled, the backend returned HTTP 401 for missing, unverified or revoked credentials and HTTP 200 for a verified, non-revoked credential. This check covered the backend's handling of certificate status. It did not perform a TLS handshake or query the live revocation status.
