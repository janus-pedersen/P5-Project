import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { StatusReporter } from '../src/status';

const START = Date.parse('2026-12-04T10:00:00Z');
const OK = { firmware: 'abc', gps: 'OK', rfid: 'OK' } as const;

function setup() {
    const save = mock.fn();
    const reporter = new StatusReporter('abc', save, () => 3, () => 120.4, START);
    const saved = () => save.mock.calls.map(call => call.arguments[0]);
    return { reporter, saved };
}

test('saves the status once the sensors answer, with the GPS time', () => {
    const { reporter, saved } = setup();
    reporter.check(START + 5_000);
    assert.equal(saved().length, 0);
    reporter.sensorStatus({ ...OK, timestamp: '2026-12-04T12:00:10.000Z' }, START + 10_000);
    assert.deepEqual(saved(), [
        { type: 'DEVICE_STATUS', timestamp: '2026-12-04T12:00:10.000Z', firmware: 'abc', sensors: OK, unsent: 3, uptime: 120 }
    ]);
});

test('saves a change at most once a minute, and every 15 minutes without changes', () => {
    const { reporter, saved } = setup();
    reporter.sensorStatus(OK, START);
    reporter.sensorStatus({ ...OK, gps: 'NO_FIX' }, START + 10_000);
    assert.equal(saved().length, 1);
    reporter.sensorStatus({ ...OK, gps: 'NO_FIX' }, START + 60_000);
    assert.equal(saved()[1].sensors.gps, 'NO_FIX');
    reporter.sensorStatus({ ...OK, gps: 'NO_FIX' }, START + 15 * 60_000);
    assert.equal(saved().length, 2);
    reporter.sensorStatus({ ...OK, gps: 'NO_FIX' }, START + 16 * 60_000);
    assert.equal(saved().length, 3);
});

test('reports the sensors as stopped when they are silent, also when they never started', () => {
    const { reporter, saved } = setup();
    reporter.check(START + 30_000);
    assert.equal(saved()[0].sensors, null);
    reporter.sensorStatus(OK, START + 100_000);
    reporter.check(START + 200_000);
    assert.deepEqual(
        saved().map(packet => packet.sensors),
        [null, OK, null]
    );
});
