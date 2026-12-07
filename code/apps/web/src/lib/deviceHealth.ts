import type { DeviceInfo } from './devices';

/**
 * A device saves its status every 15 minutes and uploads within seconds when it has internet,
 * so this long without hearing from it means it is turned off or has no internet.
 */
export const OFFLINE_AFTER = 20 * 60_000;

export type HealthLevel = 'ok' | 'warning' | 'error' | 'offline' | 'unknown';
export interface Health { level: HealthLevel; label: string; details: string[] }

const minutes = (ms: number) => Math.round(ms / 60_000);

/** A short time span, like "5 min", "3 h" or "2 days". */
export function duration(ms: number): string {
    const m = minutes(ms);
    if (m < 1) return 'less than a minute';
    if (m < 60) return `${m} min`;
    const hours = Math.round(m / 60);
    if (hours < 48) return `${hours} h`;
    return `${Math.round(hours / 24)} days`;
}

/** The firmware as a short git commit, or "dev" for a build on a laptop. */
export function shortVersion(version: string): string {
    return /^[0-9a-f]{40}$/i.test(version) ? version.slice(0, 7) : version;
}

/** Sums up whether the device is online and its sensors work, newest problem first. */
export function deviceHealth(device: DeviceInfo, now = Date.now()): Health {
    const { lastSeen, status } = device;
    const details: string[] = [];
    if (lastSeen !== undefined) details.push(`Last heard from ${duration(now - lastSeen)} ago`);
    if (lastSeen === undefined) return { level: 'unknown', label: 'No data', details: ['The server has not heard from this vehicle yet'] };
    if (now - lastSeen > OFFLINE_AFTER) return { level: 'offline', label: 'Offline', details: [...details, 'Turned off or without internet'] };
    if (!status) return { level: 'unknown', label: 'Online', details: [...details, 'Its software does not report health yet'] };

    details.push(`Running for ${duration(status.uptime * 1000)}`);
    if (status.unsent > 0) details.push(`${status.unsent} readings waiting to upload`);
    const { sensors } = status;
    if (!sensors) return { level: 'error', label: 'Sensors stopped', details: [...details, 'The program reading the GPS and RFID reader is not running'] };
    if (sensors.gps === 'NO_DATA') return { level: 'error', label: 'GPS missing', details: [...details, 'The GPS sends nothing; check its cable'] };
    if (sensors.rfid === 'DISCONNECTED') return { level: 'error', label: 'RFID reader missing', details: [...details, 'The RFID reader is unplugged'] };
    if (sensors.gps === 'NO_FIX') return { level: 'warning', label: 'No GPS signal', details: [...details, 'The GPS cannot see enough satellites'] };
    return { level: 'ok', label: 'OK', details };
}
