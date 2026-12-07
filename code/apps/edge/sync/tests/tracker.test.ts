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

function setup(lastFix?: Fix, inVan?: { epc: string; rssi: number }[]) {
    const save = mock.fn();
    const tracker = new Tracker(save, lastFix, inVan);
    const saved = (type: string) => save.mock.calls.map(call => call.arguments[0]).filter(packet => packet.type === type);
    return { tracker, saved };
}

test('saves a position every 10 seconds, but only after moving 20 metres', () => {
    const { tracker, saved } = setup();
    tracker.add(gps(0));
    tracker.add(gps(1, 56 + 30 * METRE)); // too soon
    tracker.add(gps(10, 56 + 10 * METRE)); // too close
    tracker.add(gps(11, 56 + 25 * METRE));
    assert.deepEqual(
        saved('GPS_UPDATE').map(packet => packet.timestamp),
        [at(0), at(11)]
    );
    assert.deepEqual(saved('GPS_UPDATE')[0], {
        type: 'GPS_UPDATE',
        timestamp: at(0),
        coordinates: { latitude: 56, longitude: 10 },
        accuracy: undefined,
        speed: 0,
        heading: undefined
    });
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

test('does not add the tags from before a restart again, but removes them if they are gone', () => {
    const lastFix = { timestamp: at(-3600), coordinates: { latitude: 56, longitude: 10 } };
    const { tracker, saved } = setup(lastFix, [
        { epc: 'STILL_HERE', rssi: -50 },
        { epc: 'GONE', rssi: -60 }
    ]);
    for (const seconds of every(0, 400, 5)) {
        tracker.add(drive(seconds));
        tracker.add(rfid(seconds, 'STILL_HERE'));
    }

    const events = saved('RFID_TAG_EVENT');
    assert.deepEqual(
        events.map(packet => [packet.event, packet.tag.epc]),
        [['REMOVED', 'GONE']]
    );
    assert.deepEqual(events[0].gps, lastFix);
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
