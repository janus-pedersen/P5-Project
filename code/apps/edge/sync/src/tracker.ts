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
const TURN_DISTANCE = 10; // metres
// A parked GPS wanders and can claim to move, so a parked van has only left once it is this far away
const LEAVE_DISTANCE = 40; // metres
// Below this speed (metres per second) the van has come to rest; faster, it is still rolling into its spot
const AT_REST = 0.5;
// The parking spot is saved again when the average of the fixes since the van came to rest has moved this far
const PARK_SHIFT = 1; // metres
// The average needs a few fixes, so a single wandering fix does not move the spot
const PARK_FIXES = 3;
// The accuracy used for a fix that has none, when averaging the parking spot
const UNKNOWN_ACCURACY = 10; // metres
/** A tag must still be read this long after the first read, so a tag passing by the van is not added. */
const TAG_CONFIRM_AFTER = 10_000;
/** A tag read only for a moment is forgotten after this long. */
const TAG_FORGET_AFTER = 60_000;
/** The reader often misses a tag in the van for a minute or two, so it takes longer to count as gone. */
const TAG_GONE_AFTER = 3 * 60_000;
/** A tool can only be left behind if the van has driven away from where it was last seen. */
const TAG_LEFT_DISTANCE = 100; // metres
/**
 * The Pi is turned on with the van, so a tool taken out while the van was off is missing at the start.
 * A tag from before the start that is not read within this time is removed, without waiting to drive away.
 */
const TAG_MISSING_AT_START_AFTER = 2 * 60_000;
const FIRST_SNAPSHOT_AFTER = 60_000;
const SNAPSHOT_EVERY = 60 * 60_000;

/** Positions summed by weight, and the best accuracy among them. */
type Average = { latitude: number; longitude: number; weight: number; accuracy: number; fixes: number };
const NO_AVERAGE: Average = { latitude: 0, longitude: 0, weight: 0, accuracy: Infinity, fixes: 0 };

type Tag = {
    rssi: number;
    firstSeen?: number;
    lastSeen?: number;
    confirmed: boolean;
    /** In the van before the start, and not read since. */
    fromBefore?: boolean;
    fix?: Fix;
};

/** Turns the readings into packets for the server. */
export class Tracker {
    private tags = new Map<string, Tag>();
    private saved?: Fix;
    private nextSnapshot?: number;
    /** The fixes since the van came to rest, summed for a weighted average. */
    private rest = NO_AVERAGE;

    /**
     * The last position is used for tag events, also when the GPS has no signal.
     * The tags in the van from before a restart are given, so they are not added again.
     */
    constructor(
        private readonly save: (packet: NewPacket) => void,
        private fix?: Fix,
        inVan: { epc: string; rssi: number }[] = []
    ) {
        this.saved = fix;
        for (const { epc, rssi } of inVan) this.tags.set(epc, { rssi, confirmed: true, fromBefore: true, fix });
    }

    add(reading: Reading): void {
        const { timestamp } = reading;
        const time = Date.parse(timestamp);

        if (reading.type === 'GPS') {
            const { latitude, longitude, accuracy, speed, heading } = reading;
            this.fix = { timestamp, coordinates: { latitude, longitude }, accuracy, speed, heading };
            this.rest = atRest(this.fix) ? addToAverage(this.rest, this.fix) : NO_AVERAGE;
            const fix = this.shouldSave(this.fix) ? this.fix : this.parkingSpot();
            if (fix) {
                this.saved = fix;
                this.save({ type: 'GPS_UPDATE', ...fix });
            }
        } else {
            const tag = this.tags.get(reading.epc) ?? { rssi: reading.rssi, confirmed: false };
            tag.firstSeen ??= time;
            tag.fromBefore = false;
            tag.rssi = reading.rssi;
            tag.lastSeen = time;
            tag.fix = this.fix;
            this.tags.set(reading.epc, tag);
            if (!tag.confirmed && time - tag.firstSeen >= TAG_CONFIRM_AFTER) {
                tag.confirmed = true;
                this.tagEvent('ADDED', reading.epc, tag.rssi, timestamp, this.fix);
            }
        }

        for (const [epc, tag] of this.tags) {
            // The tags from before a restart count as seen when the readings start again
            tag.lastSeen ??= time;
            const unseen = time - tag.lastSeen;
            if (!tag.confirmed) {
                if (unseen >= TAG_FORGET_AFTER) this.tags.delete(epc);
                continue;
            }
            // While the van is parked, a missing tag is most likely just not read, and the position is the same anyway
            const drivenAway = !tag.fix || !this.fix || metres(tag.fix, this.fix) >= TAG_LEFT_DISTANCE;
            const missingAtStart = tag.fromBefore && unseen >= TAG_MISSING_AT_START_AFTER;
            if (!missingAtStart && (unseen < TAG_GONE_AFTER || !drivenAway)) continue;
            this.tags.delete(epc);
            // Uses the position where the tool was last seen, not where the van is now
            this.tagEvent('REMOVED', epc, tag.rssi, timestamp, tag.fix ?? this.fix);
        }

        // The first snapshot waits a minute, so all the tags have been read
        this.nextSnapshot ??= time + FIRST_SNAPSHOT_AFTER;
        if (time >= this.nextSnapshot) {
            this.nextSnapshot = time + SNAPSHOT_EVERY;
            const tags = [...this.tags].filter(([, tag]) => tag.confirmed);
            this.save({ type: 'RFID_TAG_SNAPSHOT', timestamp, tags: tags.map(([epc, { rssi }]) => ({ epc, rssi })) });
        }
    }

    /**
     * Saves a position every 5 seconds while driving, and at every turn, but no raw fixes while parked:
     * a parked GPS wanders, and those positions would look like trips. Where the van stopped is
     * saved when it arrives, and then corrected from the average of the fixes while parked.
     */
    private shouldSave(fix: Fix): boolean {
        const last = this.saved;
        if (!last) return true;
        const distance = metres(last, fix);
        if (stopped(last)) return distance >= LEAVE_DISTANCE; // also when it moved while the GPS was off
        if (stopped(fix)) return true; // arrived
        const elapsed = Date.parse(fix.timestamp) - Date.parse(last.timestamp);
        const turned = fix.heading !== undefined && last.heading !== undefined && angle(fix.heading, last.heading) >= TURN_ANGLE;
        return (elapsed >= GPS_GAP && distance >= GPS_DISTANCE) || (turned && distance >= TURN_DISTANCE);
    }

    /**
     * While parked, the average of the fixes since the van came to rest, when it is a metre or more from the
     * saved spot. The van often rolls on after it first drops below walking pace, or backs into its spot,
     * and one fix is a few metres off anyway; the average of many is close to where the van really stands.
     */
    private parkingSpot(): Fix | undefined {
        const last = this.saved;
        const { latitude, longitude, weight, accuracy, fixes } = this.rest;
        if (!last || !this.fix || !stopped(last) || fixes < PARK_FIXES) return undefined;
        const spot: Fix = {
            timestamp: this.fix.timestamp,
            coordinates: { latitude: latitude / weight, longitude: longitude / weight },
            accuracy: Number.isFinite(accuracy) ? accuracy : undefined,
            speed: 0,
            heading: last.heading
        };
        return metres(last, spot) >= PARK_SHIFT ? spot : undefined;
    }

    private tagEvent(event: 'ADDED' | 'REMOVED', epc: string, rssi: number, timestamp: string, gps?: Fix): void {
        // The server needs a position, which a new device may not have yet. The next snapshot has the tag.
        if (!gps) return;
        this.save({ type: 'RFID_TAG_EVENT', timestamp, event, tag: { epc, rssi }, gps });
    }
}

function atRest(fix: Fix): boolean {
    return fix.speed !== undefined && fix.speed < AT_REST;
}

/** Adds a fix to the average, weighing precise fixes more, so the poor first fixes after a cold start count little. */
function addToAverage(sum: Average, fix: Fix): Average {
    const weight = 1 / Math.max(fix.accuracy ?? UNKNOWN_ACCURACY, 1) ** 2;
    return {
        latitude: sum.latitude + fix.coordinates.latitude * weight,
        longitude: sum.longitude + fix.coordinates.longitude * weight,
        weight: sum.weight + weight,
        accuracy: Math.min(sum.accuracy, fix.accuracy ?? Infinity),
        fixes: sum.fixes + 1
    };
}

function stopped(fix: Fix): boolean {
    return fix.speed !== undefined && fix.speed < STOPPED;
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
