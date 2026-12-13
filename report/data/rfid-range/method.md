# RFID read range: method

## Series 1: antenna tilted slightly up

Measured on 6 December 2026, 17:27–17:39 UTC (18:27–18:39 Danish time), indoors in a living room with a wooden floor.

### Equipment

- **Computer:** Raspberry Pi 5 running the edge device software.
- **Reader:** R200 UHF RFID module on USB (CH340 serial adapter, `/dev/ttyUSB0`, 115200 baud), set to 26 dBm output power and the EU band (865–868 MHz).
- **Antenna:** the small square ceramic patch antenna that came with the reader (a few centimetres across), on a short coax cable. It stood on the floor, leaning against a plastic storage box and tilted slightly upwards, facing along the tape measure (photo `series-1-antenna-tilted-up.jpg`).
- **Tag:** one passive UHF sticker tag with EPC `526173706265727279320000`, stuck on a cardboard Raspberry Pi 5 Starter Kit box. The box holds electronics (a Raspberry Pi, a power supply and cables), which may weaken the tag.

### Setup

- A tape measure lay on the floor, starting at the antenna and running straight out from its face.
- The box lay flat on the floor on the tape. The distance is the tape reading at the edge of the box nearest the antenna.
- Peter moved the box in 10 cm steps from 10 to 150 cm and stated each distance while the box was there. Distances are accurate to roughly ±2 cm.

### Procedure

1. For each distance, the sensors container was stopped so the script had sole use of the reader, and started again right after.
2. `scan.py` sent the R200's single inventory command (`aa 00 22 00 00 22 dd`) 50 times. After each command it listened for answers for 200 ms, so each measurement took about 10 seconds.
3. For each tag, the script counted the answers (`reads`) and recorded the best and mean signal strength (RSSI, in dBm, as reported by the reader). The mean is only recorded from 90 cm onwards, when the script was extended.
4. `read_rate` is `reads / scans`: the share of scans in which the tag answered.
5. `time_utc` is when each measurement started. For 10–80 cm it comes from the Pi's Docker log (when the sensors container was stopped for the scan), accurate to about one second. From 90 cm it was printed by the script.

### Limits

- One tag, one antenna and one room. Reflections from the floor and furniture make some spots read better than closer ones (50 cm read better than 40 cm).
- The antenna was tilted slightly upwards, so the tag on the floor was not at the centre of its beam.
- The tag sat on a box of electronics, which may shorten the range compared with a tag on plain cardboard or plastic.

### Result

The tag was read reliably up to about 80 cm (24–52 % of scans), weakly up to 110 cm (4–16 %), and not at all from 120 to 150 cm.

## Series 2: antenna flat on the floor facing up

Measured on 6 December 2026, 17:50–18:24 UTC (18:50–19:24 Danish time), in the same room, with the same reader, antenna, tag and box as series 1.

### What changed

- The antenna lay flat on the floor, facing straight up: turned 90° from series 1 (photo `series-2-antenna-flat-side.jpg`).
- The tape measure was taped to the antenna's edge and ran straight out along the floor. The box lay on the floor on the tape, and the distance is the tape reading at the edge of the box nearest the antenna.
- Peter chose the distances: 10 cm steps from 10 to 100 cm, then 5, 15, 25, 35 and 45 cm, then 1 cm and 0.5 cm steps around the edge of the range. 34 and 35 cm were measured twice. 15 cm was measured six times: once in the series, once more at 18:19 UTC, and four times in a row at 18:23–18:24 UTC with Peter in another room and nothing touched in between. Each distance was stated while the box was there; accuracy is roughly ±1 cm.
- The rows are in the order they were measured, so they are not sorted by distance.

### Procedure

The same as series 1: 50 scans of 200 ms per distance with `scan.py`, with the sensors container stopped. The mean RSSI and the time were recorded for every distance.

### Repeatability at 15 cm

With Peter in another room, four measurements in a row gave 21, 22, 23 and 26 reads of 50 (42–52 %), with the same mean RSSI each time (−48.9 to −49.3 dBm). That spread is what chance alone gives for a tag that answers about half the scans (about ±3.5 reads in 50). The two earlier measurements, with Peter in the room, gave 17 and 32 reads with the same signal strength. A person near the antenna may therefore change how often the tag answers, and single measurements should be read with about ±4 reads of uncertainty.

### Result

The tag was read well up to 34 cm (20–64 % of scans), then the read rate fell sharply: 8 % at 34.5 cm and 4–6 % at 35 cm. Beyond that there were only a few stray reads (at most 3 of 50, at 45–60 cm), and none at 40 cm or from 70 to 100 cm.

Compared with series 1, the antenna facing up gave a slightly stronger signal at 10–20 cm, but a range of about 34 cm instead of about 110 cm. The patch antenna sends most of its signal out from its face, so a tag on the floor beside it is mostly outside its beam.

## Plots

`plot.py` draws `plots/read-rate.pdf` and `plots/rssi.pdf` (and PNG copies) from `results.csv`. Lines join the median at each distance, and dots show every measurement, so the repeats at 34 and 35 cm appear as two dots. A box plot is drawn where a distance was measured three or more times (15 cm, six times): the box spans the middle half of the readings, the line inside is the median and the whiskers reach the lowest and highest reading. Run it again after adding measurements: `python3 plot.py` (needs matplotlib).
