"""Scans the R200 RFID reader N times and prints one CSV line per tag.

Each scan sends the R200 single-poll command (aa 00 22 00 00 22 dd) and collects
the answers for 200 ms. Run on the Pi with the sensors container stopped.
Output: time_utc,label,scans,scans_answered,epc,reads,best_rssi_dbm,mean_rssi_dbm
"""
import os, sys, termios, time, select, datetime, statistics

label = sys.argv[1] if len(sys.argv) > 1 else ''
SCANS = 50
fd = os.open('/dev/ttyUSB0', os.O_RDWR | os.O_NOCTTY)
a = termios.tcgetattr(fd); a[4] = a[5] = termios.B115200
a[0] = a[1] = a[3] = 0; a[2] = termios.CS8 | termios.CREAD | termios.CLOCAL
termios.tcsetattr(fd, termios.TCSANOW, a); termios.tcflush(fd, termios.TCIOFLUSH)

started = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
seen, answered = {}, 0
for _ in range(SCANS):
    os.write(fd, bytes.fromhex('aa0022000022dd'))
    end, buf = time.time() + 0.2, b''
    while time.time() < end:
        if select.select([fd], [], [], 0.05)[0]: buf += os.read(fd, 4096)
    h = buf.hex(); answered += 'aa' in h
    i = h.find('aa02220011')  # a tag answer: aa 02 22 00 11 | RSSI | PC(2) | EPC(12) | CRC(2) | checksum | dd
    while i >= 0:
        rssi = int(h[i+10:i+12], 16) - 256; epc = h[i+16:i+40].upper()
        seen.setdefault(epc, []).append(rssi); i = h.find('aa02220011', i + 1)
if not seen: print(f'{started},{label},{SCANS},{answered},,0,,')
for epc, r in seen.items():
    print(f'{started},{label},{SCANS},{answered},{epc},{len(r)},{max(r)},{statistics.mean(r):.1f}')
