import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

async function loadModule(name) {
    return import(`../src/lib/${name}.ts`);
}

const { vanInventory, isInVan } = await loadModule('vanInventory');
const { toolKind } = await loadModule('toolKinds');

const event = (deviceId, kind, timestamp) => ({ id: `${deviceId}-${kind}-${timestamp}`, deviceId, kind, timestamp });
const statusOf = (rows, id) => rows.find(row => row.tool.id === id)?.status;

test('a tool is in the van whose reader reported it last, unless that report was a removal', () => {
    assert.equal(isInVan([event('a', 'ADDED', 1)], 'a', 5), true);
    assert.equal(isInVan([event('a', 'ADDED', 1), event('a', 'REMOVED', 2)], 'a', 5), false);
    // Van b picked it up later without van a ever reporting it removed.
    assert.equal(isInVan([event('a', 'ADDED', 1), event('b', 'SEEN', 3)], 'a', 5), false);
    // Reports after the selected time do not count.
    assert.equal(isInVan([event('a', 'ADDED', 1), event('a', 'REMOVED', 9)], 'a', 5), true);
    assert.equal(isInVan([], 'a', 5), false);
});

test('the van list splits tools into on board, missing, extra and unknown', () => {
    const tools = [
        { id: 'drill', deviceCn: 'a' }, { id: 'saw', deviceCn: 'a' }, { id: 'ladder', deviceCn: 'b' },
        { id: 'level', deviceCn: null }, { id: 'broken', deviceCn: 'a' }, { id: 'elsewhere', deviceCn: 'b' }
    ];
    const events = {
        drill: [event('a', 'ADDED', 1)],
        saw: [event('a', 'ADDED', 1), event('a', 'REMOVED', 2)],
        ladder: [event('a', 'SEEN', 2)],
        level: [event('a', 'ADDED', 2)],
        elsewhere: [event('b', 'ADDED', 2)]
    };
    const rows = vanInventory('a', tools, events, ['broken'], 5);
    assert.equal(statusOf(rows, 'drill'), 'onBoard');
    assert.equal(statusOf(rows, 'saw'), 'missing');
    assert.equal(statusOf(rows, 'ladder'), 'extra');
    assert.equal(statusOf(rows, 'level'), 'extra');
    assert.equal(statusOf(rows, 'broken'), 'unknown');
    assert.equal(statusOf(rows, 'elsewhere'), undefined);
});

test('tool icons are guessed from the name before the description', () => {
    assert.equal(toolKind('Impact driver'), 'impact-driver');
    assert.equal(toolKind('Impact wrench'), 'socket-wrench');
    assert.equal(toolKind('Makita 18V', 'Cordless drill'), 'drill-cordless');
    assert.equal(toolKind('Thing'), 'wrench-screwdriver');
});

test('every tool kind has an icon in the IconOven set', async () => {
    const { TOOL_KINDS } = await loadModule('toolKinds');
    const icons = JSON.parse(await readFile(new URL('../node_modules/@iconify-json/iconoven/icons.json', import.meta.url), 'utf8'));
    assert.deepEqual(TOOL_KINDS.filter(kind => !icons.icons[kind] && !icons.aliases?.[kind]), []);
});
