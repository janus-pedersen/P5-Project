import { InterByteTimeoutParser, type SerialPort } from 'serialport';
import type { RfidReading } from './types';

const SCAN = Buffer.from('aa0022000022dd', 'hex');

/** Start (aa02220011) | RSSI | PC | EPC | CRC and checksum | end (dd) */
const TAG = /aa02220011(..)....(.{24}).{6}dd/g;

export function readRfid(port: SerialPort, onReading: (reading: RfidReading) => void): void {
    setInterval(() => port.isOpen && port.write(SCAN), 200);

    // The answers to a scan come together, followed by a pause
    port.pipe(new InterByteTimeoutParser({ interval: 20 })).on('data', (bytes: Buffer) => {
        for (const [, rssi, epc] of bytes.toString('hex').matchAll(TAG)) {
            onReading({ epc: epc.toUpperCase(), rssi: parseInt(rssi, 16) - 256 });
        }
    });
}
