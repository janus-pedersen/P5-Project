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
