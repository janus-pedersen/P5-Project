import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

async function loadModule(name) {
    const source = await readFile(new URL(`../src/lib/${name}.ts`, import.meta.url), 'utf8');
    const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
    return import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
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
    const cases = {
        'Impact driver': 'impact-driver', 'Impact wrench': 'socket-wrench', 'Torque wrench': 'torque-wrench', 'Rotary hammer': 'drill-cordless',
        'SDS drill': 'drill-cordless', 'Circular saw': 'circular-saw', 'Cordless jigsaw': 'jigsaw-tool', 'Reciprocating saw': 'hand-saw',
        'Angle grinder': 'angle-grinder', 'Pipe cutter': 'pipe', 'Tile cutter': 'tile-cutter', 'Cable crimper': 'crimper', 'Cable reel': 'extension-cord',
        'Laser level': 'laser-level', 'Measuring wheel': 'measuring-wheel', 'Pressure tester': 'pressure-gauge', 'Multimeter': 'multimeter',
        'Clamp meter': 'multimeter', 'Voltage tester': 'voltage-tester', 'Moisture meter': 'hygrometer', 'Thermal camera': 'thermometer',
        'Inspection camera': 'camera', 'Heat gun': 'heat-gun', 'Soldering kit': 'soldering-iron', 'Stud finder': 'stud-finder',
        'Leak detector': 'pipe-leak', 'Vacuum pump': 'air-compressor', 'Drain auger': 'plunger', 'Belt sander': 'sander', 'Planer': 'hand-plane',
        'Rivet gun': 'rivet-gun', 'Staple gun': 'staple-gun', 'Oscillating multitool': 'saw-blade'
    };
    for (const [name, kind] of Object.entries(cases)) assert.equal(toolKind(name), kind, name);
    assert.equal(toolKind('Makita 18V', 'Cordless drill'), 'drill-cordless');
    assert.equal(toolKind('Thing'), 'wrench-screwdriver');
});

test('every tool kind has an icon in the IconOven set', async () => {
    const { TOOL_KINDS } = await loadModule('toolKinds');
    const icons = JSON.parse(await readFile(new URL('../node_modules/@iconify-json/iconoven/icons.json', import.meta.url), 'utf8'));
    assert.deepEqual(TOOL_KINDS.filter(kind => !icons.icons[kind] && !icons.aliases?.[kind]), []);
});
