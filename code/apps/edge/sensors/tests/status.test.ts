import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GpsHealth } from '../src/status';

test('the GPS is OK with a recent fix, without a signal with only messages, and missing without either', () => {
    const gps = new GpsHealth();
    assert.equal(gps.state(0), 'NO_DATA');
    gps.message(1_000);
    assert.equal(gps.state(2_000), 'NO_FIX');
    gps.fix(2_000);
    assert.equal(gps.state(3_000), 'OK');
    gps.message(11_000);
    assert.equal(gps.state(12_500), 'NO_FIX');
    assert.equal(gps.state(30_000), 'NO_DATA');
});
