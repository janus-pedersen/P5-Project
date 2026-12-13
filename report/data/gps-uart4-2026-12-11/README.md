# GPS serial connection checks on 11 December 2026

These are the two original summaries captured on the Pi after the GPS data lines were moved to UART4. The recorder listened for 30 seconds on /dev/ttyAMA4 at 9600 baud, then polled UBX-MON-HW four times. The recorded time is the time the summary was generated after polling. The checks finished at 18:53:56 and 19:00:08.

The recorder took the most common GGA fix quality and the median count of satellites used. Both runs reported fix quality 0 and a median of zero satellites used. The summaries preserve aggregates only. The presence of error fields from GST and hardware statistics from UBX-MON-HW verifies reception of both message types. The error values during these checks provide no meaningful positioning accuracy estimate.

The [drive comparison](../gps-comparison-2026-12-11/) contains the reduced road measurements. The two checks here contain no route coordinates.
