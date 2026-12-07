import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { Sender } from '../src/sender';

const TAG = { epc: 'E280', rssi: -53 };
const NOON = new Date('2026-12-03T12:00:00Z');

let uptime: number;
let sender: Sender;
const fetchMock = () => globalThis.fetch as unknown as ReturnType<typeof mock.fn>;
const sent = () =>
    fetchMock().mock.calls.map(call => JSON.parse(Object(call.arguments[1]).body).readings);

beforeEach(() => {
    uptime = 60_000;
    sender = new Sender('http://sync:8080/readings');
    mock.method(performance, 'now', () => uptime);
    mock.method(console, 'error', () => undefined);
    mock.method(globalThis, 'fetch', async () => new Response());
});

afterEach(() => mock.restoreAll());

test('sends a reading once, with its time', async () => {
    sender.setTime(NOON);
    sender.add('RFID', TAG);
    await sender.send();
    await sender.send();

    assert.equal(fetchMock().mock.calls[0].arguments[0], 'http://sync:8080/readings');
    assert.deepEqual(sent(), [[{ type: 'RFID', ...TAG, timestamp: '2026-12-03T12:00:00.000Z' }]]);
});

test('keeps the readings until the GPS gives the time', async () => {
    sender.add('RFID', TAG);
    await sender.send();
    assert.equal(sent().length, 0);

    uptime += 60_000;
    sender.setTime(NOON);
    await sender.send();
    assert.equal(sent()[0][0].timestamp, '2026-12-03T11:59:00.000Z');
});

test('counts on from the last GPS time when there is no signal', async () => {
    sender.setTime(NOON);
    uptime += 3_600_000;
    sender.add('RFID', TAG);
    await sender.send();
    assert.equal(sent()[0][0].timestamp, '2026-12-03T13:00:00.000Z');
});

test('sends again when there is no connection or the answer is an error', async () => {
    sender.setTime(NOON);
    sender.add('RFID', TAG);
    fetchMock().mock.mockImplementationOnce(async () => Promise.reject(new Error('offline')), 0);
    fetchMock().mock.mockImplementationOnce(async () => new Response(null, { status: 500 }), 1);
    for (let i = 0; i < 4; i++) await sender.send();

    assert.equal(sent().length, 3);
    assert.deepEqual(sent()[2], sent()[0]);
});

test('keeps readings that arrive while sending', async () => {
    sender.setTime(NOON);
    sender.add('RFID', TAG);
    const sending = sender.send();
    sender.add('GPS', { latitude: 57, longitude: 9 });
    await sending;
    await sender.send();
    assert.deepEqual(
        sent().map(readings => readings.map((reading: { type: string }) => reading.type)),
        [['RFID'], ['GPS']]
    );
});

test('waits for an answer before sending again, so the readings stay in order', async () => {
    let answer: (response: Response) => void = () => undefined;
    mock.method(globalThis, 'fetch', () => new Promise<Response>(resolve => (answer = resolve)));
    sender.setTime(NOON);
    sender.add('RFID', TAG);
    const first = sender.send();
    sender.add('RFID', TAG);
    await sender.send();
    assert.equal(fetchMock().mock.callCount(), 1);

    answer(new Response());
    await first;
    const second = sender.send();
    assert.equal(fetchMock().mock.callCount(), 2);
    answer(new Response());
    await second;
});

const STATUS = { firmware: 'abc', gps: 'NO_FIX', rfid: 'OK' } as const;
const body = (n: number) => JSON.parse(Object(fetchMock().mock.calls[n].arguments[1]).body);

test('sends the status every time, also before the GPS gives the time, and keeps the readings', async () => {
    sender.add('RFID', TAG);
    await sender.send(STATUS);
    assert.deepEqual(body(0), { readings: [], status: STATUS });

    sender.setTime(NOON);
    await sender.send(STATUS);
    assert.equal(body(1).readings.length, 1);
    assert.equal(body(1).status.timestamp, '2026-12-03T12:00:00.000Z');
});

test('does not send the status again after an error, but keeps the readings', async () => {
    sender.setTime(NOON);
    sender.add('RFID', TAG);
    fetchMock().mock.mockImplementationOnce(async () => new Response(null, { status: 500 }), 0);
    await sender.send(STATUS);
    await sender.send();
    assert.equal(body(1).readings.length, 1);
    assert.equal(body(1).status, undefined);
});
