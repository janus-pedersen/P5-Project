import { test } from 'node:test';
import assert from 'node:assert/strict';

// The road matcher spaces its requests about a second apart and waits out rate limits.
// Let those waits pass instantly, moving the clock forward instead, so the tests stay quick.
let skippedMs = 0;
const realNow = Date.now.bind(Date);
const realSetTimeout = globalThis.setTimeout;
Date.now = () => realNow() + skippedMs;
globalThis.setTimeout = (callback, delay = 0, ...args) => {
    skippedMs += Math.max(0, Number(delay) || 0);
    return realSetTimeout(callback, 0, ...args);
};

// Node strips the types from these browser-independent modules itself. A different
// `instance` loads a fresh copy of the module, with its own in-memory state.
function loadModule(name, instance = '') {
    return import(`../src/lib/${name}.ts?${instance}`);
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
    assert.deepEqual(middle.past.at(-1).at(-1), middle.position);
    assert.deepEqual(middle.future[0][0], middle.position);
    assert.deepEqual(devicePositionAtTime({ id: 'van', points }, 6000), middle.position);
    const gap = route([points[0], { ...points[1], timestamp: 600001 }], 300000);
    assert.deepEqual(gap.position, points[0].position);
    assert.equal(gap.interpolated, false);
    assert.deepEqual(gap.future, [], 'no line is drawn across a long silence');
    const trips = route([points[0], { ...points[1], timestamp: 2000 }, { position: [10.05, 56.05], timestamp: 900000 }, { position: [10.06, 56.06], timestamp: 901000 }], 901000);
    assert.equal(trips.past.length, 2, 'trips before and after a silence are separate lines');
    const duplicate = route([points[0], { position: [11, 57], timestamp: 1000 }, points[1]], 1000);
    assert.deepEqual(duplicate.position, [11, 57], 'the last fix at a duplicate timestamp wins');
    const dateline = route([{ position: [179, 0], timestamp: 0 }, { position: [-179, 0], timestamp: 10000 }], 5000);
    assert.ok(Math.abs(Math.abs(dateline.position[0]) - 180) < 1e-9, 'interpolation crosses the short way around the globe');
});

test('a long stop splits the route into trips', async () => {
    const { routeAtTime } = await loadModule('routePlayback');
    const minute = 60_000;
    // Drive about 1 km, stand at a customer for 20 minutes with fixes every minute (and a little GPS jitter), then drive on.
    const drive = (start, from, to) => [0, 1, 2].map(step => ({ position: [from[0] + (to[0] - from[0]) * step / 2, from[1] + (to[1] - from[1]) * step / 2], timestamp: start + step * minute }));
    const stop = Array.from({ length: 20 }, (_, step) => ({ position: [10.01 + (step % 2) * 0.00005, 56], timestamp: 3 * minute + step * minute }));
    const points = [...drive(0, [10, 56], [10.01, 56]).slice(0, 2), ...stop, ...drive(23 * minute, [10.01, 56], [10.02, 56])];
    const route = routeAtTime({ id: 'van', points }, points.at(-1).timestamp);
    assert.equal(route.past.length, 2, 'the drive there and the drive on are separate trips');
    assert.deepEqual(route.past.at(-1).at(-1), [10.02, 56]);
    assert.deepEqual(route.trips.map(trip => [trip.start, trip.end]), [[0, 2], [points.findLastIndex(point => point.position[0] === 10.01), points.length - 1]], 'each trip knows the fixes it was driven between');
    assert.equal(route.trips[1].startTime, points[route.trips[1].start].timestamp);
    const parked = routeAtTime({ id: 'van', points }, 10 * minute);
    assert.equal(parked.past.length, 1, 'standing at the stop draws no extra trip');
    assert.equal(parked.future.length, 1);
    const brief = [...points.slice(0, 7), ...drive(8 * minute, [10.01, 56], [10.02, 56])];
    const shortStop = routeAtTime({ id: 'van', points: brief }, brief.at(-1).timestamp);
    assert.equal(shortStop.past.length, 1, 'a few minutes at a red light or a quick drop-off stays one trip');
});

test('at rest the map draws no routes, only a tail behind driving vans; a picked van shows its whole route', async () => {
    const { routeLines, mixColor, vanGreen, quietGreen } = await loadModule('routeLines');
    assert.equal(mixColor('#000000', '#ffffff', 0.5), '#808080');
    const trip = n => [[n, 0], [n + 1, 0]];
    const lines = features => features.map(feature => feature.geometry.coordinates);
    const colors = features => [...new Set(features.map(feature => feature.properties.color))];
    const routes = [{ id: 'a', past: [trip(0), trip(1), trip(2)], future: [trip(3), trip(4)], driving: true }, { id: 'b', past: [trip(5), trip(6)], future: [] }];

    const calm = routeLines(routes, { dark: false });
    assert.deepEqual([calm.latest, calm.quiet, calm.ahead, calm.stops], [[], [], [], []], 'no routes, no way ahead');
    assert.deepEqual(calm.tails.map(feature => feature.properties.id), ['a'], 'only the driving van has a tail');
    assert.deepEqual(calm.tails[0].geometry.coordinates.at(-1), [3, 0], 'which ends at the van');

    const picked = routeLines(routes, { selectedId: 'a', dark: false });
    assert.deepEqual(lines(picked.latest), [[trip(2)]], 'the picked van is shown alone');
    assert.deepEqual(lines(picked.quiet), [[trip(0)], [trip(1)]], 'with its earlier trips, one line each');
    assert.deepEqual(lines(picked.ahead), [[trip(3)]], 'only the next stretch is drawn ahead');
    assert.deepEqual(lines(picked.stops), [[0, 0], [1, 0], [2, 0]], 'every stop of the picked van');
    assert.deepEqual(colors(picked.latest), [vanGreen(false)], 'in clear green');
    assert.ok(!colors(picked.quiet).includes(vanGreen(false)), 'thin lines are toned down');
    assert.deepEqual(picked.tails, [], 'and no van has a tail');
    assert.deepEqual(routeLines(routes, { selectedId: 'b', showAll: true, dark: false }).ahead, [], 'other vans have no way ahead either');

    const all = routeLines(routes, { showAll: true, dark: true });
    assert.deepEqual(lines(all.quiet), [[trip(0)], [trip(1)], [trip(5)]]);
    assert.deepEqual(lines(all.latest), [[trip(2)], [trip(6)]]);
    assert.deepEqual(lines(all.ahead), [[trip(3)]]);
    assert.deepEqual(colors([...all.quiet, ...all.latest, ...all.ahead, ...all.stops]), [quietGreen(true)], 'every van\'s trips in one quiet green');
    assert.equal(all.tails.length, 1, 'the driving van keeps its tail');
    const gone = routeLines(routes, { selectedId: 'gone', dark: false });
    assert.deepEqual([gone.latest, gone.tails.length], [[], 1], 'a picked van that is not on the map changes nothing');
});

test('a tail is the last stretch of the path, cut to length', async () => {
    const { pathEnd } = await loadModule('routeLines');
    const { distance } = await loadModule('mapMatching');
    // About 630 m per 0.01° of longitude at this latitude.
    const path = [[9.90, 57], [9.91, 57], [9.92, 57], [9.92, 57], [9.93, 57]];
    const tail = pathEnd(path, 1000);
    assert.deepEqual(tail.at(-1), [9.93, 57]);
    assert.deepEqual(tail.slice(1), [[9.92, 57], [9.93, 57]], 'whole fixes inside the length are kept, a repeated one once');
    const length = tail.slice(1).reduce((sum, point, index) => sum + distance(tail[index], point), 0);
    assert.ok(Math.abs(length - 1000) < 1, `the far end is cut on the path, got ${length} m`);
    assert.deepEqual(pathEnd(path.slice(-2), 1000), path.slice(-2), 'a shorter path is kept whole');
    assert.deepEqual(pathEnd([], 1000), []);
});

test('a clicked trip is drawn bold over the rest, which fade back', async () => {
    const { routeLines, shownTrip, vanGreen, quietGreen } = await loadModule('routeLines');
    const trip = n => [[n, 0], [n + 1, 0]];
    const lines = features => features.map(feature => feature.geometry.coordinates);
    const routes = [
        { id: 'a', past: [trip(0), trip(1), trip(2)], future: [trip(3)], trips: [100, 200, 300] },
        { id: 'b', past: [trip(5)], future: [], trips: [500] }
    ];
    const earlier = routeLines(routes, { showAll: true, highlight: { id: 'a', trip: 200 }, dark: false });
    assert.deepEqual(lines(earlier.picked), [[trip(1)]]);
    assert.deepEqual(lines(earlier.quiet), [[trip(0)]], 'the clicked trip is not drawn twice');
    assert.equal(earlier.picked[0].properties.color, vanGreen(false), 'in clear green');
    assert.ok([...earlier.latest, ...earlier.quiet, ...earlier.ahead].every(feature => ![vanGreen(false), quietGreen(false)].includes(feature.properties.color)), 'everything else fades');
    assert.deepEqual(earlier.latest.map(feature => feature.properties), [{ color: earlier.latest[0].properties.color, id: 'a', trip: 300 }, { color: earlier.latest[1].properties.color, id: 'b', trip: 500 }], 'each line says which trip it is, for clicks');

    const current = routeLines(routes, { selectedId: 'b', highlight: { id: 'b', trip: 500 }, dark: false });
    assert.deepEqual(lines(current.picked), [[trip(5)]], 'the trip a picked van is on can be clicked too');
    assert.deepEqual(current.latest, []);

    assert.equal(shownTrip(routes, { highlight: { id: 'a', trip: 200 } }), null, 'a trip that is not drawn highlights nothing');
    assert.equal(shownTrip(routes, { selectedId: 'b', showAll: true, highlight: { id: 'a', trip: 300 } }), null, 'nor does a trip of a van that is hidden');
    assert.equal(shownTrip(routes, { showAll: true, highlight: { id: 'a', trip: 999 } }), null, 'nor one not driven yet');
    const picked = routeLines(routes, { selectedId: 'a', highlight: { id: 'b', trip: 500 }, dark: false });
    assert.deepEqual(picked.picked, []);
    assert.equal(picked.latest[0].properties.color, vanGreen(false), 'and nothing fades');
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
    assert.deepEqual(middle.past[0][0], [10, 56]);
    assert.deepEqual(middle.past[0].at(-1), middle.position);
    assert.deepEqual(middle.future[0][0], middle.position);
    assert.deepEqual(middle.future[0].at(-1), [10.002, 56]);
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
        const { matchRoute, distance } = await loadModule('mapMatching', 'roads');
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

        // Parked in a yard 30 m from a road, wobbling, with one wild fix, then driving off along the road.
        const metres = 1 / 111320;
        const yard = [10, 56 + 30 * metres];
        const wobble = [[0, 0], [3, -2], [-4, 1], [2, 4], [0, 150], [-3, -3], [4, 0], [-1, 2], [1, -4], [2, 1]];
        const parked = [
            ...wobble.map(([east, north], i) => ({ position: [yard[0] + east * metres / Math.cos(56 * Math.PI / 180), yard[1] + north * metres], timestamp: i * 10000, speed: 0.3, accuracy: 5 })),
            ...[0, 1, 2, 3, 4, 5].map(k => ({ position: [10.002 + 0.002 * k, 56 + 5 * metres], timestamp: 100000 + k * 10000, speed: 12, accuracy: 5 }))
        ];
        bodies.length = 0;
        // The matcher puts every fix it is sent onto the road along latitude 56.
        globalThis.fetch = async (_url, init) => {
            const body = JSON.parse(init.body);
            bodies.push(body);
            return okReply(traceReply([[9.99, 56], [10.03, 56]], body.shape.map(point => [point.lon, 56])));
        };
        const stop = await matchRoute('https://roads.example', parked);
        assert.ok(bodies[0].shape.length < parked.length - 5, 'the stop is matched once, not fix by fix');
        const spot = stop.positions[0];
        assert.ok(spot && distance(spot, yard) < 5, 'the stop is drawn at the centre of its fixes');
        assert.deepEqual(stop.positions.slice(0, 7), Array(7).fill(spot), 'wobble and the wild fix stay at the stop');
        assert.equal(stop.snapped[0], false, 'a van parked in a yard is not moved onto the street');
        assert.deepEqual(stop.paths[0], [spot, spot]);
        assert.equal(stop.snapped.at(-1), true, 'the drive is on the road');
        assert.deepEqual(stop.positions.at(-1), [10.012, 56]);
    } finally { globalThis.fetch = oldFetch; }
});

test('each trip is matched on its own, and finished trips are not sent again', async () => {
    const oldFetch = globalThis.fetch;
    const sent = [];
    globalThis.fetch = async (_url, init) => {
        const fixes = JSON.parse(init.body).shape.map(point => [point.lon, point.lat]);
        sent.push(fixes);
        return okReply(traceReply([[9.99, 56], [10.05, 56]], fixes.map(([lon]) => [lon, 56])));
    };
    try {
        const { matchRouteCached } = await loadModule('mapMatching', 'trips');
        const drive = (start, longitude) => [0, 1, 2, 3].map(k => ({ position: [longitude + 0.002 * k, 56], timestamp: start + k * 5000, speed: 12, accuracy: 5 }));
        // The van parks, sends nothing for an hour, and is next heard from a little further on.
        const points = [...drive(0, 10), ...drive(3600000, 10.008)];
        const route = await matchRouteCached('https://trips.example', 'van', points);
        assert.deepEqual(sent, [points.slice(0, 4), points.slice(4)].map(trip => trip.map(point => point.position)), 'the parking spot never pulls the next trip onto another road');
        assert.deepEqual(route.snapped, Array(8).fill(true));
        assert.equal(route.paths[3], null, 'no road is guessed across the silence');
        assert.ok(route.paths.every((path, i) => i === 3 || path));

        const next = { position: [10.016, 56], timestamp: 3620000, speed: 12, accuracy: 5 };
        const grown = await matchRouteCached('https://trips.example', 'van', [...points, next]);
        assert.equal(sent.length, 3, 'a new fix only sends the trip it belongs to');
        assert.equal(sent[2].length, 5);
        assert.deepEqual(grown.positions.slice(0, 8), route.positions);
    } finally { globalThis.fetch = oldFetch; }
});

test('a turn stays in the right-hand lane of both streets, without a hook at the corner', async () => {
    const oldFetch = globalThis.fetch;
    const metres = 1 / 111320;
    const east = metres / Math.cos(56 * Math.PI / 180);
    // North up one street, then right onto another. Like Valhalla's real shapes, the first street ends with a
    // stretch only a few metres long, which used to put the corner on the wrong side of the road.
    const road = [[10, 56], [10, 56.01 - 4 * metres], [10, 56.01], [10.01, 56.01]];
    globalThis.fetch = async (_url, init) => {
        const body = JSON.parse(init.body);
        const onRoad = body.shape.map(({ lon, lat }) => lon > 10 ? [lon, 56.01] : [10, lat]);
        const reply = traceReply(road, onRoad);
        reply.edges[0].traversability = 'both';
        return okReply(reply);
    };
    try {
        const { matchRoute } = await loadModule('mapMatching', 'corner');
        const fixes = [[10, 56.008], [10, 56.009], [10, 56.0098], [10.0015, 56.01], [10.003, 56.01], [10.0045, 56.01]];
        const route = await matchRoute('https://roads.example', fixes.map((position, k) => ({ position, timestamp: k * 10000, speed: 12, accuracy: 5 })));
        const drawn = route.paths.flatMap(path => path ?? []);
        assert.ok(drawn.length > 4, 'the turn is drawn along the road');
        for (const [lon, lat] of drawn) {
            assert.ok((lon - 10) / east > 1.7, `never left of the northbound lane (${((lon - 10) / east).toFixed(2)} m)`);
            assert.ok((56.01 - lat) / metres > 1.7, `never left of the eastbound lane (${((56.01 - lat) / metres).toFixed(2)} m)`);
        }
        const corner = drawn.find(([lon, lat]) => Math.abs((lon - 10) / east - 1.75) < 0.05 && Math.abs((56.01 - lat) / metres - 1.75) < 0.05);
        assert.ok(corner, 'the corner is where the two lanes meet');
    } finally { globalThis.fetch = oldFetch; }
});

test('a parked van is drawn at its own averaged spot, not on the street next to it', async () => {
    const oldFetch = globalThis.fetch;
    const metres = 1 / 111320;
    // The matcher puts every fix it is sent onto the road along latitude 56.
    globalThis.fetch = async (_url, init) => {
        const body = JSON.parse(init.body);
        return okReply(traceReply([[9.99, 56], [10.03, 56]], body.shape.map(point => [point.lon, 56])));
    };
    try {
        const { matchRoute } = await loadModule('mapMatching', 'parking');
        const drive = [0, 1, 2, 3].map(k => ({ position: [10 + 0.002 * k, 56], timestamp: k * 5000, speed: 12, accuracy: 5 }));
        // Pulled in 6 m off the road at the kerb (where the van first slowed to a crawl), then the van's corrected, averaged spot 8 m off.
        const spot = [10.0062, 56 + 8 * metres];
        const parked = [...drive, { position: [10.0061, 56 + 6 * metres], timestamp: 20000, speed: 0.6, accuracy: 4 }, { position: spot, timestamp: 26000, speed: 0, accuracy: 3 }];
        const now = await matchRoute('https://roads.example', parked);
        assert.deepEqual(now.positions.at(-1), spot, 'still parked: drawn where the van stands');
        assert.equal(now.snapped.at(-1), false);
        const later = await matchRoute('https://roads.example', [...parked, ...drive.map(point => ({ ...point, timestamp: point.timestamp + 3600000 }))]);
        assert.deepEqual(later.positions[5], spot, 'after driving off: the parking spot is kept');
    } finally { globalThis.fetch = oldFetch; }
});

test('vans drive in the right-hand lane of two-way streets and parked vans never wander', async () => {
    const oldFetch = globalThis.fetch;
    const metres = 1 / 111320;
    const east = metres / Math.cos(56 * Math.PI / 180);
    let traversability = 'both';
    // The matcher puts every fix it is sent onto a road along latitude 56.
    globalThis.fetch = async (_url, init) => {
        const body = JSON.parse(init.body);
        const lons = body.shape.map(point => point.lon);
        const westToEast = lons.at(-1) >= lons[0];
        const road = westToEast ? [[9.99, 56], [10.03, 56]] : [[10.03, 56], [9.99, 56]];
        const reply = traceReply(road, body.shape.map(point => [point.lon, 56]));
        reply.edges[0].traversability = traversability;
        return okReply(reply);
    };
    try {
        const { matchRoute } = await loadModule('mapMatching', 'lanes');
        const drive = (direction) => [0, 1, 2, 3].map(k => ({ position: [10 + direction * 0.002 * k, 56], timestamp: k * 10000, speed: 12, accuracy: 5 }));
        const eastbound = await matchRoute('https://roads.example', drive(1));
        assert.ok(eastbound.positions.every(position => Math.abs((56 - position[1]) / metres - 1.75) < 0.1), 'driving east keeps to the south side');
        const westbound = await matchRoute('https://roads.example', drive(-1));
        assert.ok(westbound.positions.every(position => Math.abs((position[1] - 56) / metres - 1.75) < 0.1), 'driving west keeps to the north side');
        traversability = 'forward';
        const oneWay = await matchRoute('https://roads.example', drive(1));
        assert.ok(oneWay.positions.every(position => position[1] === 56), 'a one-way carriageway is already where the traffic is');

        // Parked overnight in a yard; the GPS wanders up to 250 m away (with believable speeds) and comes back.
        const yard = [10, 56 + 40 * metres];
        const offsets = [[0, 0], [5, 3], [-4, -2], [80, 40], [160, 90], [250, 100], [120, 60], [3, -3], [-2, 4], [0, 1], [4, 2], [-3, 0]];
        const night = offsets.map(([x, y], i) => ({ position: [yard[0] + x * east, yard[1] + y * metres], timestamp: i * 60000, speed: x > 50 ? 6 : 0.3, accuracy: 8 }));
        const parked = await matchRoute('https://roads.example', night);
        assert.equal(new Set(parked.positions.map(position => position?.join())).size, 1, 'the van stays on one spot all night');
        assert.ok(parked.paths.every(path => path && path[0] === path[1] && path.length === 2), 'and never draws a trip');
    } finally { globalThis.fetch = oldFetch; }
});

test('enrichStyle keeps every label above the photo and buildings, keeps Danish names and never changes the fetched style', async () => {
    const { enrichStyle, LABELS_ANCHOR } = await loadModule('mapStyle');
    const name = ['coalesce', ['get', 'name_en'], ['get', 'name']];
    const style = {
        version: 8, sources: {}, layers: [
            { id: 'background', type: 'background' },
            { id: 'water_name', type: 'symbol', source: 'openmaptiles', 'source-layer': 'water_name', layout: { 'text-field': name } },
            { id: 'water', type: 'fill', source: 'openmaptiles', 'source-layer': 'water', paint: { 'fill-color': 'grey' } },
            { id: 'landcover_wood', type: 'fill', source: 'openmaptiles', 'source-layer': 'landcover', paint: { 'fill-color': 'grey' } },
            { id: 'building', type: 'fill', source: 'openmaptiles', 'source-layer': 'building', paint: {} },
            { id: 'highway_minor', type: 'line', source: 'openmaptiles', 'source-layer': 'transportation', paint: { 'line-color': 'grey' } },
            { id: 'highway-name-minor', type: 'symbol', source: 'openmaptiles', 'source-layer': 'transportation_name', layout: { 'text-field': ['case', ['has', 'name:nonlatin'], 'x', name] } }
        ]
    };
    const ids = enrichStyle(style, false).layers.map(layer => layer.id);
    const anchor = ids.indexOf(LABELS_ANCHOR);
    assert.ok(anchor > ids.indexOf('building'), 'roads and land stay below our own layers');
    assert.ok(anchor < ids.indexOf('water_name'), 'every label stays above the aerial photo and 3D buildings');
    for (const id of ['road-oneway', 'housenumber', 'poi-work']) assert.ok(ids.indexOf(id) > anchor, `${id} is drawn with the labels`);
    assert.ok(ids.indexOf('poi-work') < ids.indexOf('water_name'), 'street and place names win over POIs');
    assert.ok(ids.indexOf('landuse-industrial') < ids.indexOf('building'), 'land tints stay under buildings and roads');

    const layers = Object.fromEntries(enrichStyle(style, false).layers.map(layer => [layer.id, layer]));
    assert.doesNotMatch(JSON.stringify(layers['highway-name-minor'].layout), /name_en/);

    const street = enrichStyle(style, false, false);
    const photo = enrichStyle(style, true, true);
    const shown = (layers, id) => layers.find(layer => layer.id === id).layout.visibility === 'visible';
    for (const id of ['aerial-world', 'aerial-denmark', '3d-buildings']) assert.ok(street.layers.findIndex(layer => layer.id === id) < anchor, `${id} stays under the labels`);
    assert.ok(shown(street.layers, '3d-buildings') && !shown(street.layers, 'aerial-denmark'), 'the street map has 3D buildings and no photo');
    assert.ok(!shown(photo.layers, '3d-buildings') && shown(photo.layers, 'aerial-denmark'), 'the photo replaces the 3D buildings');
    assert.equal(style.layers[2].paint['fill-color'], 'grey', 'the fetched style is reused for both themes, so it must not change');
    assert.equal(style.layers[4].minzoom, undefined);
});

test('tool event dots at the same spot are pulled apart so each can be clicked', async () => {
    const { spreadOffsets } = await loadModule('markerSpread');
    const points = [{ x: 100, y: 100 }, { x: 100, y: 100 }, { x: 104, y: 102 }, { x: 300, y: 300 }];
    const offsets = spreadOffsets(points, 18);
    assert.deepEqual(offsets[3], [0, 0], 'a lone dot stays on its spot');
    const placed = points.slice(0, 3).map((point, index) => [point.x + offsets[index][0], point.y + offsets[index][1]]);
    for (let a = 0; a < placed.length; a++) {
        for (let b = a + 1; b < placed.length; b++) assert.ok(Math.hypot(placed[a][0] - placed[b][0], placed[a][1] - placed[b][1]) >= 16, `dots ${a} and ${b} still overlap`);
    }
    assert.ok(offsets.slice(0, 3).every(([x, y]) => Math.hypot(x, y) <= 16), 'dots stay close to where they happened');
});

test('name tags of vans parked side by side are stacked instead of covering each other', async () => {
    const { stackOffsets } = await loadModule('markerSpread');
    const depot = [{ x: 100, y: 100, width: 60 }, { x: 104, y: 98, width: 80 }, { x: 100, y: 100, width: 60 }, { x: 400, y: 100, width: 60 }, { x: 180, y: 100, width: 60 }];
    const offsets = stackOffsets(depot, 19, 2);
    assert.deepEqual([offsets[3], offsets[4]], [0, 0], 'tags with room stay put');
    assert.deepEqual(offsets.slice(0, 3), [19, 0, 40], 'the others drop under the highest one, in order, a 2 px gap between');
    const placed = depot.map((tag, index) => ({ ...tag, y: tag.y + offsets[index] }));
    for (let a = 0; a < placed.length; a++) {
        for (let b = a + 1; b < placed.length; b++) assert.ok(Math.abs(placed[a].x - placed[b].x) >= (placed[a].width + placed[b].width) / 2 || Math.abs(placed[a].y - placed[b].y) >= 19, `tags ${a} and ${b} still overlap`);
    }
});

test('the last-24-hours view drops older points and keeps road matches lined up', async () => {
    const { deviceSince, eventsSince } = await loadModule('timeRange');
    const point = (timestamp, lon) => ({ timestamp, position: [lon, 55] });
    const device = {
        id: 'van', points: [point(1, 10), point(2, 11), point(3, 12)],
        matched: { positions: [[10, 55], [11, 55], [12, 55]], snapped: [true, false, true], paths: [[[10, 55], [11, 55]], [[11, 55], [12, 55]], null] },
    };
    const recent = deviceSince(device, 2);
    assert.deepEqual(recent.points.map(p => p.timestamp), [2, 3]);
    assert.deepEqual(recent.matched.positions, [[11, 55], [12, 55]]);
    assert.deepEqual(recent.matched.snapped, [false, true]);
    assert.deepEqual(recent.matched.paths, [[[11, 55], [12, 55]], null]);
    assert.equal(deviceSince(device, 0), device);
    assert.deepEqual(deviceSince(device, 10).points, []);
    assert.deepEqual(eventsSince({ drill: [{ timestamp: 1 }, { timestamp: 5 }] }, 2), { drill: [{ timestamp: 5 }] });
});


test('withoutTunnelStubs cuts out short open railway between two tunnels and keeps the rest', async () => {
    const { withoutTunnelStubs } = await loadModule('tunnelStubs');
    const { fromVectorTileJs } = await import('@maplibre/vt-pbf');
    const { VectorTile } = await import('@mapbox/vector-tile');
    const { PbfReader } = await import('pbf');
    const line = (...xs) => xs.map(x => ({ x, y: 100 }));
    const feature = (properties, lines, type = 2) => ({ type, properties, id: 1, extent: 4096, loadGeometry: () => lines });
    const layer = (name, features) => ({ version: 2, name, extent: 4096, length: features.length, feature: i => features[i] });
    const encode = features => {
        const bytes = fromVectorTileJs({ layers: { transportation: layer('transportation', features), water: layer('water', [feature({}, [line(0, 50, 50)], 3)]) } });
        return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    };
    const surfaceLines = data => {
        const tile = new VectorTile(new PbfReader(data));
        const lines = [];
        for (let i = 0; i < tile.layers.transportation.length; i++) {
            const f = tile.layers.transportation.feature(i);
            if (f.properties.brunnel === undefined) lines.push(...f.loadGeometry().map(l => l.map(p => p.x).join('-')));
        }
        return { lines, water: tile.layers.water.length };
    };
    // Zoom 14 in Copenhagen: a tile unit is about 0.6 m, so the 30-unit gap is about 18 m and the main line about 1 km.
    const tunnels = feature({ class: 'rail', brunnel: 'tunnel' }, [line(0, 100), line(130, 300)]);
    const data = encode([tunnels, feature({ class: 'rail' }, [line(100, 130), line(300, 2000)])]);
    assert.deepEqual(surfaceLines(withoutTunnelStubs(data, 14, 5129)), { lines: ['300-2000'], water: 1 });
    // A stretch that only ends at one tunnel is the line coming out of it, and a long open cutting is visible from the street.
    const kept = encode([tunnels, feature({ class: 'rail' }, [line(100, 120)]), feature({ class: 'transit' }, [line(100, 1000, 130)])]);
    assert.equal(withoutTunnelStubs(kept, 14, 5129), kept);
    // Roads between tunnels are not touched.
    const road = encode([tunnels, feature({ class: 'minor' }, [line(100, 130)])]);
    assert.equal(withoutTunnelStubs(road, 14, 5129), road);
});
