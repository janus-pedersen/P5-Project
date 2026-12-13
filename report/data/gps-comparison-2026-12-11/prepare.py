"""Reduce two private D1 query exports to position-free timing and offset data."""
from pathlib import Path
import math
import csv
import json
from datetime import datetime, timezone, timedelta
from sys import argv

HERE = Path(__file__).resolve().parent
SCALE = 6371000 * math.pi / 180


class Road:
    """Project fixes onto a southbound polyline, with distances in metres."""

    def __init__(self, centre):
        self.lat, self.lon = centre[0]
        self.scale_x = SCALE * math.cos(math.radians(sum(p[0] for p in centre) / len(centre)))
        self.line = [self.local_xy(*point) for point in reversed(centre)]
        self.length = sum(math.dist(a, b) for a, b in zip(self.line, self.line[1:]))

    def local_xy(self, lat, lon):
        return ((lon - self.lon) * self.scale_x, (lat - self.lat) * SCALE)

    def distance(self, position):
        x, y = self.local_xy(position['latitude'], position['longitude'])
        best = (math.inf, 0)
        travelled = 0
        for (a, b), (u, v) in zip(self.line, self.line[1:]):
            dx, dy = u - a, v - b
            length = math.hypot(dx, dy)
            if not length:
                continue
            t = ((x - a)*dx + (y - b)*dy) / length**2
            t = min(1, max(0, t))
            gap = math.hypot(x - a - t*dx, y - b - t*dy)
            best = min(best, (gap, travelled + t*length))
            travelled += length
        return best


def clock(ms):
    return datetime.fromtimestamp(ms / 1000, timezone(timedelta(hours=1))).isoformat(timespec='milliseconds')


def parse(row):
    # The D1 schema stores an encoded string inside a JSON column.
    if 'payload' not in row:
        return row
    packet = row['payload']
    for _ in range(2):
        if isinstance(packet, str):
            packet = json.loads(packet)
    return dict(packet, time=row['timestamp'], received=row['recieved'],
                sensor=(packet.get('sensors') or {}).get('firmware'),
                gps=(packet.get('sensors') or {}).get('gps'))


def reduce_export(road, period, path, start, end, entry, exit_time):
    rows = sorted(map(parse, json.loads(Path(path).read_text())), key=lambda p: p['counter'])
    fixes = [p for p in rows if p['type'] == 'GPS_UPDATE' and f'2026-12-11T{start}' <= clock(p['time']) < f'2026-12-11T{end}']
    assert len({p['counter'] for p in fixes}) == len(fixes) == len({p['time'] for p in fixes})
    status = [p for p in rows if p['type'] == 'DEVICE_STATUS']
    low = max(p['counter'] for p in status if p['counter'] < fixes[0]['counter'])
    high = min(p['counter'] for p in status if p['counter'] > fixes[-1]['counter'])
    checks = [(period, p['counter'], clock(p['time']), p['firmware'][:7], (p['sensor'] or '')[:7],
               p.get('gps')) for p in status if low <= p['counter'] <= high]
    assert len(set(c[3:5] for c in checks)) == 1
    selected = []
    for p in fixes:
        offset, along = road.distance(p['coordinates'])
        # Select the southbound crossing by time and direction, without an offset cutoff.
        in_pass = entry <= clock(p['time'])[11:19] < exit_time
        interior = 0.001 < along < road.length - 0.001
        use = in_pass and interior and p.get('heading') is not None and 90 < p['heading'] < 270
        selected.append((period, p['counter'], clock(p['time']), clock(p['received']), p.get('accuracy'),
                         round(along, 4) if use else None, round(offset, 4) if use else None))
    return selected, checks


def save(name, titles, data):
    with (HERE / name).open('w', newline='') as f:
        out = csv.writer(f, lineterminator='\n')
        out.writerow(titles.split())
        out.writerows(data)


def other_passes(road, route):
    for name, series, southbound in [
        ('11 December return', 'tonight', False),
        ('8 December original patch', 'dec8', True),
    ]:
        for fix in route[series]:
            heading = fix['hd']
            if heading is None or (90 < heading < 270) != southbound:
                continue
            gap, along = road.distance({'latitude': fix['lat'], 'longitude': fix['lon']})
            if 0.001 < along < road.length - 0.001:
                yield name, round(along, 4), round(gap, 4)


if __name__ == '__main__':
    if len(argv) != 4:
        raise SystemExit('Usage: prepare.py route.json night.json evening.json')
    route = json.loads(Path(argv[1]).read_text())
    road = Road(route['centre'])
    night, status1 = reduce_export(road, 'night', argv[2], '00:10:00', '00:35:00', '00:18:00', '00:20:00')
    evening, status2 = reduce_export(road, 'evening', argv[3], '20:00:00', '21:00:00', '20:03:00', '20:06:00')
    save('other-passes.csv', 'pass along_m distance_m', other_passes(road, route))
    save('positions.csv', 'period counter recorded received estimate_m along_m distance_m', night + evening)
    save('versions.csv', 'period counter recorded sync sensors gps', status1 + status2)
    print('Reference length (m)', round(road.length, 1))
