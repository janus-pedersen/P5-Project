import { test } from 'node:test';
import assert from 'node:assert/strict';

const { vanState, vanStateLabel, missingByVan } = await import('../src/lib/vanState.ts');

const health = (level, label = 'OK') => ({ level, label, details: [] });
const state = (overrides = {}) => vanState({ health: health('ok'), motion: 'Parked', missing: 0, live: true, ...overrides });

test('a van is driving or parked as its GPS says', () => {
    assert.deepEqual(state({ motion: 'Driving · 42 km/h' }), { driving: true, parked: false, offline: false, fault: null, missing: 0 });
    assert.deepEqual(state(), { driving: false, parked: true, offline: false, fault: null, missing: 0 });
    const unknown = state({ motion: null });
    assert.deepEqual([unknown.driving, unknown.parked], [false, false], 'neither when it cannot be told');
});

test('an offline van is neither driving nor parked', () => {
    const offline = state({ health: health('offline', 'Offline'), motion: 'Driving · 42 km/h', missing: 1 });
    assert.deepEqual(offline, { driving: false, parked: false, offline: true, fault: null, missing: 1 });
});

test('sensor trouble is a fault, with what is wrong; old software that says nothing is not', () => {
    assert.equal(state({ health: health('error', 'RFID reader missing') }).fault, 'RFID reader missing');
    assert.equal(state({ health: health('warning', 'No GPS signal') }).fault, 'No GPS signal');
    assert.equal(state({ health: health('unknown', 'Online') }).fault, null);
});

test('replaying shows only what was known then: motion and missing tools, not today\'s health', () => {
    assert.deepEqual(vanState({ health: health('offline', 'Offline'), motion: 'Driving · 30 km/h', missing: 2, live: false }), { driving: true, parked: false, offline: false, fault: null, missing: 2 });
    assert.equal(vanState({ health: health('error', 'GPS missing'), motion: 'Parked', missing: 0, live: false }).fault, null);
});

test('the tag is put in words for screen readers', () => {
    assert.equal(vanStateLabel('Van 1', state({ motion: 'Driving · 42 km/h' })), 'Van 1, driving');
    assert.equal(vanStateLabel('Van 3', state({ missing: 2 })), 'Van 3, parked, 2 tools missing');
    assert.equal(vanStateLabel('Van 4', state({ missing: 1, health: health('error', 'RFID reader missing') })), 'Van 4, parked, 1 tool missing, sensor fault: RFID reader missing');
    assert.equal(vanStateLabel('Van 5', state({ health: health('offline', 'Offline') })), 'Van 5, offline');
    assert.equal(vanStateLabel('Van 6', state({ motion: null })), 'Van 6');
});

test('missing tools are counted per van', () => {
    assert.deepEqual(missingByVan([{ vanId: 'a' }, { vanId: 'b' }, { vanId: 'a' }]), { a: 2, b: 1 });
    assert.deepEqual(missingByVan([]), {});
});
