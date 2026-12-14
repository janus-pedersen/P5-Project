// The trips a van has driven. The server stores only GPS fixes; a trip is a grouping made here in the browser.
// The trip list and the map both use vanTrips, so they always show the same trips.
// Runtime imports carry .ts so the Node tests can load this file directly.
import type { Device, GpsPoint } from './devices';
import { distance } from './mapMatching.ts';
import { STOP_RADIUS_M, tripSpans } from './routePlayback.ts';
import type { ToolEvent } from './tools';
import { latestReport } from './vanInventory.ts';

/** A parked GPS wanders, which can look like a short drive. A trip must get at least this far from where it started. */
const MIN_TRIP_M = 200;

export interface VanTrip {
    /** The first and last fix, as indices into the van's points. */
    start: number; end: number;
    startTime: number; endTime: number;
    /** How far the van drove, measured along its recorded positions. */
    metres: number;
    /** The first and last named street, when the road match found any. */
    streets?: [string, string];
    /** The trip is still being matched to roads, so the street names may be on their way. */
    naming: boolean;
}

/** The fix where the van reached the place it parked. The fixes after it only make the parking spot more exact. */
function arrival(points: GpsPoint[], start: number, end: number): number {
    let first = end;
    while (first > start && distance(points[first - 1].position, points[end].position) <= STOP_RADIUS_M) first--;
    return first;
}

/** Every trip in the van's whole history, oldest first. */
export function vanTrips(device: Device): VanTrip[] {
    const { points, matched } = device;
    return tripSpans(device).flatMap(([start, lastFix]) => {
        const end = arrival(points, start, lastFix);
        const driven = points.slice(start, end + 1);
        if (!driven.some(point => distance(point.position, points[start].position) >= MIN_TRIP_M)) return [];
        const named = matched?.streets.slice(start, end + 1).filter(street => street !== null) ?? [];
        return [{
            start, end, startTime: points[start].timestamp, endTime: points[end].timestamp,
            metres: driven.slice(1).reduce((sum, point, i) => sum + distance(driven[i].position, point.position), 0),
            streets: named.length ? [named[0], named[named.length - 1]] : undefined,
            naming: Boolean(device.matching) && (matched?.positions.length ?? 0) <= end
        }];
    });
}

/**
 * The trip that was under way at `time`. An address names a trip by when it started, but GPS fixes that arrive late can
 * join two trips into one or give a trip an earlier start, so look for the trip around that time, not for an exact start.
 */
export function tripAt(trips: VanTrip[], time: number): VanTrip | undefined {
    return trips.find(trip => trip.startTime <= time && time <= trip.endTime);
}

/** The van with only this trip's fixes, for the map. The road match is indexed by fix, so it is cut the same way. */
export function tripDevice(device: Device, trip: VanTrip): Device {
    const cut = <T>(list: T[]) => list.slice(trip.start, trip.end + 1);
    const { points, matched } = device;
    return {
        ...device, points: cut(points), oneTrip: true,
        matched: matched && { positions: cut(matched.positions), snapped: cut(matched.snapped), paths: cut(matched.paths), streets: cut(matched.streets) }
    };
}

/** Says whether something that happened at a time belongs to this trip: after the trip before it ended, up to this one's end. */
export function duringTrip(trips: VanTrip[], trip: VanTrip): (time: number) => boolean {
    const after = trips[trips.indexOf(trip) - 1]?.endTime ?? -Infinity;
    return time => time > after && time <= trip.endTime;
}

/**
 * The tools this van left behind on a trip. The van reports a tool removed only once it has driven away from it, so the
 * report comes during the drive that left the tool. A tool the van had back before the end of the trip was not left behind.
 */
export function toolsLeftBehind<T extends { id: string }>(trips: VanTrip[], trip: VanTrip, vanId: string, tools: T[], events: Record<string, ToolEvent[]>): T[] {
    const during = duringTrip(trips, trip);
    return tools.filter(tool => {
        const reports = (events[tool.id] ?? []).filter(event => event.deviceId === vanId && event.kind !== 'SEEN' && during(event.timestamp));
        return latestReport(reports, Infinity)?.kind === 'REMOVED';
    });
}
