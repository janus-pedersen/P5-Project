import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { SerialPort, SerialPortMock } from 'serialport';
import { readGps } from '../src/drivers/gps';
import { keepOpen } from '../src/drivers/keepOpen';
import { readRfid } from '../src/drivers/rfid';
import type { GpsReading, RfidReading } from '../src/drivers/types';
import { UBLOX_SETTINGS, ubx } from '../src/drivers/ublox';

const RMC = '$GPRMC,134349.00,A,5704.1234,N,00955.5000,E,10.0,84.4,031226,,,A*55\r\n';
const NO_POSITION = '$GPRMC,134349.00,V,,,,,,,031226,,,N*71\r\n';
const GST = withChecksum('GPGST,134349.00,2.1,3.0,2.0,45.0,3.0,4.0,5.0');

function withChecksum(body: string): string {
    let sum = 0;
    for (const character of body) sum ^= character.charCodeAt(0);
    return `$${body}*${sum.toString(16).toUpperCase().padStart(2, '0')}\r\n`;
}

const TAG = 'aa02220011cb3000526173706265727279320000123400dd';
const OTHER_TAG = 'aa02220011c43000e280689400005008ca67e85c123400dd';
const NO_TAG = 'aa01ff00011516dd';

let mockPort: SerialPortMock;
let port: SerialPort;
const wait = () => new Promise(resolve => setImmediate(resolve));

beforeEach(async () => {
    mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
    mock.method(console, 'error', () => undefined);
    SerialPortMock.binding.createPort('/dev/mock', { record: true });
    mockPort = new SerialPortMock({ path: '/dev/mock', baudRate: 9600, autoOpen: false });
    port = mockPort as unknown as SerialPort;
});

afterEach(() => {
    mock.timers.reset();
    mock.restoreAll();
    SerialPortMock.binding.reset();
});

async function open() {
    keepOpen(port);
    while (!port.isOpen) await wait();
}

async function settle() {
    for (let i = 0; i < 20; i++) await wait();
    mock.timers.tick(20);
    for (let i = 0; i < 20; i++) await wait();
}

/** The sensor sends this data. */
async function say(data: string | Buffer) {
    mockPort.port?.emitData(data);
    await settle();
}

/** Reads the GPS, and collects the times and readings it gives. */
async function openGps() {
    const times: string[] = [];
    const readings: GpsReading[] = [];
    readGps(port, time => times.push(time.toISOString()), reading => readings.push(reading));
    await open();
    return { times, readings };
}

async function openRfid() {
    const readings: RfidReading[] = [];
    readRfid(port, reading => readings.push(reading));
    await open();
    return readings;
}

const sentToSensor = () => mockPort.port?.recording.toString('hex');

test('GPS: gives time, position, accuracy, speed and heading', async () => {
    const { times, readings } = await openGps();
    await say(RMC);
    assert.deepEqual(times, ['2026-12-03T13:43:49.000Z']);
    const [{ latitude, longitude, accuracy, speed, heading }] = readings;
    assert.equal(latitude.toFixed(6), '57.068723');
    assert.equal(longitude.toFixed(6), '9.925000');
    assert.equal(speed?.toFixed(3), '5.144'); // 10 knots in metres per second
    assert.equal(heading, 84.4);
    assert.equal(accuracy, undefined); // no error estimate yet
});

test('GPS: gives only the time when there is no position', async () => {
    const { times, readings } = await openGps();
    await say(NO_POSITION);
    assert.equal(times.length, 1);
    assert.equal(readings.length, 0);
});

test('GPS: ignores damaged and cut-off messages and times without a date', async () => {
    const { times } = await openGps();
    await say(RMC.replace('5704', '5804'));
    await say('$GPRMC,1*00\r\n');
    await say('$GPRMC,134349.00,V,,,,,,,,,,N*47\r\n');
    assert.equal(times.length, 0);
    await say(RMC);
    assert.equal(times.length, 1);
});

test('GPS: sends the settings when the module is not sending error estimates', async () => {
    await openGps();
    await say((RMC + GST).repeat(10));
    assert.equal(sentToSensor(), '');
    await say(RMC.repeat(10));
    assert.equal(sentToSensor(), UBLOX_SETTINGS.toString('hex'));
});

test('GPS: builds UBX messages with the right checksum', () => {
    // The published u-blox example for CFG-RATE at 5 Hz
    assert.equal(ubx(0x06, 0x08, Buffer.from('c80001000100', 'hex')).toString('hex'), 'b56206080600c80001000100de6a');
});

test('GPS: uses each error estimate from the module once as the accuracy', async () => {
    const { readings } = await openGps();
    // The module sends GST after RMC, so a reading has the estimate from the second before
    await say(RMC + GST + RMC + RMC);
    assert.deepEqual(
        readings.map(reading => reading.accuracy),
        [undefined, 5, undefined]
    );
});

test('GPS: reads a message right after a binary reply from the module', async () => {
    const { readings } = await openGps();
    // UBX-ACK-ACK for CFG-NAV5 contains a dollar sign byte
    await say(Buffer.concat([Buffer.from('b562050102000624325b', 'hex'), Buffer.from(RMC)]));
    assert.equal(readings.length, 1);
});

test('RFID: asks for tags and gives every tag', async () => {
    const readings = await openRfid();
    mock.timers.tick(200);
    await settle();
    assert.equal(sentToSensor(), 'aa0022000022dd');

    await say(Buffer.from(TAG + NO_TAG + OTHER_TAG, 'hex'));
    assert.deepEqual(readings, [
        { epc: '526173706265727279320000', rssi: -53 },
        { epc: 'E280689400005008CA67E85C', rssi: -60 }
    ]);
});

test('opens the port again when the sensor was unplugged', async () => {
    const readings = await openRfid();
    port.close();
    while (port.isOpen) await wait();

    mock.timers.tick(5000);
    while (!port.isOpen) await wait();
    await say(Buffer.from(TAG, 'hex'));
    assert.equal(readings.length, 1);
});
