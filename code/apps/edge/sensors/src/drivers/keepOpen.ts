import type { SerialPort } from 'serialport';

/** Opens the port, and opens it again if the sensor was missing or unplugged. */
export function keepOpen(port: SerialPort): void {
    port.on('error', error => console.error(error.message));
    port.open();
    setInterval(() => port.isOpen || port.open(), 5000);
}
