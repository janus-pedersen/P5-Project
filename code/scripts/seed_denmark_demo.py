#!/usr/bin/env python3
"""Add reproducible demo fleet data to the local Wrangler D1 database only."""
import json
import math
import sqlite3
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
STATE = ROOT / 'apps/server/.wrangler/state/v3/d1/miniflare-D1DatabaseObject'
ROUTES = Path(__file__).with_name('demo-denmark-routes.json')
NAMESPACE = uuid.UUID('c7d58568-e55f-40c3-a0a8-62731e4104f2')
TOOLS = [
    ('Impact driver', 'Cordless impact driver'), ('Rotary hammer', 'Battery-powered masonry drill'), ('Laser level', 'Self-levelling cross-line laser'),
    ('Circular saw', 'Cordless circular saw'), ('Multimeter', 'Digital electrical multimeter'), ('Cable crimper', 'Insulated terminal crimping tool'),
    ('Angle grinder', '125 mm cordless angle grinder'), ('Pipe cutter', 'Adjustable copper pipe cutter'), ('Inspection camera', 'Flexible inspection camera'),
    ('Cordless jigsaw', 'Battery-powered jigsaw'), ('Torque wrench', 'Adjustable torque wrench'), ('Stud finder', 'Wall and cable detector'),
    ('Reciprocating saw', 'Cordless reciprocating saw'), ('Pressure tester', 'Pipework pressure test kit'), ('Heat gun', 'Variable-temperature heat gun'),
    ('Planer', 'Cordless wood planer'), ('Cable reel', 'Outdoor extension cable reel'), ('Thermal camera', 'Handheld thermal imaging camera'),
    ('Drain auger', 'Manual drain cleaning auger'), ('Rivet gun', 'Cordless blind rivet tool'), ('Clamp meter', 'AC/DC clamp meter'),
    ('SDS drill', 'SDS-plus rotary hammer drill'), ('Tile cutter', 'Manual tile cutter'), ('Moisture meter', 'Building materials moisture meter'),
    ('Impact wrench', 'Cordless impact wrench'), ('Soldering kit', 'Portable soldering iron kit'), ('Voltage tester', 'Two-pole voltage tester'),
    ('Belt sander', 'Compact belt sander'), ('Vacuum pump', 'Refrigeration service vacuum pump'), ('Leak detector', 'Electronic gas leak detector'),
    ('Oscillating multitool', 'Cordless oscillating multitool'), ('Staple gun', 'Cordless heavy-duty stapler'), ('Measuring wheel', 'Distance measuring wheel')
]


def ident(key):
    return str(uuid.uuid5(NAMESPACE, key))


def utc(value):
    return value.isoformat(timespec='milliseconds').replace('+00:00', 'Z')


def distance(a, b):
    lat = math.radians((a[1] + b[1]) / 2)
    return math.hypot(math.radians(b[0] - a[0]) * math.cos(lat), math.radians(b[1] - a[1])) * 6371008.8


def sample_route(coordinates, interval=50):
    points = [coordinates[0]]
    remaining = interval
    for a, b in zip(coordinates, coordinates[1:]):
        length = distance(a, b)
        if length == 0:
            continue
        offset = remaining
        while offset <= length:
            fraction = offset / length
            points.append([a[0] + (b[0] - a[0]) * fraction, a[1] + (b[1] - a[1]) * fraction])
            offset += interval
        remaining = offset - length
    if distance(points[-1], coordinates[-1]) > 1:
        points.append(coordinates[-1])
    return points


def find_database():
    candidates = []
    for path in STATE.glob('*.sqlite'):
        if path.name == 'metadata.sqlite':
            continue
        with sqlite3.connect(f'{path.as_uri()}?mode=ro', uri=True) as db:
            tables = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
            if {'device', 'packet', 'tag', 'tool', 'packet_tag'} <= tables:
                candidates.append(path)
    if len(candidates) != 1:
        raise SystemExit(f'Expected exactly one local D1 database in {STATE}; found {len(candidates)}. Start the server and apply migrations first.')
    return candidates[0]


def main():
    routes = json.loads(ROUTES.read_text())
    if len(routes) * 3 != len(TOOLS):
        raise SystemExit('Expected three tools for each route.')
    db_path = find_database()
    now = datetime.now(timezone.utc)
    created = int(now.timestamp() * 1000)
    with sqlite3.connect(db_path, timeout=30) as db:
        db.execute('PRAGMA foreign_keys = ON')
        for index, (name, description) in enumerate(TOOLS):
            epc = f'E200D00D{index + 1:04X}'
            db.execute('INSERT OR IGNORE INTO tag (epc, createdAt) VALUES (?, ?)', (epc, created))
            db.execute('INSERT OR IGNORE INTO tool (id, name, description, createdAt, epc) VALUES (?, ?, ?, ?, ?)', (ident(f'tool-{index}'), name, description, created, epc))
        for index in range(len(TOOLS), len(TOOLS) + 8):
            db.execute('INSERT OR IGNORE INTO tag (epc, createdAt) VALUES (?, ?)', (f'E200D00D{index + 1:04X}', created))

        for number, route in enumerate(routes):
            cn = f'demo-{route["city"]}-van'
            db.execute('INSERT INTO device (cn, fingerprint) SELECT ?, ? WHERE NOT EXISTS (SELECT 1 FROM device WHERE cn = ?)', (cn, 'local-demo-fingerprint', cn))
            # Each van's three tools belong in it; only fill in tools nobody has assigned yet.
            for j in range(3):
                db.execute('UPDATE tool SET device_cn = ? WHERE id = ? AND device_cn IS NULL', (cn, ident(f'tool-{number * 3 + j}')))
            points = sample_route(route['coordinates'])
            # Keep reruns additive and idempotent rather than shifting existing history.
            if db.execute('SELECT 1 FROM packet WHERE id = ?', (ident(f'{cn}-gps-0'),)).fetchone():
                continue
            end = now - timedelta(minutes=5 + number * 4)
            start = end - timedelta(seconds=12 * (len(points) - 1))
            gps = []
            for i, point in enumerate(points):
                timestamp = start + timedelta(seconds=i * 12)
                fix = {'timestamp': utc(timestamp), 'coordinates': {'latitude': point[1], 'longitude': point[0]}, 'accuracy': 5 + (i + number) % 9, 'speed': 50 / 12}
                packet = {'type': 'GPS_UPDATE', 'counter': i, **fix}
                gps.append(fix)
                db.execute('INSERT INTO packet (id, device_cn, type, timestamp, payload) VALUES (?, ?, ?, ?, ?)', (ident(f'{cn}-gps-{i}'), cn, 'GPS_UPDATE', int(timestamp.timestamp() * 1000), json.dumps(packet)))
            epcs = [f'E200D00D{number * 3 + j + 1:04X}' for j in range(3)]
            for j, epc in enumerate(epcs):
                for event_name, event, index in [('added', 'ADDED', 2 + j), ('removed', 'REMOVED', len(points) // 2 + j), *([('returned', 'ADDED', len(points) - 5 + j)] if j != 2 else [])]:
                    fix = gps[index]
                    when = datetime.fromisoformat(fix['timestamp'].replace('Z', '+00:00')) + timedelta(seconds=3)
                    packet_id = ident(f'{cn}-{epc}-{event_name}')
                    payload = {'type': 'RFID_TAG_EVENT', 'counter': len(points) + j, 'timestamp': utc(when), 'tag': {'epc': epc, 'rssi': -48 - j * 6}, 'event': event, 'gps': fix}
                    db.execute('INSERT INTO packet (id, device_cn, type, timestamp, payload) VALUES (?, ?, ?, ?, ?)', (packet_id, cn, 'RFID_TAG_EVENT', int(when.timestamp() * 1000), json.dumps(payload)))
                    db.execute('INSERT INTO packet_tag (epc, packet_id) VALUES (?, ?)', (epc, packet_id))
            print(f'{cn}: {len(points)} GPS fixes across {route["distance"] / 1000:.1f} km, 3 tools')
    print(f'Demo seed complete for {db_path}. Existing records were preserved.')


if __name__ == '__main__':
    main()
