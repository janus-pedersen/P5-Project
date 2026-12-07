import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = await readFile(new URL('../src/lib/deviceHealth.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
const { deviceHealth, shortVersion } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);

const NOW = Date.parse('2026-12-07T12:00:00Z');
const status = (sensors, unsent = 0) => ({ type: 'DEVICE_STATUS', timestamp: '2026-12-07T11:55:00Z', counter: 1, firmware: 'a'.repeat(40), sensors, unsent, uptime: 3600 });
const OK = { firmware: 'x', gps: 'OK', rfid: 'OK' };
const health = (lastSeenMinutesAgo, deviceStatus) => deviceHealth({ id: 'van', lastSeen: lastSeenMinutesAgo === undefined ? undefined : NOW - lastSeenMinutesAgo * 60_000, status: deviceStatus }, NOW);

test('a vehicle is offline when the server has not heard from it for 20 minutes', () => {
    assert.equal(health(undefined).label, 'No data');
    assert.equal(health(25, status(OK)).label, 'Offline');
    assert.equal(health(5).label, 'Online');
    assert.equal(health(5, status(OK)).level, 'ok');
});

test('the worst sensor problem is shown', () => {
    assert.equal(health(1, status(null)).label, 'Sensors stopped');
    assert.equal(health(1, status({ ...OK, gps: 'NO_DATA', rfid: 'DISCONNECTED' })).label, 'GPS missing');
    assert.equal(health(1, status({ ...OK, gps: 'NO_FIX', rfid: 'DISCONNECTED' })).label, 'RFID reader missing');
    assert.equal(health(1, status({ ...OK, gps: 'NO_FIX' })).level, 'warning');
});

test('the details say when it was last heard from, and what waits to upload', () => {
    assert.deepEqual(health(5, status(OK, 12)).details, ['Last heard from 5 min ago', 'Running for 1 h', '12 readings waiting to upload']);
});

test('a git commit is shortened, other versions are kept', () => {
    assert.equal(shortVersion('0123456789abcdef0123456789abcdef01234567'), '0123456');
    assert.equal(shortVersion('dev'), 'dev');
});
