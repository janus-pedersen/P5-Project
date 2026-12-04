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
const GPS_GAP = 10_000;
const TAG_READS = 2;
const TAG_GONE_AFTER = 60_000;
const FIRST_SNAPSHOT_AFTER = 60_000;
const SNAPSHOT_EVERY = 60 * 60_000;

/** Turns the readings into packets for the server. */
export class Tracker {
    private tags = new Map<string, { rssi: number; reads: number; lastSeen: number; fix?: Fix }>();
    private saved?: Fix;
    private nextSnapshot?: number;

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
            // Saves a position every 10 seconds while driving, but not while parked
            const last = this.saved;
            if (!last || (time - Date.parse(last.timestamp) >= GPS_GAP && metres(last, this.fix) >= GPS_DISTANCE)) {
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
