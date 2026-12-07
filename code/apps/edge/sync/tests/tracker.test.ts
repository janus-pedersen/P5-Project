import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { type Fix, Tracker } from '../src/tracker';

const START = Date.parse('2026-12-04T10:00:00Z');
const at = (seconds: number) => new Date(START + seconds * 1000).toISOString();
const gps = (seconds: number, latitude = 56, longitude = 10) =>
    ({ type: 'GPS', timestamp: at(seconds), latitude, longitude, speed: 0 }) as const;
const rfid = (seconds: number, epc = 'E200001') => ({ type: 'RFID', timestamp: at(seconds), epc, rssi: -50 }) as const;
const METRE = 1 / 111_000; // in degrees of latitude
const drive = (seconds: number) => ({ ...gps(seconds, 56 + seconds * 15 * METRE), speed: 15 });
const every = (from: number, to: number, step: number) =>
    Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, n) => from + n * step);

function setup(lastFix?: Fix) {
    const save = mock.fn();
    const tracker = new Tracker(save, lastFix);
    const saved = (type: string) => save.mock.calls.map(call => call.arguments[0]).filter(packet => packet.type === type);
    return { tracker, saved };
}

test('saves a position every 5 seconds while driving, but only after moving 20 metres', () => {
    const { tracker, saved } = setup();
    const moving = (seconds: number, metresNorth: number) => ({ ...gps(seconds, 56 + metresNorth * METRE), speed: 5 });
    tracker.add(moving(0, 0));
    tracker.add(moving(1, 30)); // too soon
    tracker.add(moving(5, 10)); // too close
    tracker.add(moving(6, 25));
    assert.deepEqual(
        saved('GPS_UPDATE').map(packet => packet.timestamp),
        [at(0), at(6)]
    );
    assert.deepEqual(saved('GPS_UPDATE')[0], {
        type: 'GPS_UPDATE',
        timestamp: at(0),
        coordinates: { latitude: 56, longitude: 10 },
        accuracy: undefined,
        speed: 5,
        heading: undefined
    });
});

test('saves a position at every turn, so the map can follow the road', () => {
    const { tracker, saved } = setup();
    const turn = (seconds: number, metresNorth: number, heading: number) => ({ ...gps(seconds, 56 + metresNorth * METRE), speed: 8, heading });
    tracker.add(turn(0, 0, 0));
    tracker.add(turn(1, 8, 0));
    tracker.add(turn(2, 16, 30)); // turned 30 degrees, 16 metres on
    tracker.add(turn(3, 24, 35)); // still turning, but only 8 metres on
    assert.deepEqual(
        saved('GPS_UPDATE').map(packet => packet.timestamp),
        [at(0), at(2)]
    );
});

test('saves where the van stopped once, and ignores the GPS wandering while parked', () => {
    const { tracker, saved } = setup();
    tracker.add(drive(0));
    tracker.add(drive(5));
    tracker.add(gps(8, 56 + 80 * METRE)); // stopped here
    for (const seconds of every(20, 3600, 30)) tracker.add({ ...gps(seconds, 56 + (80 + (seconds % 90) - 45) * METRE), speed: 0.4 });
    assert.deepEqual(
        saved('GPS_UPDATE').map(packet => packet.timestamp),
        [at(0), at(5), at(8)]
    );
});

test('ignores a parked GPS that briefly claims to move a few metres', () => {
    const { tracker, saved } = setup();
    tracker.add(drive(0));
    tracker.add(gps(8, 56 + 80 * METRE)); // stopped here
    tracker.add({ ...gps(20, 56 + 90 * METRE), speed: 6 }); // a wrong speed while parked
    tracker.add(gps(21, 56 + 85 * METRE));
    assert.deepEqual(
        saved('GPS_UPDATE').map(packet => packet.timestamp),
        [at(0), at(8)]
    );
});

test('saves nothing after a stop until the van is 40 metres away', () => {
    const { tracker, saved } = setup();
    tracker.add(drive(0));
    tracker.add(gps(8, 56 + 80 * METRE)); // stopped here
    const away = (seconds: number, metres: number) => ({ ...gps(seconds, 56 + (80 + metres) * METRE), speed: 5 });
    tracker.add(away(60, 20));
    tracker.add(away(66, 35));
    tracker.add(away(68, 45));
    assert.deepEqual(
        saved('GPS_UPDATE').map(packet => packet.timestamp),
        [at(0), at(8), at(68)]
    );
});

test('saves a parked position far from the last one, as the van moved while the GPS was off', () => {
    const { tracker, saved } = setup();
    tracker.add(gps(0));
    tracker.add(gps(600, 56 + 500 * METRE));
    assert.deepEqual(
        saved('GPS_UPDATE').map(packet => packet.timestamp),
        [at(0), at(600)]
    );
});

test('adds a tag after two reads and removes it after a minute without reads', () => {
    const { tracker, saved } = setup();
    tracker.add(gps(0));
    tracker.add(rfid(1));
    assert.equal(saved('RFID_TAG_EVENT').length, 0);
    tracker.add(rfid(2));
    tracker.add(rfid(3));
    tracker.add(gps(62));
    tracker.add(gps(63));

    const events = saved('RFID_TAG_EVENT');
    assert.deepEqual(
        events.map(packet => [packet.event, packet.timestamp]),
        [
            ['ADDED', at(2)],
            ['REMOVED', at(63)]
        ]
    );
    assert.deepEqual(events[0].tag, { epc: 'E200001', rssi: -50 });
});

test('forgets a tag that was read only once', () => {
    const { tracker, saved } = setup();
    tracker.add(gps(0));
    tracker.add(rfid(1));
    tracker.add(gps(70));
    tracker.add(rfid(71));
    assert.equal(saved('RFID_TAG_EVENT').length, 0);
});

test('gives tag events the newest position, also when the GPS has lost its signal', () => {
    const lastFix = { timestamp: at(-3600), coordinates: { latitude: 56, longitude: 10 } };
    const { tracker, saved } = setup(lastFix);
    tracker.add(rfid(1));
    tracker.add(rfid(2));
    tracker.add(gps(3, 56 + 5 * METRE)); // not saved, as it is close to the last saved position
    tracker.add(rfid(4, 'E200002'));
    tracker.add(rfid(5, 'E200002'));

    const [first, second] = saved('RFID_TAG_EVENT');
    assert.deepEqual(first.gps, lastFix);
    assert.equal(second.gps.timestamp, at(3));
});

test('skips tag events until the first position', () => {
    const { tracker, saved } = setup();
    tracker.add(rfid(1));
    tracker.add(rfid(2));
    assert.equal(saved('RFID_TAG_EVENT').length, 0);
});

test('saves a snapshot of the tags after a minute, and then every hour', () => {
    const { tracker, saved } = setup();
    tracker.add(rfid(0));
    tracker.add(rfid(1));
    tracker.add(rfid(2, 'E200002')); // read once
    tracker.add(rfid(60));
    for (let seconds = 90; seconds <= 3660; seconds += 30) tracker.add(rfid(seconds));

    const snapshots = saved('RFID_TAG_SNAPSHOT');
    assert.deepEqual(
        snapshots.map(packet => packet.timestamp),
        [at(60), at(3660)]
    );
    assert.deepEqual(snapshots[0].tags, [{ epc: 'E200001', rssi: -50 }]);
});

test('gives a tool left behind the position where it was last seen', () => {
    const { tracker, saved } = setup();
    tracker.add(gps(0));
    for (const seconds of [1, 2]) tracker.add(rfid(seconds, 'LEFT'));
    for (const seconds of every(10, 100, 5)) {
        tracker.add(drive(seconds));
        tracker.add(rfid(seconds, 'IN_VAN'));
    }

    const removed = saved('RFID_TAG_EVENT').filter(packet => packet.event === 'REMOVED');
    assert.deepEqual(
        removed.map(packet => packet.tag.epc),
        ['LEFT']
    );
    assert.deepEqual(removed[0].gps.coordinates, { latitude: 56, longitude: 10 });
});
