import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { NewPacket } from '../src/db/schema';
import { type Fix, Tracker } from '../src/tracker';

const START = Date.parse('2026-12-04T10:00:00Z');
const at = (seconds: number) => new Date(START + seconds * 1000).toISOString();
const secondsOf = (packet: { timestamp: string }) => (Date.parse(packet.timestamp) - START) / 1000;
const METRE = 1 / 111_000; // in degrees of latitude

/** A position this many metres north of the start. */
const gps = (seconds: number, metres = 0, speed = 0, heading?: number) =>
    ({ type: 'GPS', timestamp: at(seconds), latitude: 56 + metres * METRE, longitude: 10, speed, heading }) as const;
const drive = (seconds: number) => gps(seconds, seconds * 15, 15);
const rfid = (seconds: number, epc = 'DRILL') => ({ type: 'RFID', timestamp: at(seconds), epc, rssi: -50 }) as const;
const every = (from: number, to: number, step: number) =>
    Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, n) => from + n * step);

function setup(lastFix?: Fix, inVan?: { epc: string; rssi: number }[]) {
    const packets: NewPacket[] = [];
    const tracker = new Tracker(packet => packets.push(packet), lastFix, inVan);
    const tagEvents = () => packets.filter(packet => packet.type === 'RFID_TAG_EVENT');
    return {
        tracker,
        packets,
        tagEvents,
        /** The saved positions as [seconds, metres north]. */
        positions: () =>
            packets
                .filter(packet => packet.type === 'GPS_UPDATE')
                .map(packet => [secondsOf(packet), Math.round((packet.coordinates.latitude - 56) / METRE)]),
        /** The tag events as [event, tag, seconds]. */
        events: () => tagEvents().map(packet => [packet.event, packet.tag.epc, secondsOf(packet)])
    };
}

test('saves a position every 5 seconds while driving, but only after moving 20 metres', () => {
    const { tracker, packets, positions } = setup();
    tracker.add(gps(0, 0, 5, 90));
    tracker.add(gps(1, 30, 5, 90)); // too soon
    tracker.add(gps(5, 10, 5, 90)); // too close
    tracker.add(gps(6, 25, 5, 90));
    assert.deepEqual(positions(), [[0, 0], [6, 25]]);
    assert.deepEqual(packets[0], {
        type: 'GPS_UPDATE',
        timestamp: at(0),
        coordinates: { latitude: 56, longitude: 10 },
        accuracy: undefined,
        speed: 5,
        heading: 90
    });
});

test('saves a position at every turn, so the map can follow the road', () => {
    const { tracker, positions } = setup();
    tracker.add(gps(0, 0, 8, 0));
    tracker.add(gps(1, 8, 8, 0));
    tracker.add(gps(2, 16, 8, 30)); // turned 30 degrees, 16 metres on
    tracker.add(gps(3, 24, 8, 35)); // still turning, but only 8 metres on
    assert.deepEqual(positions(), [[0, 0], [2, 16]]);
});

test('saves where the van stopped, and does not follow the GPS wandering while parked', () => {
    const { tracker, positions } = setup();
    tracker.add(drive(0));
    tracker.add(drive(5));
    tracker.add(gps(8, 80)); // stopped here
    for (const seconds of every(9, 3600, 1)) tracker.add(gps(seconds, seconds % 2 ? 81.5 : 78.5));
    assert.deepEqual(positions(), [[0, 0], [5, 75], [8, 80]]);
});

test('moves the parking spot when the van backs into it', () => {
    const { tracker, positions } = setup();
    tracker.add(drive(0));
    tracker.add(gps(6, 80)); // stopped in the road
    for (const seconds of every(7, 14, 1)) tracker.add(gps(seconds, 80 - (seconds - 6) * 1.5, 1.5));
    for (const seconds of every(15, 30, 1)) tracker.add(gps(seconds, 68));
    assert.deepEqual(positions(), [[0, 0], [6, 80], [15, 68]]);
});

test('saves nothing after a stop until the van is 40 metres away', () => {
    const { tracker, positions } = setup();
    tracker.add(gps(0)); // stopped here
    tracker.add(gps(60, 20, 5));
    tracker.add(gps(66, 35, 5));
    tracker.add(gps(68, 45, 5));
    assert.deepEqual(positions(), [[0, 0], [68, 45]]);
});

test('adds a tag still read after 10 seconds, and removes it 3 minutes after the van drove away', () => {
    const { tracker, events, tagEvents } = setup();
    tracker.add(gps(0));
    for (const seconds of [1, 5, 11]) tracker.add(rfid(seconds));
    for (const seconds of every(20, 400, 10)) tracker.add(drive(seconds));
    assert.deepEqual(events(), [['ADDED', 'DRILL', 11], ['REMOVED', 'DRILL', 200]]);
    assert.deepEqual(tagEvents()[0].tag, { epc: 'DRILL', rssi: -50 });
});

test('does not add a tag read only for a moment, like one passing by the van', () => {
    const { tracker, events } = setup();
    tracker.add(gps(0));
    for (const seconds of [1, 1.2, 1.4, 2]) tracker.add(rfid(seconds));
    for (const seconds of every(10, 120, 10)) tracker.add(gps(seconds));
    tracker.add(rfid(121)); // passes by again, which counts as a new first read
    assert.deepEqual(events(), []);
});

test('keeps a tag that is not read while the van is parked', () => {
    const { tracker, events } = setup();
    tracker.add(gps(0));
    for (const seconds of [1, 11]) tracker.add(rfid(seconds));
    for (const seconds of every(20, 3600, 20)) tracker.add(gps(seconds));
    assert.deepEqual(events(), [['ADDED', 'DRILL', 11]]);
});

test('keeps a tag in the van that is missed for two minutes while driving', () => {
    const { tracker, events } = setup();
    for (const seconds of every(0, 600, 5)) {
        tracker.add(drive(seconds));
        if (seconds < 100 || seconds > 220) tracker.add(rfid(seconds));
    }
    assert.deepEqual(events(), [['ADDED', 'DRILL', 10]]);
});

test('removes a tool taken out while the van was off 2 minutes after the start, before driving', () => {
    const lastFix = { timestamp: at(-3600), coordinates: { latitude: 56, longitude: 10 } };
    const inVan = ['STILL_HERE', 'LATE', 'TAKEN'].map(epc => ({ epc, rssi: -50 }));
    const { tracker, events, tagEvents } = setup(lastFix, inVan);
    for (const seconds of every(0, 600, 5)) {
        tracker.add(gps(seconds));
        tracker.add(rfid(seconds, 'STILL_HERE'));
        if (seconds === 100) tracker.add(rfid(seconds, 'LATE'));
    }
    assert.deepEqual(events(), [['REMOVED', 'TAKEN', 120]]);
    assert.deepEqual(tagEvents()[0].gps, lastFix);
});

test('skips tag events until the first position', () => {
    const { tracker, events } = setup();
    for (const seconds of [1, 11]) tracker.add(rfid(seconds));
    assert.deepEqual(events(), []);
});

test('saves a snapshot of the tags after a minute, and then every hour', () => {
    const { tracker, packets } = setup();
    tracker.add(rfid(0));
    tracker.add(rfid(2, 'READ_ONCE'));
    for (const seconds of every(30, 3660, 30)) tracker.add(rfid(seconds));
    const tags = [{ epc: 'DRILL', rssi: -50 }];
    assert.deepEqual(packets, [
        { type: 'RFID_TAG_SNAPSHOT', timestamp: at(60), tags },
        { type: 'RFID_TAG_SNAPSHOT', timestamp: at(3660), tags }
    ]);
});

test('gives a tool left behind the position where it was last seen', () => {
    const { tracker, events, tagEvents } = setup();
    tracker.add(gps(0));
    for (const seconds of [1, 11]) tracker.add(rfid(seconds, 'LEFT'));
    for (const seconds of every(20, 400, 5)) {
        tracker.add(drive(seconds));
        tracker.add(rfid(seconds, 'IN_VAN'));
    }
    assert.deepEqual(events(), [['ADDED', 'LEFT', 11], ['ADDED', 'IN_VAN', 30], ['REMOVED', 'LEFT', 195]]);
    assert.deepEqual(tagEvents()[2].gps.coordinates, { latitude: 56, longitude: 10 });
});
