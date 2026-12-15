# Jonstrupvej, 11–13 December 2026

The driver confirmed on 13 December that the same Tesla Model 3 carried the second GPS helix upright in the same cupholder on both 11 December drives and on all subsequent drives up to that date. This confirmation covers the physical setup. Device status packets identify the software used on each drive.

The two drives in `positions.csv` took place on 11 December. The Pi's transmit pin had failed before the night drive. The evening drive followed the move to UART4. Both drives preceded the new parking algorithm.

The report numbers the southbound passes in recording order. Passes 1 and 2 correspond to `night` and `evening` in `positions.csv`. Passes 3 and 4 correspond to `12S` and `13S` in `followup.csv`. Only pass 1 preceded the UART repair.

## Reading the data

- `positions.csv` contains 159 night and 612 evening GPS updates from the project's D1 database, retrieved on 12 December. The Pi recorded each fix at `recorded`. The server stored it at `received`. Times use UTC+01:00. Counters include gaps for other packet types.
- `estimate_m` gives the receiver's horizontal uncertainty derived from the GST latitude and longitude standard deviations. An empty field means no estimate was reported.
- `versions.csv` includes the nearest status packets before and after each series and the intervening reports, ordered by counter. The two services reported `8522f3e` at night and `2b8eb17` in the evening.
- `followup.csv` contains 899 additional GPS updates recorded on 12 and 13 December. The 46 status reports in `followup-status.csv` span 11 December at 20:47 to 13 December at 13:25. Both services reported `2b8eb17` throughout. The last GPS update was recorded on 13 December at 03:41:49. Later status packets do not establish that the vehicle moved.
- Selected fixes have values for `along_m` (distance from the northern end) and `distance_m` (unsigned distance to the estimated centre line). All CSVs omit coordinates.

## Selecting the two southbound passes on 11 December

We selected positions recorded from 00:10 to 00:35 and 20:00 to 21:00, excluding the upper bounds. Within those series, the southbound crossings fell in 00:18–00:20 and 20:03–20:06. We required a heading strictly between 90° and 270° and excluded projections within 1 mm of either endpoint. We applied no speed or lateral distance threshold. This retained 17 and 16 fixes respectively.

The 43 points in `centre` in the private route export describe an estimated centre line derived from a northbound trace matched to [OpenStreetMap](https://www.openstreetmap.org/copyright) with Valhalla, with a 1.75 m lane offset removed. We reversed the line to run south and used a local equirectangular projection at its mean latitude with an Earth radius of 6,371,000 m. For each fix we found the nearest point on the resulting 1,038.8 m polyline. We recomputed both passes from the original fixes. These distances measure road agreement and cannot establish absolute positioning accuracy.

## Repeat measurements on 12 and 13 December

We matched the device to three GPS packets in the original sample using their recording and receipt times. Of 1,006 GPS updates retrieved, 107 overlapped the original export. Their counters and recording times agreed. The remaining 899 had unique counters. We used the device timestamps for the route comparison. On 12 December, 516 positions reached the server between 16:49:55.533 and 16:49:56.372. The earliest of these was recorded at 10:48:10. The timestamps alone cannot establish the cause of the delay or whether any packets were lost.

Each repeat pass crosses the same section from one endpoint to the other. The fixes bracketing each crossing project onto opposite endpoints and are excluded. The interior fixes have consistent headings and no lateral distance cutoff. The following ranges identify the selected GPS packets. Counters also advance for other packet types.

| Pass | First and last fix | Counters | Fixes |
| --- | --- | ---: | ---: |
| 12 December southbound | 10:49:34–10:50:54 | 2482–2498 | 17 |
| 12 December northbound | 16:46:37–16:47:52 | 2972–2987 | 16 |
| 13 December southbound | 03:30:07–03:31:27 | 3270–3286 | 17 |
| 13 December northbound | 03:39:51–03:41:06 | 3369–3385 | 16 |

For each southbound pass, the text compares the sampled fix nearest 450 m. Those fixes occurred at 447, 451, 435 and 447 m along the section, respectively. Their distances to the line are sampled values. We did not interpolate a position at exactly 450 m.

## Earlier comparison passes

Run `python3 -B report/data/gps-comparison-2026-12-11/other_passes.py` from the repository root to reproduce the additional observations from the reduced offsets in `other-passes.csv`. The 11 December return pass (16 fixes, maximum 3.6 m) is northbound and contributed to the reference line. The 8 December patch run (13 fixes, maximum 3.8 m) ends about 814 m along the section. These runs differ in direction or coverage from the two main passes and are discussed separately.

## Reproducing the figure

Run `python3 report/figures/gps-comparison/plot.py` from the repository root with Matplotlib installed. This reads the reduced CSVs, prints the summary statistics and writes the PDF and PNG.

To rebuild the original CSVs, use the private route export (with `centre`, `tonight` and `dec8` arrays) and two private JSON arrays of rows from the following query, one per interval. Bind the vehicle identifier and Unix milliseconds for 00:00–00:40 and 19:59–21:05 on 11 December 2026 (UTC+01:00) to include the adjacent status packets. The database column is spelled `recieved`.

```sql
SELECT timestamp, recieved, payload
FROM packet
WHERE device_cn = :vehicle AND type IN ('GPS_UPDATE', 'DEVICE_STATUS')
  AND timestamp >= :from_ms AND timestamp < :until_ms
ORDER BY timestamp
```

Keep these raw exports outside the repository. Run `python3 report/data/gps-comparison-2026-12-11/prepare.py /private/path/route.json /private/path/night.json /private/path/evening.json` with Python 3.8 or later.

To reproduce the follow-up export, run the query below separately for `GPS_UPDATE` and `DEVICE_STATUS` on the same device. The interval starts at 20:45 on 11 December and ends at 17:28 on 13 December 2026 (UTC+01:00). The receipt-time filter includes updates delivered after a delay. Use the complete result set for each type.

```sql
SELECT timestamp, recieved, payload
FROM packet
WHERE device_cn = :vehicle AND type = :packet_type
  AND recieved >= :from_ms AND recieved < :until_ms
ORDER BY recieved, id
```

Run `python3 -B report/data/gps-comparison-2026-12-11/followup.py /private/path/route.json /private/path/GPS_UPDATE.json /private/path/DEVICE_STATUS.json` to recreate both follow-up CSVs.
