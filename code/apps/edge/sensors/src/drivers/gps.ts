import { GPS } from 'gps';
import { ReadlineParser, type SerialPort } from 'serialport';
import type { GpsReading } from './types';
import { UBLOX_SETTINGS } from './ublox';

/** Roughly how many metres of error one unit of HDOP gives on our GPS, when it gives no estimate. */
const METRES_PER_HDOP = 2.5;

/** Bad fixes (2D, or worse than 50 m) are marked invalid by the module itself, see ublox.ts. */
export function readGps(
    port: SerialPort,
    onTime: (time: Date) => void,
    onReading: (reading: GpsReading) => void
): void {
    const gps = new GPS();
    let errorMetres: number | undefined;

    // The module forgets its settings without power, so send them every time the port opens
    port.on('open', () => port.write(UBLOX_SETTINGS));

    gps.on('GST', ({ valid, latitudeError, longitudeError }) => {
        if (valid && latitudeError !== null && longitudeError !== null) {
            errorMetres = Math.hypot(latitudeError, longitudeError);
        }
    });

    gps.on('RMC', ({ valid, raw, time, status, lat, lon, speed, track }) => {
        const date = raw.split(',')[9];
        if (!valid || !time || !date) return;
        onTime(time);

        if (status !== 'active' || lat === null || lon === null) return;
        const hdop = gps.state.hdop;
        onReading({
            latitude: lat,
            longitude: lon,
            accuracy: errorMetres ?? (hdop ? hdop * METRES_PER_HDOP : undefined),
            speed: speed === null ? undefined : speed / 3.6, // from km/h
            heading: track === null ? undefined : track % 360
        });
        // Each estimate is used once, so a stale one is never used if GST stops
        errorMetres = undefined;
    });

    // The module's binary replies to our settings arrive between the text messages,
    // so each message starts at its last '$' on the line
    port.pipe(new ReadlineParser({ encoding: 'latin1' })).on('data', (line: string) => {
        const start = line.lastIndexOf('$');
        if (start < 0) return;
        try {
            gps.update(line.slice(start).replace(/\r$/, ''));
        } catch {
            // The message was cut off or damaged, so wait for the next one
        }
    });
}
