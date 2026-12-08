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
        'Impact driver': 'drill', 'Impact wrench': 'wrench', 'Torque wrench': 'wrench', 'Rotary hammer': 'hammer', 'Circular saw': 'saw',
        'Angle grinder': 'saw', 'Pipe cutter': 'cutter', 'Cable crimper': 'cutter', 'Cable reel': 'cable', 'Laser level': 'measure',
        'Pressure tester': 'pressure', 'Voltage tester': 'electrical', 'Thermal camera': 'thermal', 'Inspection camera': 'camera',
        'Stud finder': 'detector', 'Moisture meter': 'moisture', 'Soldering kit': 'heat', 'Staple gun': 'fastener', 'Oscillating multitool': 'multitool'
    };
    for (const [name, kind] of Object.entries(cases)) assert.equal(toolKind(name), kind, name);
    assert.equal(toolKind('Planer', 'Cordless wood planer'), 'sander');
    assert.equal(toolKind('Makita 18V', 'Cordless drill'), 'drill');
    assert.equal(toolKind('Thing'), 'other');
});
