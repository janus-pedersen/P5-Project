import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

// These browser-independent modules use type-only imports. Transpile them with the
// project's TypeScript version so the tests also run on Node versions without TS stripping.
async function loadModule(name, instance = '') {
    const source = await readFile(new URL(`../src/lib/${name}.ts`, import.meta.url), 'utf8');
    const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
    return import(`data:text/javascript;base64,${Buffer.from(`${outputText}\n// ${instance}`).toString('base64')}`);
}

function encodePolyline6(coordinates) {
    let result = '', previousLat = 0, previousLon = 0;
    const encode = value => {
        let number = value < 0 ? ~(value << 1) : value << 1;
        while (number >= 0x20) { result += String.fromCharCode((0x20 | (number & 0x1f)) + 63); number >>= 5; }
        result += String.fromCharCode(number + 63);
    };
    for (const [lon, lat] of coordinates) {
        const latE6 = Math.round(lat * 1e6), lonE6 = Math.round(lon * 1e6);
        encode(latE6 - previousLat);
        encode(lonE6 - previousLon);
        previousLat = latE6;
        previousLon = lonE6;
    }
    return result;
}

/** A Valhalla trace_attributes reply that matches every fix onto one road through `road`. */
function traceReply(road, fixes) {
    return { shape: encodePolyline6(road), edges: [{ begin_shape_index: 0, end_shape_index: road.length - 1 }], matched_points: fixes.map(([lon, lat]) => ({ lon, lat, type: 'matched', edge_index: 0 })) };
}
const okReply = body => ({ ok: true, status: 200, json: async () => body });

test('route playback interpolates safely without revealing future points', async () => {
    const { routeAtTime, devicePositionAtTime } = await loadModule('routePlayback');
    const points = [{ position: [10, 56], timestamp: 1000 }, { position: [10.01, 56.01], timestamp: 11000 }];
    const route = (list, time) => routeAtTime({ id: 'van', points: list }, time);
    const before = route(points, 0);
    assert.equal(before.position, undefined);
    assert.equal(before.past.length, 0);
    const middle = route(points, 6000);
    assert.equal(middle.interpolated, true);
    assert.ok(Math.abs(middle.position[0] - 10.005) < 1e-9);
    assert.ok(Math.abs(middle.position[1] - 56.005) < 1e-9);
    assert.deepEqual(middle.past.at(-1), middle.position);
    assert.deepEqual(middle.future[0], middle.position);
    assert.deepEqual(devicePositionAtTime({ id: 'van', points }, 6000), middle.position);
    const gap = route([points[0], { ...points[1], timestamp: 600001 }], 300000);
    assert.deepEqual(gap.position, points[0].position);
    assert.equal(gap.interpolated, false);
    const duplicate = route([points[0], { position: [11, 57], timestamp: 1000 }, points[1]], 1000);
    assert.deepEqual(duplicate.position, [11, 57], 'the last fix at a duplicate timestamp wins');
    const dateline = route([{ position: [179, 0], timestamp: 0 }, { position: [-179, 0], timestamp: 10000 }], 5000);
    assert.ok(Math.abs(Math.abs(dateline.position[0]) - 180) < 1e-9, 'interpolation crosses the short way around the globe');
});

test('playback follows the matched road between fixes', async () => {
    const { routeAtTime, devicePositionAtTime } = await loadModule('routePlayback');
    const points = [{ position: [10, 56.0001], timestamp: 0 }, { position: [10.002, 56.0001], timestamp: 10000 }, { position: [10.002, 56.0001], timestamp: 20000 }];
    // The road bends north between the fixes; the van must drive the bend, not cut the corner.
    const road = [[10, 56], [10.001, 56.001], [10.002, 56]];
    const device = { id: 'van', points, matched: { positions: [[10, 56], [10.002, 56], [10.002, 56]], snapped: [true, true, true], paths: [road, [[10.002, 56], [10.002, 56]]] } };
    const middle = routeAtTime(device, 5000);
    assert.ok(Math.abs(middle.position[0] - 10.001) < 1e-6 && Math.abs(middle.position[1] - 56.001) < 1e-6, 'halfway in time is halfway along the road');
    assert.equal(middle.snapped, true);
    assert.deepEqual(middle.past[0], [10, 56]);
    assert.deepEqual(middle.past.at(-1), middle.position);
    assert.deepEqual(middle.future.at(0), middle.position);
    assert.deepEqual(middle.future.at(-1), [10.002, 56]);
    const parked = routeAtTime(device, 15000);
    assert.deepEqual(parked.position, [10.002, 56], 'a van standing still stays on the road');
    assert.ok(parked.heading > 90 && parked.heading < 180, 'it keeps facing the way it drove in');
    assert.deepEqual(devicePositionAtTime(device, 20000), [10.002, 56]);
    const prefix = routeAtTime({ ...device, points: points.slice(0, 2) }, 10000);
    assert.deepEqual(prefix.position, [10.002, 56], 'matches stay valid when later points are hidden');
    assert.deepEqual(prefix.future, []);
});

test('accuracy circles use metre radii and invalid values are ignored', async () => {
    const { accuracyCircle } = await loadModule('accuracyCircle');
    const circle = accuracyCircle([10, 56], 100, '#123456');
    assert.equal(circle.geometry.coordinates[0].length, 65);
    assert.deepEqual(circle.geometry.coordinates[0][0], circle.geometry.coordinates[0].at(-1));
    const north = circle.geometry.coordinates[0][0];
    assert.ok(Math.abs((north[1] - 56) * Math.PI / 180 * 6371008.8 - 100) < 0.001);
    assert.equal(accuracyCircle([10, 56], 0, 'green'), null);
    assert.equal(accuracyCircle([10, 56], NaN, 'green'), null);
});

test('matching cache reuses unchanged routes and rejects changed or cancelled work', async () => {
    const entries = new Map();
    const oldStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    const oldFetch = globalThis.fetch;
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: { getItem: key => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value) } });
    let requests = 0;
    globalThis.fetch = async () => {
        requests++;
        return okReply(traceReply([[10, 56], [10.001, 56]], [[10, 56], [10.001, 56]]));
    };
    try {
        const { matchRouteCached } = await loadModule('mapMatching', 'first');
        const points = [{ position: [10, 56], timestamp: 1000, accuracy: 5 }, { position: [10.001, 56], timestamp: 2000, accuracy: 5 }];
        await matchRouteCached('https://example.test', 'van', points);
        await matchRouteCached('https://example.test', 'van', points);
        assert.equal(requests, 1);
        const reloaded = await loadModule('mapMatching', 'reload');
        await reloaded.matchRouteCached('https://example.test', 'van', points);
        assert.equal(requests, 1, 'cached routes survive a reload');
        const changed = [{ ...points[0], position: [10, 56.00001] }, points[1]];
        await matchRouteCached('https://example.test', 'van', changed);
        assert.equal(requests, 2, 'changed matching inputs invalidate the cache');
        const controller = new AbortController();
        controller.abort();
        await assert.rejects(() => matchRouteCached('https://example.test', 'van', changed, controller.signal));
        assert.equal(requests, 2);
        globalThis.fetch = async () => { requests++; return { ok: false, status: 429, headers: new Headers({ 'Retry-After': '60' }) }; };
        const first = new AbortController();
        await assert.rejects(() => matchRouteCached('https://example.test', 'rate-limited-van', points, first.signal, () => first.abort()));
        const second = new AbortController();
        await assert.rejects(() => matchRouteCached('https://example.test', 'other-van', points, second.signal, () => second.abort()));
        assert.equal(requests, 3, 'queued routes do not keep hitting a rate-limited service');
    } finally {
        if (oldStorage) Object.defineProperty(globalThis, 'localStorage', oldStorage);
        else Reflect.deleteProperty(globalThis, 'localStorage');
        globalThis.fetch = oldFetch;
    }
});

test('a rate-limited batch retries once after the cooldown', async () => {
    const oldFetch = globalThis.fetch;
    let requests = 0;
    let notified = 0;
    globalThis.fetch = async () => {
        requests++;
        if (requests === 1) return { ok: false, status: 429, headers: new Headers({ 'Retry-After': '1' }) };
        return okReply(traceReply([[10, 56], [10.001, 56]], [[10, 56], [10.001, 56]]));
    };
    try {
        const { matchRoute } = await loadModule('mapMatching', 'automatic-retry');
        const points = [{ position: [10, 56], timestamp: 1000 }, { position: [10.001, 56], timestamp: 2000 }];
        const result = await matchRoute('https://retry.example', points, undefined, () => notified++);
        assert.equal(requests, 2);
        assert.equal(notified, 1);
        assert.deepEqual(result.positions, [[10, 56], [10.001, 56]]);
    } finally { globalThis.fetch = oldFetch; }
});

test('matching follows roads, keeps parked vans still and rejects invented detours', async () => {
    const oldFetch = globalThis.fetch;
    let reply;
    const bodies = [];
    globalThis.fetch = async (_url, init) => { bodies.push(JSON.parse(init.body)); return okReply(reply); };
    try {
        const { matchRoute } = await loadModule('mapMatching', 'roads');
        // Two moving fixes about 125 m apart, on a road that bends between them.
        const moving = [{ position: [10, 56.00005], timestamp: 0, speed: 12 }, { position: [10.002, 56.00005], timestamp: 10000, speed: 12 }];
        reply = traceReply([[10, 56], [10.001, 56.0003], [10.002, 56]], [[10, 56], [10.002, 56]]);
        const road = await matchRoute('https://roads.example', moving);
        assert.deepEqual(road.positions, [[10, 56], [10.002, 56]]);
        assert.deepEqual(road.snapped, [true, true]);
        assert.equal(road.paths[0].length, 3, 'the leg keeps the bend in the road');

        // The same fixes, but the matcher drives a long loop to reach the second one.
        reply = traceReply([[10, 56], [10, 56.01], [10.002, 56.01], [10.002, 56]], [[10, 56], [10.002, 56]]);
        const detour = await matchRoute('https://roads.example', moving);
        assert.equal(detour.paths[0], null, 'a loop far longer than the straight line is not trusted');

        // A fix moved further onto a road than its accuracy allows is kept where it was recorded.
        reply = traceReply([[10, 56.001], [10.002, 56.001]], [[10, 56.001], [10.002, 56.001]]);
        const far = await matchRoute('https://roads.example', moving.map(point => ({ ...point, accuracy: 5 })));
        assert.deepEqual(far.positions, [null, null]);

        // Parked: slow fixes wobbling around one spot stay at the first fix and are not sent to the matcher.
        const parked = [
            { position: [10, 56], timestamp: 0, speed: 0.2 },
            { position: [10.0003, 56.0002], timestamp: 10000, speed: 0.5 },
            { position: [10.0025, 56], timestamp: 20000, speed: 0.4 },
            { position: [10.0001, 55.9998], timestamp: 30000, speed: 0.3 },
            { position: [10.005, 56], timestamp: 40000, speed: 12 }
        ];
        bodies.length = 0;
        reply = traceReply([[10, 56], [10.005, 56]], [[10, 56], [10.005, 56]]);
        const stop = await matchRoute('https://roads.example', parked);
        assert.equal(bodies[0].shape.length, 2, 'only the stop and the moving fix are matched');
        assert.deepEqual(stop.positions.slice(1, 4), [[10, 56], [10, 56], [10, 56]], 'wobble and a single wild fix stay at the stop');
        assert.deepEqual(stop.snapped.slice(0, 4), [false, false, false, false], 'a stopped van keeps its recorded spot');
        assert.deepEqual(stop.paths[0], [[10, 56], [10, 56]]);
        assert.deepEqual(stop.paths[3][0], [10, 56], 'the drive away starts at the stop');
        assert.deepEqual(stop.paths[3].at(-1), [10.005, 56]);
    } finally { globalThis.fetch = oldFetch; }
});
