"""Reduce the private 12–13 December GPS and status exports for the report."""
import csv
import json
from pathlib import Path
from sys import argv

from prepare import HERE, Road, clock, parse, save

# The preceding and following fixes project onto opposite endpoints.
# Counter ranges identify the four traversals without a lateral distance cutoff.
PASSES = [
    (2481, 2499, '12S'),
    (2971, 2988, '12N'),
    (3269, 3287, '13S'),
    (3368, 3386, '13N'),
]


def read(path, kind):
    rows = sorted(map(parse, json.loads(Path(path).read_text())), key=lambda p: p['counter'])
    assert all(p['type'] == kind for p in rows)
    assert len({p['counter'] for p in rows}) == len(rows)
    return rows


def reduce_followup(road, gps, status):
    with (HERE / 'positions.csv').open() as f:
        baseline = {int(r['counter']): r['recorded'] for r in csv.DictReader(f)}
    overlap = [p for p in gps if p['counter'] in baseline]
    assert overlap and all(clock(p['time']) == baseline[p['counter']] for p in overlap)
    new = [p for p in gps if p['counter'] > max(baseline)]
    assert all('2026-12-12' <= clock(p['time']) < '2026-12-14' for p in new)
    assert status[0]['counter'] < new[0]['counter'] < new[-1]['counter'] < status[-1]['counter']
    offsets = {}
    for start, end, label in PASSES:
        crossing = [p for p in new if start <= p['counter'] <= end]
        assert (crossing[0]['counter'], crossing[-1]['counter']) == (start, end)
        south = label.endswith('S')
        ends = [road.distance(p['coordinates'])[1] for p in (crossing[0], crossing[-1])]
        assert ends == ([0, road.length] if south else [road.length, 0])
        for p in crossing[1:-1]:
            gap, along = road.distance(p['coordinates'])
            assert 0.001 < along < road.length - 0.001
            assert (90 < p['heading'] < 270) == south
            offsets[p['counter']] = (label, round(along, 4), round(gap, 4))
    records = []
    for p in new:
        label, along, gap = offsets.get(p['counter'], ('', None, None))
        records.append((label, p['counter'], clock(p['time']), clock(p['received']),
                        p.get('accuracy'), along, gap))
    save('followup.csv', 'pass counter recorded received estimate_m along_m distance_m', records)
    save('followup-status.csv', 'counter recorded sync sensors gps', [
        (p['counter'], clock(p['time']), p['firmware'][:7], (p['sensor'] or '')[:7], p['gps'])
        for p in status])
    print(len(overlap), 'overlapping records excluded,', len(new), 'new records,', len(offsets), 'on section')


if __name__ == '__main__':
    if len(argv) != 4:
        raise SystemExit('Usage: followup.py route.json GPS_UPDATE.json DEVICE_STATUS.json')
    reduce_followup(Road(json.loads(Path(argv[1]).read_text())['centre']),
                    read(argv[2], 'GPS_UPDATE'), read(argv[3], 'DEVICE_STATUS'))
