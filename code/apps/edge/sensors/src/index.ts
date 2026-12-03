import { SerialPort } from 'serialport';
import { readGps } from './drivers/gps';
import { keepOpen } from './drivers/keepOpen';
import { readRfid } from './drivers/rfid';
import { Sender } from './sender';

const GPS_PORT = '/dev/ttyAMA0';
const RFID_PORT = '/dev/serial/by-id/usb-1a86_USB_Serial-if00-port0';

const sender = new Sender(`${process.env.SYNC_URL}/readings`);
const gps = new SerialPort({ path: GPS_PORT, baudRate: 9600, autoOpen: false });
const rfid = new SerialPort({ path: RFID_PORT, baudRate: 115200, autoOpen: false });

readGps(
    gps,
    time => sender.setTime(time),
    reading => sender.add('GPS', reading)
);
readRfid(rfid, reading => sender.add('RFID', reading));
keepOpen(gps);
keepOpen(rfid);
setInterval(() => sender.send(), 1000);

// Docker sends this when it stops the container
process.once('SIGTERM', () => process.exit());
