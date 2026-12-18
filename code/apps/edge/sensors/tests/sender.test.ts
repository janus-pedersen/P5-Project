import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { Sender } from '../src/sender';

const URL = 'http://sync:8080/readings';
const TAG = { epc: 'E280', rssi: -53 };
const NOON = new Date('2026-12-03T12:00:00Z');
const STATUS = { firmware: 'abc', gps: 'NO_FIX', rfid: 'OK' } as const;

let sender: Sender;
let uptime: number;
/** What was sent to the sync container, and what it answers. */
let sent: { readings: object[]; status?: object }[];
let answer: () => Response | Promise<Response>;

beforeEach(() => {
    sender = new Sender(URL);
    uptime = 60_000;
    sent = [];
    answer = () => new Response();
    mock.method(performance, 'now', () => uptime);
    mock.method(console, 'error', () => undefined);
    mock.method(globalThis, 'fetch', async (url: string, { body }: { body: string }) => {
        assert.equal(url, URL);
        sent.push(JSON.parse(body));
        return answer();
    });
});

afterEach(() => mock.restoreAll());

test('keeps the readings until the GPS gives the time, and then sends them once', async () => {
    sender.add('RFID', TAG);
    await sender.send();
    assert.equal(sent.length, 0);

    uptime += 60_000;
    sender.setTime(NOON);
    await sender.send();
    await sender.send();
    assert.deepEqual(sent, [{ readings: [{ type: 'RFID', ...TAG, timestamp: '2026-12-03T11:59:00.000Z' }] }]);
});

test('sends again when there is no connection or the answer is an error', async () => {
    sender.setTime(NOON);
    sender.add('RFID', TAG);
    answer = () => Promise.reject(new Error('offline'));
    await sender.send();
    answer = () => new Response(null, { status: 500 });
    await sender.send();
    answer = () => new Response();
    await sender.send();
    await sender.send();

    assert.equal(sent.length, 3);
    assert.deepEqual(sent[2], sent[0]);
});

test('waits for an answer before sending again, so the readings stay in order', async () => {
    const { promise, resolve } = Promise.withResolvers<Response>();
    answer = () => promise;
    sender.setTime(NOON);
    sender.add('RFID', TAG);
    const first = sender.send();
    sender.add('RFID', TAG);
    await sender.send();
    assert.equal(sent.length, 1);

    resolve(new Response());
    await first;
    await sender.send();
    assert.equal(sent.length, 2);
});

test('sends the status every time, also before the GPS gives the time, and keeps the readings', async () => {
    sender.add('RFID', TAG);
    await sender.send(STATUS);
    assert.deepEqual(sent[0], { readings: [], status: STATUS });

    sender.setTime(NOON);
    await sender.send(STATUS);
    assert.equal(sent[1].readings.length, 1);
    assert.deepEqual(sent[1].status, { ...STATUS, timestamp: '2026-12-03T12:00:00.000Z' });
});
