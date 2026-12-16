# Field test, 14–15 December 2026

This summary transcribes the driver's observations, the inventory and map displays, and selected device records. Times are CET. The driver reported actions to the nearest minute. Packet times below are truncated to whole seconds. A fix time is the timestamp of the position saved with the event. The event does not retain the exact time of the last RFID reply.

The Pi reported build `b3720f9`. Its edge code matches the implementation described at `1d04064`.

## Drop-off

The photograph shows the boot before departure. Other tags were in the front. At 20:55 the display listed RPI Box and PI Box 2 as present. While the Pi was offline, the driver reported leaving Box 1 at about 21:11 and departing with Box 2 at about 21:16. The driver recalled renaming one box. Neither the displayed names nor the digits in the tag identifiers establish which tag was physically attached to Box 1.

| Device packet | Tag | Removal time | Fix time | Comparison |
| --- | --- | --- | --- | --- |
| 4206 | Ending E45C | 21:00:55 | 20:57:55 | Corresponds to the RPI Box marker near the start |
| 4304 | Raspberry2 | 21:16:42 | 21:10:56 | Position and timing consistent with the stop, physical assignment unknown |

The later inventory snapshot (packet 4530) contained only Raspberry1.

The two fixes were approximately 1,663 m apart. The fix in packet 4304 lay within 2.3 m of the vehicle fixes bracketing the reported drop-off. These are comparisons between device positions. No surveyed reference was available. At 22:00 RPI Box was displayed as missing and PI Box 2 as present. The expanded marker displayed 21:00. The [cropped marker](box-marker.jpg) preserves the label and time from the 22:03 phone screenshot. The surrounding street map, addresses and raw coordinates are omitted.

## Upload observations

At 21:33 the hotspot listed the Pi. The dashboard still showed it offline at 21:51. The upload log showed timeouts through 21:52. After the Pi restarted, packet 4533 at 21:54:38 reported 375 pending packets. All packets through 4709 were subsequently marked sent on the Pi. An acknowledgement means the uploader accepted a successful server response. A subsequent [server export](../field-checks/README.md) contained every counter from 4158 to 4532 exactly once, including the two removals.

Name resolution errors were logged between 22:16 and 22:24. At 22:37 the sync service was recreated with the configured DNS servers. The following measurements concern a controlled switch with both networks in range. The last existing packet on joining the hotspot was 4743.

| Observation | Device counters | Acknowledged |
| --- | --- | --- |
| 22:41:20, still on hotspot | 4744–4767 | 20 of 24 |
| 22:41:26, return to home Wi-Fi complete | — | — |
| 22:41:38, on home Wi-Fi | 4744–4767, 4768–4771 and 4772–4775 | 24 of 24, 4 of 4 and 4 of 4 |

The uploader ran throughout. At 22:41:38 the device had no unsent rows through 4772 and all four records from 4772 through 4775 were marked sent. Counters 4768–4771 fell between samples during the return switch. We cannot assign these four packets or the last four acknowledgements from the first group to a particular network.

## Later gap

GPS packet 4880 at 22:47:11 and packet 4881 at 00:03:49 on 15 December bracket a recording gap. The driver's observation at 23:25 that only the water bottle was absent cannot be scored against an inventory. NetworkManager recorded loss of the hotspot at 23:58:41 and activation of home Wi-Fi at 23:58:59. At 00:03 Docker listed neither application container. After manual restoration at 00:03:47 the saved database was reused and packet 4880 was acknowledged. The reason for the gap is unknown.
