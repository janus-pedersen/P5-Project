import { test } from 'node:test';
import assert from 'node:assert/strict';

const { rawGpsFeatures, rawGpsOffset } = await import('../src/lib/rawGps.ts');

// About 0.00001° of latitude is 1.1 m.
const at = metres => [12, 55 + metres / 111_195];

test('a fix is graded by how far it is from where it was matched', () => {
    assert.equal(rawGpsOffset(at(0), at(3), true).offset, 'near');
    assert.equal(rawGpsOffset(at(0), at(7), true).offset, 'mid');
    assert.equal(rawGpsOffset(at(0), at(20), true).offset, 'far');
    assert.equal(rawGpsOffset(at(0), at(20), false).offset, 'off');
    assert.equal(rawGpsOffset(at(0), null, true).offset, 'off');
});

test('only fixes up to the time are shown, with a line from each far one to the road', () => {
    const device = {
        id: 'van', points: [0, 1, 2].map(i => ({ position: at(i * 100), timestamp: i * 1000 })),
        matched: { positions: [at(2), at(120), at(200)], snapped: [true, true, true], paths: [null, null] }
    };
    const { points, lines } = rawGpsFeatures([device], 1000);
    assert.deepEqual(points.map(point => point.properties.offset), ['near', 'far']);
    assert.equal(lines.length, 1);
    assert.deepEqual(lines[0].geometry.coordinates, [at(100), at(120)]);
});

test('fixes of a van that is not matched yet are grey', () => {
    const device = { id: 'van', points: [{ position: at(0), timestamp: 0 }] };
    assert.deepEqual(rawGpsFeatures([device], 0).points.map(point => point.properties.offset), ['off']);
});

test('a dot carries only the heading the receiver reported, never one worked out from other fixes', () => {
    const device = { id: 'van', points: [
        { position: at(0), timestamp: 0, heading: 90 },
        { position: at(0), timestamp: 1000 },
        { position: at(50), timestamp: 2000 }
    ] };
    assert.deepEqual(rawGpsFeatures([device], 2000).points.map(point => point.properties.heading), [90, undefined, undefined]);
});

test('fixes from earlier trips are left out unless asked for, like the route lines', () => {
    const minute = 60_000;
    // A first trip, 20 minutes parked, then a second trip.
    const drive = (start, from) => [0, 1, 2].map(step => ({ position: at(from + step * 300), timestamp: start + step * minute }));
    const parked = Array.from({ length: 20 }, (_, step) => ({ position: at(600), timestamp: (3 + step) * minute }));
    const points = [...drive(0, 0), ...parked, ...drive(23 * minute, 600).slice(1)];
    const device = { id: 'van', points };
    const time = points.at(-1).timestamp;
    const latest = rawGpsFeatures([device], time, () => false).points;
    assert.ok(latest.length < points.length, 'the first trip and the stop before this one are hidden');
    assert.deepEqual(latest.at(-1).geometry.coordinates, at(1200));
    assert.ok(latest.every(point => point.geometry.coordinates[1] >= at(600)[1]), 'nothing from the first trip');
    assert.equal(rawGpsFeatures([device], time, () => true).points.length, points.length);
    assert.equal(rawGpsFeatures([device], 2 * minute, () => false).points.length, 3, 'on the first trip, all of it shows');
});

test('while a trip is highlighted, only its fixes are shown', () => {
    const minute = 60_000;
    const drive = (start, from) => [0, 1, 2].map(step => ({ position: at(from + step * 300), timestamp: start + step * minute }));
    const parked = Array.from({ length: 20 }, (_, step) => ({ position: at(600), timestamp: (3 + step) * minute }));
    const points = [...drive(0, 0), ...parked, ...drive(23 * minute, 600).slice(1)];
    const vans = [{ id: 'van', points }, { id: 'other', points: [{ position: at(0), timestamp: 0 }] }];
    const time = points.at(-1).timestamp;
    const shown = highlight => rawGpsFeatures(vans, time, () => false, highlight).points.map(point => point.geometry.coordinates);
    assert.deepEqual(shown({ id: 'van', trip: 0 }), [at(0), at(300), at(600)], 'an earlier trip, though earlier trips are hidden; no other van');
    assert.deepEqual(shown({ id: 'van', trip: 22 * minute }), [at(600), at(900), at(1200)], 'the trip the van is on');
    assert.deepEqual(shown({ id: 'van', trip: 1 }), [], 'a trip that is not there shows nothing');
});
