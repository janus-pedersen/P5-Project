import assert from 'node:assert/strict';
import { afterEach, mock, test } from 'node:test';
import { drizzle } from 'drizzle-orm/node-sqlite';
import { migrate } from 'drizzle-orm/node-sqlite/migrator';
import { packets } from '../src/db/schema';
import { upload } from '../src/upload';

const URL = 'https://server/device/data';
const message = (n: number) => ({ type: 'ERROR_MESSAGE', timestamp: '2026-12-04T10:00:00.000Z', message: `${n}` }) as const;

function setup(count: number) {
    const db = drizzle(':memory:');
    migrate(db, { migrationsFolder: 'drizzle' });
    for (let n = 1; n <= count; n++) db.insert(packets).values({ type: 'ERROR_MESSAGE', payload: message(n) }).run();
    return db;
}

/** What the server answers when it saved the packets. */
const saved = () => Response.json({ success: true });

const sent = (call: { arguments: unknown[] }) => JSON.parse((call.arguments[1] as RequestInit).body as string).packets;

afterEach(() => mock.restoreAll());

test('sends the packets with their number as the counter, and only once', async () => {
    const db = setup(2);
    const fetch = mock.method(globalThis, 'fetch', async () => saved());

    assert.equal(await upload(db, URL), false);
    await upload(db, URL);

    assert.equal(fetch.mock.callCount(), 1);
    assert.deepEqual(sent(fetch.mock.calls[0]), [
        { ...message(1), counter: 1 },
        { ...message(2), counter: 2 }
    ]);
});

test('sends at most 100 packets at a time, oldest first', async () => {
    const db = setup(150);
    const fetch = mock.method(globalThis, 'fetch', async () => saved());

    assert.equal(await upload(db, URL), true);
    assert.equal(await upload(db, URL), false);

    assert.equal(sent(fetch.mock.calls[0]).length, 100);
    assert.equal(sent(fetch.mock.calls[1])[0].counter, 101);
});

test('keeps the packets after no internet or an error answer, and never reuses a counter', async () => {
    const db = setup(1);
    mock.method(globalThis, 'fetch', async () => {
        throw new TypeError('fetch failed');
    });
    await assert.rejects(upload(db, URL));
    mock.method(globalThis, 'fetch', async () => new Response('Unauthorized', { status: 401 }));
    await assert.rejects(upload(db, URL), /401/);

    const fetch = mock.method(globalThis, 'fetch', async () => saved());
    await upload(db, URL);
    db.delete(packets).run();
    db.insert(packets).values({ type: 'ERROR_MESSAGE', payload: message(2) }).run();
    await upload(db, URL);

    assert.deepEqual(fetch.mock.calls.map(sent).flat().map(packet => packet.counter), [1, 2]);
});

test('keeps the packets when something other than the server answers 200', async () => {
    const db = setup(1);
    for (const answer of ['<!doctype html>Sign in to the Wi-Fi', '', '{}', '{"success":false}', 'null']) {
        mock.method(globalThis, 'fetch', async () => new Response(answer));
        await assert.rejects(upload(db, URL), /Not an answer from the server/);
    }

    const fetch = mock.method(globalThis, 'fetch', async () => saved());
    await upload(db, URL);
    assert.equal(sent(fetch.mock.calls[0]).length, 1);
});
