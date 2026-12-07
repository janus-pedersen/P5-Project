import type { GpsStateSchema, RfidStateSchema } from '@rfidtool/contract';
import type { z } from 'zod';

/** The GPS sends a message every second, so this long without one means it is missing or has no signal. */
const GPS_SILENT_AFTER = 10_000;

/** The state of the sensors, sent to the sync container with the readings. */
export interface SensorStatus {
    firmware: string;
    gps: z.infer<typeof GpsStateSchema>;
    rfid: z.infer<typeof RfidStateSchema>;
}

/** Keeps track of when the GPS last sent a message and a fix. */
export class GpsHealth {
    private lastMessage = -Infinity;
    private lastFix = -Infinity;

    message(now = performance.now()): void {
        this.lastMessage = now;
    }

    fix(now = performance.now()): void {
        this.lastFix = now;
    }

    state(now = performance.now()): SensorStatus['gps'] {
        if (now - this.lastFix < GPS_SILENT_AFTER) return 'OK';
        if (now - this.lastMessage < GPS_SILENT_AFTER) return 'NO_FIX';
        return 'NO_DATA';
    }
}
