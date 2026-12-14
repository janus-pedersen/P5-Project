import type { Device } from './devices';
import { distance } from './mapMatching.ts';
import { routeAtTime } from './routePlayback.ts';
import type { TripRef } from './routeLines.ts';

type Coordinate = [number, number];

/** How far a recorded fix lies from where the van is drawn: within 5 m, 5–10 m, over 10 m, or off the road (parked, in a car park, or not matched yet). */
export type RawGpsOffset = 'near' | 'mid' | 'far' | 'off';

export const RAW_GPS_COLORS: Record<RawGpsOffset, string> = { near: '#2f9e44', mid: '#f59f00', far: '#e03131', off: '#868e96' };

export const RAW_GPS_LABELS: Record<RawGpsOffset, string> = { near: 'within 5 m', mid: '5–10 m', far: 'over 10 m', off: 'parked or off the road' };

/** A dot on the map. `id` and `t` name the fix (the van, and when it was recorded); `metres` is how far it is from the road-matched position. */
export interface RawGpsPoint { type: 'Feature'; properties: { id: string; t: number; offset: RawGpsOffset; metres?: number; heading?: number }; geometry: { type: 'Point'; coordinates: Coordinate } }
interface LineFeature { type: 'Feature'; properties: { offset: RawGpsOffset }; geometry: { type: 'LineString'; coordinates: Coordinate[] } }

export function rawGpsOffset(raw: Coordinate, shown: Coordinate | null | undefined, snapped: boolean): { offset: RawGpsOffset; metres?: number } {
    if (!shown || !snapped) return { offset: 'off' };
    const metres = distance(raw, shown);
    return { offset: metres <= 5 ? 'near' : metres <= 10 ? 'mid' : 'far', metres };
}

/**
 * The recorded fixes, each where the GPS put it with the heading the receiver reported (never worked out from other fixes), coloured by how far it is from the road-matched position,
 * with a line to that position when it is more than 5 m away. Like the route lines, a van's fixes from before the trip it is on are left out
 * unless `withEarlier` says to show them for that van. While a trip is highlighted only that trip's fixes are shown.
 */
export function rawGpsFeatures(devices: Device[], withEarlier: (id: string) => boolean = () => true, highlight?: TripRef | null): { points: RawGpsPoint[]; lines: LineFeature[] } {
    const points: RawGpsPoint[] = [];
    const lines: LineFeature[] = [];
    for (const device of devices) {
        let first = 0, last = Infinity;
        if (highlight) {
            if (device.id !== highlight.id) continue;
            const picked = routeAtTime(device).trips.find(trip => trip.startTime === highlight.trip);
            if (!picked) continue;
            ({ start: first, end: last } = picked);
        } else if (!withEarlier(device.id)) first = routeAtTime(device).trips.at(-1)?.start ?? 0;
        device.points.forEach((point, index) => {
            if (index < first || index > last) return;
            const shown = device.matched?.positions[index];
            const { offset, metres } = rawGpsOffset(point.position, shown, Boolean(device.matched?.snapped[index]));
            const { heading, timestamp } = point;
            points.push({ type: 'Feature', properties: { id: device.id, t: timestamp, offset, ...(metres !== undefined && { metres }), ...(heading != null && { heading }) }, geometry: { type: 'Point', coordinates: point.position } });
            if (shown && offset !== 'near' && offset !== 'off') lines.push({ type: 'Feature', properties: { offset }, geometry: { type: 'LineString', coordinates: [point.position, shown] } });
        });
    }
    return { points, lines };
}
