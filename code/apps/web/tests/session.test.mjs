import { test } from 'node:test';
import assert from 'node:assert/strict';

const { isSignedOutResponse, sessionFetch, isSignedOut } = await import('../src/lib/session.ts');

test('an expired Cloudflare Access sign-in is recognised, other answers are not', () => {
    assert.equal(isSignedOutResponse({ status: 401, type: 'basic' }), true);
    assert.equal(isSignedOutResponse({ status: 0, type: 'opaqueredirect' }), true);
    assert.equal(isSignedOutResponse({ status: 200, type: 'basic' }), false);
    assert.equal(isSignedOutResponse({ status: 500, type: 'basic' }), false);
});

test('requests ask Access for a 401 and do not follow its redirect', async () => {
    const original = globalThis.fetch;
    let seen;
    globalThis.fetch = async (input, init) => { seen = init; return new Response(null, { status: 401 }); };
    try {
        await sessionFetch('/api/tool', { headers: { 'Content-Type': 'application/json' } });
    } finally { globalThis.fetch = original; }
    assert.equal(seen.headers.get('X-Requested-With'), 'XMLHttpRequest');
    assert.equal(seen.headers.get('Content-Type'), 'application/json');
    assert.equal(seen.redirect, 'manual');
    assert.equal(isSignedOut(), true);
});
