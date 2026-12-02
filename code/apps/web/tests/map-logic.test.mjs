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

test('route playback interpolates safely without revealing future points', async () => {
    const { routeAtTime, devicePositionAtTime } = await loadModule('routePlayback');
    const points = [{ position: [10, 56], timestamp: 1000 }, { position: [10.01, 56.01], timestamp: 11000 }];
    const before = routeAtTime(points, 0);
    assert.equal(before.position, undefined);
    assert.equal(before.past.length, 0);
    const middle = routeAtTime(points, 6000);
    assert.equal(middle.interpolated, true);
    assert.ok(Math.abs(middle.position[0] - 10.005) < 1e-9);
    assert.ok(Math.abs(middle.position[1] - 56.005) < 1e-9);
    assert.deepEqual(middle.past.at(-1), middle.position);
    assert.deepEqual(middle.future[0], middle.position);
    const device = { id: 'van', points, matched: { position: [10.02, 56.02], segments: [[[10, 56], [10.02, 56.02]]] } };
    assert.deepEqual(devicePositionAtTime(device, 6000), middle.position);
    assert.deepEqual(devicePositionAtTime(device, 11000), [10.02, 56.02]);
    const gap = routeAtTime([points[0], { ...points[1], timestamp: 600001 }], 300000);
    assert.deepEqual(gap.position, points[0].position);
    assert.equal(gap.interpolated, false);
    const duplicate = routeAtTime([points[0], { position: [11, 57], timestamp: 1000 }, points[1]], 1000);
    assert.deepEqual(duplicate.position, [11, 57], 'the last fix at a duplicate timestamp wins');
    const dateline = routeAtTime([{ position: [179, 0], timestamp: 0 }, { position: [-179, 0], timestamp: 10000 }], 5000);
    assert.ok(Math.abs(Math.abs(dateline.position[0]) - 180) < 1e-9, 'interpolation crosses the short way around the globe');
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
        return { ok: true, json: async () => ({ code: 'Ok', tracepoints: [{ location: [10, 56], matchings_index: 0 }, { location: [10.001, 56], matchings_index: 0 }], matchings: [{ geometry: { type: 'LineString', coordinates: [[10, 56], [10.001, 56]] } }] }) };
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
        const changed = [{ ...points[0], accuracy: 6 }, points[1]];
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
        return { ok: true, json: async () => ({ code: 'Ok', tracepoints: [{ location: [10, 56], matchings_index: 0 }, { location: [10.001, 56], matchings_index: 0 }], matchings: [{ geometry: { type: 'LineString', coordinates: [[10, 56], [10.001, 56]] } }] }) };
    };
    try {
        const { matchRoute } = await loadModule('mapMatching', 'automatic-retry');
        const points = [{ position: [10, 56], timestamp: 1000 }, { position: [10.001, 56], timestamp: 2000 }];
        const result = await matchRoute('https://retry.example', points, undefined, () => notified++);
        assert.equal(requests, 2);
        assert.equal(notified, 1);
        assert.deepEqual(result.position, [10.001, 56]);
    } finally { globalThis.fetch = oldFetch; }
});
