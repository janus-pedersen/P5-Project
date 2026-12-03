import { GPS } from 'gps';
import type { SerialPort } from 'serialport';
import type { GpsReading } from './types';

/** Roughly how many metres of error one unit of HDOP gives on our GPS. */
const METRES_PER_HDOP = 2.5;

export function readGps(
    port: SerialPort,
    onTime: (time: Date) => void,
    onReading: (reading: GpsReading) => void
): void {
    const gps = new GPS();

    gps.on('RMC', ({ valid, raw, time, status, lat, lon, speed, track }) => {
        const date = raw.split(',')[9];
        if (!valid || !time || !date) return;
        onTime(time);

        if (status !== 'active' || lat === null || lon === null) return;
        onReading({
            latitude: lat,
            longitude: lon,
            accuracy: gps.state.hdop ? gps.state.hdop * METRES_PER_HDOP : undefined,
            speed: speed === null ? undefined : speed / 3.6, // from km/h
            heading: track === null ? undefined : track % 360
        });
    });

    port.on('data', (bytes: Buffer) => {
        try {
            gps.updatePartial(bytes.toString());
        } catch {
            // The message was cut off, so wait for the next one
        }
    });
}
