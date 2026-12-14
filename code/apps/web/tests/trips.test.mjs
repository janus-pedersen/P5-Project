import { test } from 'node:test';
import assert from 'node:assert/strict';

const { duringTrip, toolsLeftBehind, tripAt, tripDevice, vanTrips } = await import('../src/lib/trips.ts');
const { routeAtTime } = await import('../src/lib/routePlayback.ts');
const { deviceSince } = await import('../src/lib/timeRange.ts');
const { matchRoute } = await import('../src/lib/mapMatching.ts');
const { lostTools } = await import('../src/components/map/lostTools.ts');

const SECOND = 1000, MINUTE = 60 * SECOND, HOUR = 60 * MINUTE;
/** A spot this many metres east of a fixed point. */
const at = metres => [10 + metres / (111_195 * Math.cos(56 * Math.PI / 180)), 56];
/** A drive as the Pi saves it: a position every 5 seconds, 60 metres apart, and the last one standing still. */
function drive(start, from, to) {
    const steps = Math.round(Math.abs(to - from) / 60);
    return Array.from({ length: steps + 1 }, (_, i) => ({ position: at(from + (to - from) * i / steps), timestamp: start + i * 5 * SECOND, speed: i === steps ? 0 : 12, accuracy: 5 }));
}
const van = points => ({ id: 'van', points });
const lengths = trips => trips.map(trip => Math.round(trip.metres));

// Out 1.2 km at 09:00, home again at 11:00, and out again at 14:00. The Pi saves nothing while the van is parked.
const out = drive(9 * HOUR, 0, 1200), home = drive(11 * HOUR, 1200, 0), again = drive(14 * HOUR, 0, 600);
const day = [...out, ...home, ...again];

test('a van\'s history splits into trips where it was parked', () => {
    const trips = vanTrips(van(day));
    assert.deepEqual(trips.map(trip => trip.startTime), [9 * HOUR, 11 * HOUR, 14 * HOUR]);
    assert.deepEqual(lengths(trips), [1200, 1200, 600]);
    assert.equal(trips[0].endTime, out.at(-1).timestamp);
});

test('a trip ends when the van arrives, not when its parking spot was last made more exact', () => {
    const arrived = out.at(-1).timestamp;
    const refined = [1, 3, 7].map(minutes => ({ position: at(1200 + minutes), timestamp: arrived + minutes * MINUTE, speed: 0 }));
    const [trip] = vanTrips(van([...out, ...refined, ...home]));
    assert.equal(trip.endTime, arrived);
});

test('a parked GPS that wanders is not a trip, before and after the road match', () => {
    const wander = [0, 60, 130, 90, 20].map((metres, i) => ({ position: at(metres), timestamp: 13 * HOUR + i * MINUTE }));
    const points = [...out, ...home, ...wander, ...again];
    const matched = { positions: points.map(point => point.position), snapped: points.map(() => false), paths: points.slice(1).map(() => null), streets: points.map(() => null) };
    assert.equal(vanTrips(van(points)).length, 3);
    assert.deepEqual(lengths(vanTrips({ ...van(points), matched })), lengths(vanTrips(van(points))));
});

test('the list and the map agree on the trips', () => {
    const list = vanTrips(van(day));
    const map = routeAtTime(van(day), Infinity).trips;
    assert.deepEqual(map.map(({ start, end, startTime }) => [start, end, startTime]), list.map(({ start, end, startTime }) => [start, end, startTime]));
});

test('a trip cut short by the map\'s 24-hour window is still found', () => {
    const trips = vanTrips(van(day));
    const cut = deviceSince(van(day), 9 * HOUR + 30 * SECOND);
    const { startTime } = routeAtTime(cut, Infinity).trips[0];
    assert.notEqual(startTime, trips[0].startTime, 'the cut trip seems to start later');
    assert.equal(tripAt(trips, startTime), trips[0]);
});

test('an old address still works after late fixes join two trips', () => {
    // The fixes in the middle of a drive are missing at first, so it looks like two trips.
    const long = Array.from({ length: 121 }, (_, i) => ({ position: at(i * 60), timestamp: 9 * HOUR + i * 5 * SECOND, speed: 12 }));
    const gappy = long.filter((_, i) => i < 30 || i > 95);
    const before = vanTrips(van(gappy));
    assert.equal(before.length, 2);
    const after = vanTrips(van(long));
    assert.equal(after.length, 1);
    for (const trip of before) assert.equal(tripAt(after, trip.startTime), after[0]);
});

test('a time when the van was parked, or no time at all, finds no trip', () => {
    const trips = vanTrips(van(day));
    assert.equal(tripAt(trips, 10 * HOUR), undefined);
    assert.equal(tripAt(trips, NaN), undefined);
    assert.deepEqual(vanTrips(van([])), []);
});

test('a trip cut out for the map stays one trip', () => {
    // Parked, then crawling along in a queue. Where a stop is counted from depends on the fixes before it, so cut out on
    // its own the queue (32 to 61 metres, 10.5 minutes) would count as a long stop and break the trip in two.
    const queue = [[-28, -11], [-28, -7], [-28, -3], [0, 0], [5, 1], [32, 4], [40, 8], [60, 12], [61, 14.5], [75, 17], [1000, 18], [2000, 19]]
        .map(([metres, minutes]) => ({ position: at(metres), timestamp: 14 * HOUR + minutes * MINUTE }));
    for (const points of [day, queue]) {
        const device = van(points);
        for (const trip of vanTrips(device)) {
            const alone = tripDevice(device, trip);
            const { past } = routeAtTime(alone, trip.endTime);
            assert.equal(past.length, 1);
            assert.deepEqual([past[0][0], past[0].at(-1)], [points[trip.start].position, points[trip.end].position]);
        }
    }
});

test('a trip is named after the first and last named street it drove on', async () => {
    const oldFetch = globalThis.fetch;
    const names = [null, ['Vestergade'], ['Vestergade'], ['Østerbro', 'O1'], undefined];
    let asked;
    globalThis.fetch = async (_url, init) => {
        const { shape, filters } = JSON.parse(init.body);
        asked = filters.attributes;
        // One short road per fix, so each fix is on its own.
        return {
            ok: true, status: 200, json: async () => ({
                shape: encodePolyline6(shape.map(({ lon, lat }) => [lon, lat])),
                edges: names.map((name, i) => ({ begin_shape_index: Math.min(i, names.length - 2), end_shape_index: Math.min(i + 1, names.length - 1), names: name })),
                matched_points: shape.map(({ lon, lat }, i) => ({ lon, lat, type: 'matched', edge_index: i }))
            })
        };
    };
    try {
        const points = drive(9 * HOUR, 0, 240).map(point => ({ ...point, speed: 12 }));
        const matched = await matchRoute('https://names.example', points);
        assert.ok(asked.includes('edge.names'));
        assert.deepEqual(matched.streets, [null, 'Vestergade', 'Vestergade', 'Østerbro', null]);
        assert.deepEqual(vanTrips({ ...van(points), matched })[0].streets, ['Vestergade', 'Østerbro']);
    } finally { globalThis.fetch = oldFetch; }
});

test('a trip without street names says so, and only waits for names that can still come', () => {
    const unnamed = { positions: day.map(() => null), snapped: day.map(() => false), paths: day.slice(1).map(() => null), streets: day.map(() => null) };
    const [waiting] = vanTrips({ ...van(day), matching: true });
    assert.deepEqual([waiting.streets, waiting.naming], [undefined, true]);
    const [failed] = vanTrips({ ...van(day), matching: false, matchError: 'down' });
    assert.deepEqual([failed.streets, failed.naming], [undefined, false]);
    // New fixes are being matched, but this trip already was.
    const [done] = vanTrips({ ...van(day), matching: true, matched: unnamed });
    assert.deepEqual([done.streets, done.naming], [undefined, false]);
});

/** A tool event as the Pi sends it: timed when it noticed, placed where the tool was last read. */
const event = (kind, timestamp, position, deviceId = 'van') => ({ id: `${kind}-${timestamp}`, deviceId, timestamp, kind, position });
const drill = { id: 'drill', name: 'Drill', epc: 'E1', deviceCn: 'van' };
const left = events => vanTrips(van(day)).map((trip, _index, trips) => toolsLeftBehind(trips, trip, 'van', [drill], { drill: events }).length === 1);

test('a tool left at a stop belongs to the drive away from it', () => {
    const added = event('ADDED', 9 * HOUR, at(0));
    assert.deepEqual(left([added]), [false, false, false]);
    // Left at the customer, and noticed on the way home.
    const removed = event('REMOVED', 11 * HOUR + 20 * SECOND, at(1200));
    assert.deepEqual(left([removed, added]), [false, true, false]);
    // After a restart the Pi reports it before the van has moved, so between two trips.
    assert.deepEqual(left([event('REMOVED', 11 * HOUR - 3 * MINUTE, at(1200)), added]), [false, true, false]);
    // Read again before the trip ended: a missed reading, not a tool left behind.
    assert.deepEqual(left([event('ADDED', 11 * HOUR + 50 * SECOND, at(700)), removed, added]), [false, false, false]);
    // Picked up on a later trip: it was still left on this one.
    assert.deepEqual(left([event('ADDED', 14 * HOUR + 20 * SECOND, at(0)), removed, added]), [false, true, false]);
    // Another van's report says nothing about this van.
    assert.deepEqual(left([event('REMOVED', 11 * HOUR + 20 * SECOND, at(1200), 'other')]), [false, false, false]);
});

test('the pin of a tool left behind appears during the replay of one trip', () => {
    const device = van(day), trips = vanTrips(device), trip = trips[1];
    const pins = (reading, time) => lostTools([drill], { drill: [reading] }, [], [device], time).filter(tool => duringTrip(trips, trip)(tool.at));
    const removed = event('REMOVED', 11 * HOUR + 20 * SECOND, at(1200));
    assert.deepEqual(pins(removed, trip.startTime), []);
    assert.deepEqual(pins(removed, trip.endTime).map(pin => [pin.position, pin.approximate]), [[at(1200), false]]);
    // An old reading without a position, from before the van set off: shown where the van stood, and marked as a guess.
    const old = event('REMOVED', 11 * HOUR - MINUTE, undefined);
    assert.deepEqual(pins(old, trip.startTime).map(pin => [pin.position, pin.approximate]), [[at(1200), true]]);
});

function encodePolyline6(coordinates) {
    let result = '', latitude = 0, longitude = 0;
    const encode = value => {
        let number = value < 0 ? ~(value << 1) : value << 1;
        while (number >= 0x20) { result += String.fromCharCode((0x20 | (number & 0x1f)) + 63); number >>= 5; }
        result += String.fromCharCode(number + 63);
    };
    for (const [lon, lat] of coordinates) {
        const latE6 = Math.round(lat * 1e6), lonE6 = Math.round(lon * 1e6);
        encode(latE6 - latitude);
        encode(lonE6 - longitude);
        [latitude, longitude] = [latE6, lonE6];
    }
    return result;
}
