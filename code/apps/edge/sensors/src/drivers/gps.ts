import { GPS } from 'gps';
import { ReadlineParser, type SerialPort } from 'serialport';
import type { GpsReading } from './types';
import { UBLOX_SETTINGS } from './ublox';

/**
 * The module sends an error estimate (GST) every second only once it has our settings. Without one
 * for this many seconds it has started without them, or lost them in a power dip, so we send them again.
 */
const SECONDS_WITHOUT_SETTINGS = 10;

/** Bad fixes (2D, or worse than 50 m) are marked invalid by the module itself, see ublox.ts. */
export function readGps(
    port: SerialPort,
    onTime: (time: Date) => void,
    onReading: (reading: GpsReading) => void,
    onMessage: () => void = () => undefined
): void {
    const gps = new GPS();
    let secondsWithoutEstimate = 0;
    let errorMetres: number | undefined;

    gps.on('GST', ({ valid, latitudeError, longitudeError }) => {
        if (!valid) return;
        secondsWithoutEstimate = 0;
        errorMetres = latitudeError !== null && longitudeError !== null ? Math.hypot(latitudeError, longitudeError) : undefined;
    });

    gps.on('RMC', ({ valid, raw, time, status, lat, lon, speed, track }) => {
        if (!valid) return;
        onMessage();
        if (++secondsWithoutEstimate % SECONDS_WITHOUT_SETTINGS === 0) port.write(UBLOX_SETTINGS);

        // Without a date, the time is a guess from the clock of the Pi
        if (!time || !raw.split(',')[9]) return;
        onTime(time);

        if (status !== 'active' || lat === null || lon === null) return;
        onReading({
            latitude: lat,
            longitude: lon,
            accuracy: errorMetres,
            speed: speed === null ? undefined : speed / 3.6, // from km/h
            heading: track === null ? undefined : track % 360
        });
        // GST can come after RMC, so this may be the last second's estimate; each is used only once
        errorMetres = undefined;
    });

    // The module's binary replies to our settings arrive between the text messages,
    // so each message starts at its last '$' on the line (the parser ignores lines without one)
    port.pipe(new ReadlineParser({ encoding: 'latin1' })).on('data', (line: string) => {
        try {
            gps.update(line.slice(line.lastIndexOf('$')));
        } catch {
            // The message was cut off or damaged, so wait for the next one
        }
    });
}
