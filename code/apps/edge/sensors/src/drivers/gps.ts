import { GPS } from 'gps';
import type { SerialPort } from 'serialport';
import type { GpsReading } from './types';
import { UBLOX_SETTINGS } from './ublox';

/** Roughly how many metres of error one unit of HDOP gives on our GPS, when it gives no estimate. */
const METRES_PER_HDOP = 2.5;
/** A GST error estimate older than this belongs to an earlier fix. */
const ERROR_ESTIMATE_AGE = 2000;
/** NMEA messages are at most 82 characters; anything longer is noise. */
const MAX_LINE = 512;

export function readGps(
    port: SerialPort,
    onTime: (time: Date) => void,
    onReading: (reading: GpsReading) => void
): void {
    const gps = new GPS();
    let error: { metres: number; at: number } | undefined;

    // The module forgets its settings without power, so send them every time the port opens
    port.on('open', () => port.write(UBLOX_SETTINGS));

    gps.on('GST', ({ valid, latitudeError, longitudeError }) => {
        if (!valid || latitudeError === null || longitudeError === null) return;
        error = { metres: Math.hypot(latitudeError, longitudeError), at: performance.now() };
    });

    gps.on('RMC', ({ valid, raw, time, status, lat, lon, speed, track }) => {
        const date = raw.split(',')[9];
        if (!valid || !time || !date) return;
        onTime(time);

        if (status !== 'active' || lat === null || lon === null) return;
        // A 2D fix sees too few satellites and guesses the altitude, so its position can be far off
        if (gps.state.fix === '2D') return;
        const estimate = error && performance.now() - error.at < ERROR_ESTIMATE_AGE ? error.metres : undefined;
        onReading({
            latitude: lat,
            longitude: lon,
            accuracy: estimate ?? (gps.state.hdop ? gps.state.hdop * METRES_PER_HDOP : undefined),
            speed: speed === null ? undefined : speed / 3.6, // from km/h
            heading: track === null ? undefined : track % 360
        });
    });

    // The module's binary replies to our settings arrive between the text messages,
    // so each message starts at its last '$' on the line
    let buffer = '';
    port.on('data', (bytes: Buffer) => {
        const lines = (buffer + bytes.toString('latin1')).split('\n');
        buffer = (lines.pop() ?? '').slice(-MAX_LINE);
        for (const line of lines) {
            const start = line.lastIndexOf('$');
            if (start < 0) continue;
            try {
                gps.update(line.slice(start).replace(/\r$/, ''));
            } catch {
                // The message was cut off or damaged, so wait for the next one
            }
        }
    });
}
