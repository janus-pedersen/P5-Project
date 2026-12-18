import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { drizzle } from 'drizzle-orm/node-sqlite';
import { migrate } from 'drizzle-orm/node-sqlite/migrator';
import { packets } from '../src/db/schema';
import { upload } from '../src/upload';

const PACKET = { type: 'ERROR_MESSAGE', timestamp: '2026-12-04T10:00:00.000Z', message: 'test' } as const;
const saved = () => Response.json({ success: true });

let db: ReturnType<typeof drizzle>;
/** What was sent to the server, and what it answers. */
let sent: { counter: number }[][];
let answer: () => Response;

const add = (count: number) => {
    for (let n = 0; n < count; n++) db.insert(packets).values({ type: PACKET.type, payload: PACKET }).run();
};
const send = () => upload(db, 'https://server/device/data');
const counters = () => sent.map(batch => batch.map(packet => packet.counter));

beforeEach(() => {
    db = drizzle(':memory:');
    migrate(db, { migrationsFolder: 'drizzle' });
    sent = [];
    answer = saved;
    mock.method(globalThis, 'fetch', async (_url: string, { body }: { body: string }) => {
        sent.push(JSON.parse(body).packets);
        return answer();
    });
});

afterEach(() => mock.restoreAll());

test('sends each packet once with its number as the counter, at most 100 at a time, oldest first', async () => {
    add(150);
    assert.equal(await send(), true);
    assert.equal(await send(), false);
    await send(); // nothing left to send

    const numbers = Array.from({ length: 150 }, (_, n) => n + 1);
    assert.deepEqual(counters(), [numbers.slice(0, 100), numbers.slice(100)]);
    assert.deepEqual(sent[0][0], { ...PACKET, counter: 1 });
});

test('keeps the packets after no internet or an error answer, and never reuses a counter', async () => {
    add(1);
    answer = () => {
        throw new TypeError('fetch failed');
    };
    await assert.rejects(send());
    answer = () => new Response('Unauthorized', { status: 401 });
    await assert.rejects(send(), /401/);
    answer = saved;
    await send();

    db.delete(packets).run();
    add(1);
    await send();
    assert.deepEqual(counters(), [[1], [1], [1], [2]]);
});

test('keeps the packets when something other than the server answers 200', async () => {
    add(1);
    for (const text of ['<!doctype html>Sign in to the Wi-Fi', '', '{}', '{"success":false}', 'null']) {
        answer = () => new Response(text);
        await assert.rejects(send(), /Not an answer from the server/);
    }
    answer = saved;
    await send();
    assert.deepEqual(counters().at(-1), [1]);
});
