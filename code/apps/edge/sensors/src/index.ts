import { SerialPort } from 'serialport';
import { readGps } from './drivers/gps';
import { keepOpen } from './drivers/keepOpen';
import { readRfid } from './drivers/rfid';
import { Sender } from './sender';
import { GpsHealth } from './status';

// The second serial port of the Pi, on pins 32 and 33 (see the README)
const GPS_PORT = '/dev/ttyAMA4';
const RFID_PORT = '/dev/serial/by-id/usb-1a86_USB_Serial-if00-port0';
// Set when GitHub builds the image
const FIRMWARE = process.env.FIRMWARE_VERSION || 'dev';

const sender = new Sender(`${process.env.SYNC_URL}/readings`);
const gps = new SerialPort({ path: GPS_PORT, baudRate: 9600, autoOpen: false });
const rfid = new SerialPort({ path: RFID_PORT, baudRate: 115200, autoOpen: false });
const gpsHealth = new GpsHealth();

readGps(
    gps,
    time => sender.setTime(time),
    reading => {
        gpsHealth.fix();
        sender.add('GPS', reading);
    },
    () => gpsHealth.message()
);
readRfid(rfid, reading => sender.add('RFID', reading));
keepOpen(gps);
keepOpen(rfid);
// The RFID reader is on USB, so its port only opens while it is plugged in
setInterval(() => sender.send({ firmware: FIRMWARE, gps: gpsHealth.state(), rfid: rfid.isOpen ? 'OK' : 'DISCONNECTED' }), 1000);

// Docker sends this when it stops the container
process.once('SIGTERM', () => process.exit());
