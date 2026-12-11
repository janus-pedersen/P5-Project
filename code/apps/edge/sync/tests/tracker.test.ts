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
const metresNorth = (packet: Fix) => (packet.coordinates.latitude - 56) / METRE;
const every = (from: number, to: number, step: number) =>
    Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, n) => from + n * step);

function setup(lastFix?: Fix, inVan?: { epc: string; rssi: number }[]) {
    const save = mock.fn();
    const tracker = new Tracker(save, lastFix, inVan);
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

test('saves where the van stopped, and does not follow the GPS wandering a few metres while parked', () => {
    const { tracker, saved } = setup();
    tracker.add(drive(0));
    tracker.add(drive(5));
    tracker.add(gps(8, 56 + 80 * METRE)); // stopped here
    for (const seconds of every(9, 3600, 1)) tracker.add({ ...gps(seconds, 56 + (80 + 4 * Math.sin(seconds / 20)) * METRE), speed: 0.2 });
    const packets = saved('GPS_UPDATE');
    assert.deepEqual(packets.slice(0, 3).map(packet => packet.timestamp), [at(0), at(5), at(8)]);
    // The average settles where the van stands, so it is corrected only in the first minutes, and never by much
    assert.ok(packets.every(packet => Date.parse(packet.timestamp) < Date.parse(at(300))));
    for (const packet of packets.slice(3)) assert.ok(Math.abs(metresNorth(packet) - 80) < 4);
    assert.ok(Math.abs(metresNorth(packets.at(-1)) - 80) < 1.5);
});

test('moves the parking spot to where the van came to rest, after rolling on below walking pace', () => {
    const { tracker, saved } = setup();
    tracker.add(drive(0));
    tracker.add({ ...gps(6, 56 + 80 * METRE), speed: 0.9 }); // below 1 m/s, but still rolling
    for (const seconds of every(7, 12, 1)) tracker.add({ ...gps(seconds, 56 + (80 + (seconds - 6) * 0.8) * METRE), speed: 0.8 });
    for (const seconds of every(13, 40, 1)) tracker.add({ ...gps(seconds, 56 + (85 + (seconds % 2 ? 1 : -1)) * METRE), speed: 0.1 });
    const spots = saved('GPS_UPDATE').slice(2);
    assert.ok(Math.abs(metresNorth(spots.at(-1)) - 85) < 1);
    assert.ok(spots.length <= 3);
});

test('moves the parking spot when the van backs into it', () => {
    const { tracker, saved } = setup();
    tracker.add(drive(0));
    tracker.add(gps(6, 56 + 80 * METRE)); // stopped in the road
    for (const seconds of every(7, 14, 1)) tracker.add({ ...gps(seconds, 56 + (80 - (seconds - 6) * 1.5) * METRE), speed: 1.5 });
    for (const seconds of every(15, 30, 1)) tracker.add(gps(seconds, 56 + 68 * METRE));
    const packets = saved('GPS_UPDATE');
    assert.equal(packets.length, 3);
    assert.ok(Math.abs(metresNorth(packets[2]) - 68) < 1);
    assert.equal(packets[2].speed, 0);
});

test('counts imprecise fixes little in the parking spot', () => {
    const { tracker, saved } = setup();
    tracker.add(drive(0));
    tracker.add({ ...gps(6, 56 + 80 * METRE), accuracy: 30 }); // a cold start, 10 metres off
    for (const seconds of every(7, 12, 1)) tracker.add({ ...gps(seconds, 56 + 80 * METRE), accuracy: 30 });
    for (const seconds of every(13, 30, 1)) tracker.add({ ...gps(seconds, 56 + 70 * METRE), accuracy: 3 });
    const spot = saved('GPS_UPDATE').at(-1);
    assert.ok(Math.abs(metresNorth(spot) - 70) < 1);
    assert.equal(spot.accuracy, 3);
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

test('adds a tag still read after 10 seconds, and removes it 3 minutes after the van drove away', () => {
    const { tracker, saved } = setup();
    tracker.add(gps(0));
    tracker.add(rfid(1));
    tracker.add(rfid(5));
    assert.equal(saved('RFID_TAG_EVENT').length, 0);
    tracker.add(rfid(11));
    for (const seconds of every(20, 400, 10)) tracker.add(drive(seconds));

    const events = saved('RFID_TAG_EVENT');
    assert.deepEqual(
        events.map(packet => [packet.event, packet.timestamp]),
        [
            ['ADDED', at(11)],
            ['REMOVED', at(200)]
        ]
    );
    assert.deepEqual(events[0].tag, { epc: 'E200001', rssi: -50 });
});

test('does not add a tag read only for a moment, like one passing by the van', () => {
    const { tracker, saved } = setup();
    tracker.add(gps(0));
    for (const seconds of [1, 1.2, 1.4, 2]) tracker.add(rfid(seconds, 'PASSING'));
    for (const seconds of every(10, 120, 10)) tracker.add(gps(seconds));
    assert.equal(saved('RFID_TAG_EVENT').length, 0);
});

test('keeps a tag that is not read while the van is parked', () => {
    const { tracker, saved } = setup();
    tracker.add(gps(0));
    tracker.add(rfid(1));
    tracker.add(rfid(11));
    for (const seconds of every(20, 3600, 20)) tracker.add(gps(seconds));
    assert.deepEqual(
        saved('RFID_TAG_EVENT').map(packet => packet.event),
        ['ADDED']
    );
});

test('keeps a tag in the van that is missed for two minutes while driving', () => {
    const { tracker, saved } = setup();
    tracker.add(gps(0));
    for (const seconds of every(0, 600, 5)) {
        tracker.add(drive(seconds));
        if (seconds < 100 || seconds > 220) tracker.add(rfid(seconds));
    }
    assert.deepEqual(
        saved('RFID_TAG_EVENT').map(packet => packet.event),
        ['ADDED']
    );
});

test('removes a tool taken out while the van was off 2 minutes after the start, before driving', () => {
    const lastFix = { timestamp: at(-3600), coordinates: { latitude: 56, longitude: 10 } };
    const { tracker, saved } = setup(lastFix, [
        { epc: 'STILL_HERE', rssi: -50 },
        { epc: 'LATE', rssi: -50 },
        { epc: 'TAKEN', rssi: -60 }
    ]);
    for (const seconds of every(0, 600, 5)) {
        tracker.add(gps(seconds));
        tracker.add(rfid(seconds, 'STILL_HERE'));
        if (seconds === 100) tracker.add(rfid(seconds, 'LATE'));
    }

    const events = saved('RFID_TAG_EVENT');
    assert.deepEqual(
        events.map(packet => [packet.event, packet.tag.epc, packet.timestamp]),
        [['REMOVED', 'TAKEN', at(120)]]
    );
    assert.deepEqual(events[0].gps, lastFix);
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
    tracker.add(rfid(11));
    tracker.add(gps(12, 56 + 5 * METRE)); // not saved, as it is close to the last saved position
    tracker.add(rfid(13, 'E200002'));
    tracker.add(rfid(23, 'E200002'));

    const [first, second] = saved('RFID_TAG_EVENT');
    assert.deepEqual(first.gps, lastFix);
    assert.equal(second.gps.timestamp, at(12));
});

test('skips tag events until the first position', () => {
    const { tracker, saved } = setup();
    tracker.add(rfid(1));
    tracker.add(rfid(11));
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
    for (const seconds of [1, 11]) tracker.add(rfid(seconds, 'LEFT'));
    for (const seconds of every(20, 400, 5)) {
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
