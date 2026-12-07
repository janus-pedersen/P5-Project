import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { SerialPort, SerialPortMock } from 'serialport';
import { readGps } from '../src/drivers/gps';
import { keepOpen } from '../src/drivers/keepOpen';
import { readRfid } from '../src/drivers/rfid';
import { UBLOX_SETTINGS, ubx } from '../src/drivers/ublox';

const RMC = '$GPRMC,134349.00,A,5704.1234,N,00955.5000,E,10.0,84.4,031226,,,A*55\r\n';
const GSA = '$GPGSA,A,3,01,02,03,04,,,,,,,,,2.00,1.20,1.60*00\r\n';
const NO_POSITION = '$GPRMC,134349.00,V,,,,,,,031226,,,N*71\r\n';
const GSA_2D = withChecksum('GPGSA,A,2,01,02,03,,,,,,,,,,2.00,1.20,1.60');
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
const say = (data: string | Buffer) => mockPort.port?.emitData(data);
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

test('GPS: gives time, position, accuracy, speed and heading', async () => {
    const onTime = mock.fn();
    const onReading = mock.fn();
    readGps(port, onTime, onReading);
    await open();
    say(GSA + RMC);
    await settle();

    assert.equal(onTime.mock.calls[0].arguments[0].toISOString(), '2026-12-03T13:43:49.000Z');
    const { latitude, longitude, accuracy, speed, heading } = onReading.mock.calls[0].arguments[0];
    assert.ok(Math.abs(latitude - 57.068723) < 0.000001);
    assert.ok(Math.abs(longitude - 9.925) < 0.000001);
    assert.ok(Math.abs(speed - 5.144444) < 0.000001);
    assert.equal(heading, 84.4);
    assert.equal(accuracy, 3);
});

test('GPS: gives only the time when there is no position', async () => {
    const onTime = mock.fn();
    const onReading = mock.fn();
    readGps(port, onTime, onReading);
    await open();
    say(NO_POSITION);
    await settle();

    assert.equal(onTime.mock.callCount(), 1);
    assert.equal(onReading.mock.callCount(), 0);
});

test('GPS: ignores damaged and cut-off messages and times without a date', async () => {
    const onTime = mock.fn();
    readGps(port, onTime, () => undefined);
    await open();
    say(RMC.replace('5704', '5804'));
    await settle();
    say('$GPRMC,1*00\r\n');
    await settle();
    say('$GPRMC,134349.00,V,,,,,,,,,,N*47\r\n');
    await settle();
    assert.equal(onTime.mock.callCount(), 0);

    say(RMC);
    await settle();
    assert.equal(onTime.mock.callCount(), 1);
});

test('GPS: sets up the module for driving each time the port opens', async () => {
    readGps(port, () => undefined, () => undefined);
    await open();
    await settle();
    assert.equal(mockPort.port?.recording.toString('hex'), UBLOX_SETTINGS.toString('hex'));
    // The UBX checksum matches the published u-blox example for CFG-RATE at 5 Hz
    assert.equal(ubx(0x06, 0x08, [0xc8, 0x00, 0x01, 0x00, 0x01, 0x00]).toString('hex'), 'b56206080600c80001000100de6a');

    const hex = UBLOX_SETTINGS.toString('hex');
    // CFG-NAV5: automotive, 10 degree elevation, PDOP 10.0, 50 m accuracy mask, hold below 0.8 m/s
    const nav5 = hex.slice(hex.indexOf('b5620624') + 12, hex.indexOf('b5620624') + 12 + 72);
    assert.equal(nav5.slice(0, 6), '530004');
    assert.equal(nav5.slice(24, 26), '0a');
    assert.equal(nav5.slice(28, 32), '6400');
    assert.equal(nav5.slice(36, 40), '3200');
    assert.equal(nav5.slice(44, 46), '50');
    // CFG-SBAS: only the EGNOS satellites PRN 121, 123 and 136 (bits 1, 3 and 16)
    assert.ok(hex.includes('b56206160800' + '01030300' + '0a000100'));
});

test('GPS: uses the error estimate from the module as the accuracy', async () => {
    const onReading = mock.fn();
    readGps(port, () => undefined, onReading);
    await open();
    say(GSA + GST + RMC);
    await settle();
    assert.equal(onReading.mock.calls[0].arguments[0].accuracy, 5);
});

test('GPS: skips 2D fixes, which see too few satellites', async () => {
    const onTime = mock.fn();
    const onReading = mock.fn();
    readGps(port, onTime, onReading);
    await open();
    say(GSA_2D + RMC);
    await settle();
    assert.equal(onTime.mock.callCount(), 1);
    assert.equal(onReading.mock.callCount(), 0);
});

test('GPS: reads a message right after a binary reply from the module', async () => {
    const onReading = mock.fn();
    readGps(port, () => undefined, onReading);
    await open();
    // UBX-ACK-ACK for CFG-NAV5 contains a dollar sign byte
    say(Buffer.concat([Buffer.from('b562050102000624325b', 'hex'), Buffer.from(GSA + RMC)]));
    await settle();
    assert.equal(onReading.mock.callCount(), 1);
});

test('RFID: asks for tags and gives every tag', async () => {
    const onReading = mock.fn();
    readRfid(port, onReading);
    await open();
    mock.timers.tick(200);
    await settle();
    assert.equal(mockPort.port?.recording.toString('hex'), 'aa0022000022dd');

    say(Buffer.from(TAG + NO_TAG + OTHER_TAG, 'hex'));
    await settle();
    assert.deepEqual(
        onReading.mock.calls.map(call => call.arguments[0]),
        [
            { epc: '526173706265727279320000', rssi: -53 },
            { epc: 'E280689400005008CA67E85C', rssi: -60 }
        ]
    );
});

test('opens the port again when the sensor was unplugged', async () => {
    const onReading = mock.fn();
    readRfid(port, onReading);
    await open();
    port.close();
    while (port.isOpen) await wait();

    mock.timers.tick(5000);
    while (!port.isOpen) await wait();
    say(Buffer.from(TAG, 'hex'));
    await settle();
    assert.equal(onReading.mock.callCount(), 1);
});

test('keeps trying when the sensor is missing', async () => {
    SerialPortMock.binding.reset();
    keepOpen(port);
    await settle();
    assert.equal(port.isOpen, false);

    SerialPortMock.binding.createPort('/dev/mock');
    mock.timers.tick(5000);
    await settle();
    assert.equal(port.isOpen, true);
});
