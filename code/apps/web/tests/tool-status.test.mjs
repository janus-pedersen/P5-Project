import { test } from 'node:test';
import assert from 'node:assert/strict';

const { toolStatus } = await import('../src/lib/toolStatus.ts');
const { parseRoute, routeHref } = await import('../src/router.ts');

const event = (deviceId, kind, timestamp, position) => ({ id: `${deviceId}-${kind}-${timestamp}`, deviceId, kind, timestamp, position });
const tool = (deviceCn, epc = 'E1') => ({ id: 't', epc, deviceCn });

test('a tool is in place only when its own van reported it last', () => {
    assert.equal(toolStatus(tool('a'), [event('a', 'ADDED', 1)], false).kind, 'inPlace');
    assert.equal(toolStatus(tool('a'), [event('a', 'ADDED', 1), event('b', 'SEEN', 2)], false).kind, 'wrongVan');
    assert.equal(toolStatus(tool(null), [event('b', 'SEEN', 2)], false).kind, 'inVan');
});

test('a tool taken out of a van is lost where that reading was taken', () => {
    const status = toolStatus(tool('a'), [event('a', 'ADDED', 1), event('a', 'REMOVED', 2, [10, 56])], false);
    assert.equal(status.kind, 'lost');
    assert.equal(status.vanId, 'a');
    assert.deepEqual(status.lostAt, [10, 56]);
    // Put back in a van afterwards: no longer lost.
    assert.equal(toolStatus(tool('a'), [event('a', 'REMOVED', 2), event('a', 'ADDED', 3)], false).kind, 'inPlace');
});

test('a lost tool without a GPS fix is placed on its van route at that moment', () => {
    const van = { id: 'a', points: [{ position: [9, 55], timestamp: 0 }, { position: [11, 57], timestamp: 10 }] };
    const status = toolStatus(tool('a'), [event('a', 'REMOVED', 10)], false, [van]);
    assert.deepEqual(status.lostAt, [11, 57]);
});

test('tools that cannot be tracked say why', () => {
    assert.equal(toolStatus(tool('a', null), [], false).kind, 'noTag');
    assert.equal(toolStatus(tool('a'), [], true).kind, 'unknown');
    assert.equal(toolStatus(tool('a'), [], false).kind, 'neverSeen');
    // Readings after the chosen time do not count.
    assert.equal(toolStatus(tool('a'), [event('a', 'ADDED', 5)], false, [], 4).kind, 'neverSeen');
});

test('page addresses round-trip, including van names with odd characters', () => {
    for (const route of [{ page: 'tools' }, { page: 'fleet' }, { page: 'tags' }, { page: 'map' }, { page: 'van', vanId: 'Van 3/ø' }, { page: 'van', vanId: 'Van 3/ø', tab: 'trips' }, { page: 'trip', vanId: 'Van 3/ø', time: 1765700100000 }, { page: 'map', focus: { kind: 'vehicle', id: 'Van 3' } }, { page: 'map', focus: { kind: 'tool', id: 'abc' } }])
        assert.deepEqual(parseRoute(routeHref(route)), route);
    assert.deepEqual(parseRoute(''), { page: 'tools' });
    assert.deepEqual(parseRoute('#/nonsense'), { page: 'tools' });
});
