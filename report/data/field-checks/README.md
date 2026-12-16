# Retention, route display and equipment checks

We retrieved 5,635 packets for the test vehicle on 15 December 2026. The reduced files omit coordinates, vehicle identifiers, absolute timestamps, tag identifiers and credential material. The server export is private. The figures below refer to that export, so late arrivals could change a later analysis.

## Supplementary simulations of registration

These two checks used the [tracker](../../../code/apps/edge/sync/src/tracker.ts) directly with synthetic readings. They are separate from the automated test totals and the field measurements. Each check began with an empty inventory and no saved position. Times are seconds from the first reply.

- **Departure (N1).** From 0 to 10 seconds inclusive, supply one GPS reading followed by one reply from the same tag every second. Set the speed to zero until departure at 5 seconds and to 8 m/s from then on. No addition had been recorded at departure. The only addition was recorded at 10 seconds.
- **Registration time (F7).** Supply replies at 0 and 10 seconds, the first GPS position at 20 seconds and another reply at 60 seconds. The tracker saved a GPS position and a snapshot containing the tag. It saved no addition event. The snapshot timestamp was 60 seconds, and the tag entry contained only its identifier and signal strength.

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

For the upload check, we posted the same schema-valid empty batch (`{"packets":[]}`) to the configured HTTPS upload endpoint with curl, first without a client credential and then with the device credential. Server certificate verification remained enabled and redirects were not followed. The first request returned HTTP 302 to Cloudflare Access. The second returned HTTP 200 and `{"success":true}`. No application records were submitted. This comparison checks the handling of an absent certificate. It does not test revoked certificates or establish exclusive control of the private key.
