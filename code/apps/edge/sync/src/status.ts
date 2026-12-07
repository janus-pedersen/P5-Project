import type { DeviceStatusSchema } from '@rfidtool/contract';
import type { z } from 'zod';
import type { NewPacket } from './db/schema';

type Sensors = NonNullable<z.infer<typeof DeviceStatusSchema>['sensors']>;
/** The status from the sensors container, with the time from the GPS once it has one. */
export type SensorStatus = Sensors & { timestamp?: string };

/** The sensors send their status every second, so this long without one means they are not running. */
const SENSORS_SILENT_AFTER = 30_000;
/** Gives the sensors time to start before the first status is saved. */
const FIRST_STATUS_AFTER = 30_000;
/** Also without changes, so the server knows the device is online. */
const STATUS_EVERY = 15 * 60_000;
/** A GPS losing its signal in a tunnel, again and again, should not fill the database. */
const CHANGES_AT_MOST_EVERY = 60_000;

/** Saves a DEVICE_STATUS packet when the status changes, and every 15 minutes. */
export class StatusReporter {
    private sensors?: SensorStatus;
    private heard = -Infinity;
    /** The GPS time minus the clock of the Pi, which has no battery and can be wrong. */
    private clockOffset = 0;
    private saved?: { key: string; at: number };

    constructor(
        private readonly firmware: string,
        private readonly save: (packet: NewPacket) => void,
        private readonly unsent: () => number,
        private readonly uptime: () => number,
        private readonly started = Date.now()
    ) {}

    sensorStatus(status: SensorStatus, now = Date.now()): void {
        this.sensors = status;
        this.heard = now;
        if (status.timestamp) this.clockOffset = Date.parse(status.timestamp) - now;
        this.check(now);
    }

    /** Called regularly, also when the sensors are silent. */
    check(now = Date.now()): void {
        const sensors =
            this.sensors && now - this.heard < SENSORS_SILENT_AFTER
                ? { firmware: this.sensors.firmware, gps: this.sensors.gps, rfid: this.sensors.rfid }
                : null;
        if (!this.saved && !sensors && now - this.started < FIRST_STATUS_AFTER) return;
        const key = JSON.stringify([this.firmware, sensors]);
        const elapsed = now - (this.saved?.at ?? -Infinity);
        const changed = key !== this.saved?.key;
        if (!(changed && elapsed >= CHANGES_AT_MOST_EVERY) && elapsed < STATUS_EVERY) return;

        this.saved = { key, at: now };
        this.save({
            type: 'DEVICE_STATUS',
            timestamp: new Date(now + this.clockOffset).toISOString(),
            firmware: this.firmware,
            sensors,
            unsent: this.unsent(),
            uptime: Math.round(this.uptime())
        });
    }
}
