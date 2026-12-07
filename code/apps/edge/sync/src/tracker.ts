import type { GpsFixSchema } from '@rfidtool/contract';
import type { z } from 'zod';
import type { NewPacket } from './db/schema';

/** A reading from the sensors container. */
export type Reading = { timestamp: string } & (
    | { type: 'GPS'; latitude: number; longitude: number; accuracy?: number; speed?: number; heading?: number }
    | { type: 'RFID'; epc: string; rssi: number }
);
export type Fix = z.infer<typeof GpsFixSchema>;

const GPS_DISTANCE = 20; // metres
const GPS_GAP = 5_000;
// Below this speed (metres per second) the van is standing still
const STOPPED = 1;
// A turn of this many degrees gets its own position, so the map can follow the road around corners
const TURN_ANGLE = 20;
const TURN_GAP = 2_000;
const TURN_DISTANCE = 10; // metres
// A parked van that shows up this far away has moved while the GPS was off
const JUMP_DISTANCE = 100; // metres
const TAG_READS = 2;
const TAG_GONE_AFTER = 60_000;
const FIRST_SNAPSHOT_AFTER = 60_000;
const SNAPSHOT_EVERY = 60 * 60_000;

/** Turns the readings into packets for the server. */
export class Tracker {
    private tags = new Map<string, { rssi: number; reads: number; lastSeen: number; fix?: Fix }>();
    private saved?: Fix;
    private nextSnapshot?: number;
    private moving = false;

    /** The last position is used for tag events, also when the GPS has no signal. */
    constructor(
        private readonly save: (packet: NewPacket) => void,
        private fix?: Fix
    ) {
        this.saved = fix;
    }

    add(reading: Reading): void {
        const { timestamp } = reading;
        const time = Date.parse(timestamp);

        if (reading.type === 'GPS') {
            const { latitude, longitude, accuracy, speed, heading } = reading;
            this.fix = { timestamp, coordinates: { latitude, longitude }, accuracy, speed, heading };
            if (this.shouldSave(this.fix)) {
                this.saved = this.fix;
                this.save({ type: 'GPS_UPDATE', ...this.fix });
            }
        } else {
            const tag = this.tags.get(reading.epc) ?? { rssi: reading.rssi, reads: 0, lastSeen: time };
            tag.rssi = reading.rssi;
            tag.lastSeen = time;
            tag.fix = this.fix;
            tag.reads++;
            this.tags.set(reading.epc, tag);
            // A single read may be a tag outside the van, so it must be read twice
            if (tag.reads === TAG_READS) this.tagEvent('ADDED', reading.epc, tag.rssi, timestamp, this.fix);
        }

        for (const [epc, tag] of this.tags) {
            if (time - tag.lastSeen < TAG_GONE_AFTER) continue;
            this.tags.delete(epc);
            // Uses the position where the tool was last seen, not where the van is now
            if (tag.reads >= TAG_READS) this.tagEvent('REMOVED', epc, tag.rssi, timestamp, tag.fix ?? this.fix);
        }

        // The first snapshot waits a minute, so all the tags have been read
        this.nextSnapshot ??= time + FIRST_SNAPSHOT_AFTER;
        if (time >= this.nextSnapshot) {
            this.nextSnapshot = time + SNAPSHOT_EVERY;
            const tags = [...this.tags].filter(([, tag]) => tag.reads >= TAG_READS);
            this.save({ type: 'RFID_TAG_SNAPSHOT', timestamp, tags: tags.map(([epc, { rssi }]) => ({ epc, rssi })) });
        }
    }

    /**
     * Saves a position every 5 seconds while driving, and at every turn, but none while parked:
     * a parked GPS wanders, and those positions would look like trips. Where the van stopped is
     * saved once when it arrives.
     */
    private shouldSave(fix: Fix): boolean {
        const last = this.saved;
        if (!last) return true;
        const elapsed = Date.parse(fix.timestamp) - Date.parse(last.timestamp);
        const distance = metres(last, fix);
        const stopped = fix.speed !== undefined && fix.speed < STOPPED;
        if (stopped) {
            const arrived = this.moving;
            this.moving = false;
            return arrived || (elapsed >= GPS_GAP && distance >= JUMP_DISTANCE);
        }
        if (fix.speed !== undefined) this.moving = true;
        if (elapsed >= GPS_GAP && distance >= GPS_DISTANCE) return true;
        const turned = fix.heading !== undefined && last.heading !== undefined && angle(fix.heading, last.heading) >= TURN_ANGLE;
        return turned && elapsed >= TURN_GAP && distance >= TURN_DISTANCE;
    }

    private tagEvent(event: 'ADDED' | 'REMOVED', epc: string, rssi: number, timestamp: string, gps?: Fix): void {
        // The server needs a position, which a new device may not have yet. The next snapshot has the tag.
        if (!gps) return;
        this.save({ type: 'RFID_TAG_EVENT', timestamp, event, tag: { epc, rssi }, gps });
    }
}

/** The distance between two positions, which is precise enough for short distances. */
function metres(a: Fix, b: Fix): number {
    const toRadians = Math.PI / 180;
    const x = (b.coordinates.longitude - a.coordinates.longitude) * Math.cos(a.coordinates.latitude * toRadians);
    const y = b.coordinates.latitude - a.coordinates.latitude;
    return Math.hypot(x, y) * toRadians * 6_371_000;
}

/** The difference between two headings in degrees, from 0 to 180. */
function angle(a: number, b: number): number {
    const difference = Math.abs(a - b) % 360;
    return difference > 180 ? 360 - difference : difference;
}
