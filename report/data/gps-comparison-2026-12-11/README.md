# Jonstrupvej, 11 December 2026

The project team confirmed that the second GPS helix stood upright in the same cupholder of a Tesla Model 3 on both 11 December drives. The Pi's transmit pin had failed before the night drive. The evening drive followed the move to UART4. Both drives preceded the new parking algorithm.

## Reading the data

- `positions.csv` contains 159 night and 612 evening GPS updates from the project's D1 database, retrieved on 12 December. The Pi recorded each fix at `recorded`. The server stored it at `received`. Times use UTC+01:00. Counters include gaps for other packet types.
- `estimate_m` gives the receiver's horizontal uncertainty derived from the GST latitude and longitude standard deviations. An empty field means no estimate was reported.
- `versions.csv` includes the nearest status packets before and after each series and the intervening reports, ordered by counter. The two services reported `8522f3e` at night and `2b8eb17` in the evening.
- Only the selected southbound fixes have values for `along_m` (distance from the northern end) and `distance_m` (unsigned distance to the estimated centre line). Neither file includes coordinates.

## Selecting the two passes

We selected positions recorded from 00:10 to 00:35 and 20:00 to 21:00, excluding the upper bounds. Within those series, the southbound crossings fell in 00:18–00:20 and 20:03–20:06. We required a heading strictly between 90° and 270° and excluded projections within 1 mm of either endpoint. We applied no speed or lateral distance threshold. This retained 17 and 16 fixes respectively.

The 43 points in `centre` in the private route export describe an estimated centre line derived from a northbound trace matched to [OpenStreetMap](https://www.openstreetmap.org/copyright) with Valhalla, with a 1.75 m lane offset removed. We reversed the line to run south and used a local equirectangular projection at its mean latitude with an Earth radius of 6,371,000 m. For each fix we found the nearest point on the resulting 1,038.8 m polyline. We recomputed both passes from the original fixes. These distances measure road agreement and cannot establish absolute positioning accuracy.

## Additional passes

Run `python3 -B report/data/gps-comparison-2026-12-11/other_passes.py` from the repository root to reproduce the additional observations from the reduced offsets in `other-passes.csv`. The 11 December return pass (16 fixes, maximum 3.6 m) is northbound and contributed to the reference line. The 8 December patch run (13 fixes, maximum 3.8 m) ends about 814 m along the section. These runs differ in direction or coverage from the two main passes and are discussed separately.

## Reproducing the figure

Run `python3 report/figures/gps-comparison/plot.py` from the repository root with Matplotlib installed. This reads the reduced CSV, prints the summary statistics and writes the PDF and PNG.

To rebuild the CSVs, use the private route export (with `centre`, `tonight` and `dec8` arrays) and two private JSON arrays of rows from the following query, one per interval. Bind the vehicle identifier and Unix milliseconds for 00:00–00:40 and 19:59–21:05 on 11 December 2026 (UTC+01:00) to include the adjacent status packets. The database column is spelled `recieved`.

```sql
SELECT timestamp, recieved, payload
FROM packet
WHERE device_cn = :vehicle AND type IN ('GPS_UPDATE', 'DEVICE_STATUS')
  AND timestamp >= :from_ms AND timestamp < :until_ms
ORDER BY timestamp
```

Keep these raw exports outside the repository. Run `python3 report/data/gps-comparison-2026-12-11/prepare.py /private/path/route.json /private/path/night.json /private/path/evening.json` with Python 3.8 or later.
