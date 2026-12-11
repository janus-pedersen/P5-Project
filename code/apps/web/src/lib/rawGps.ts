import type { Device } from './devices';
import { distance } from './mapMatching.ts';
import { routeAtTime } from './routePlayback.ts';
import type { TripRef } from './routeLines.ts';

type Coordinate = [number, number];

/** How far a recorded fix lies from where the van is drawn: within 5 m, 5–10 m, over 10 m, or off the road (parked, in a car park, or not matched yet). */
export type RawGpsOffset = 'near' | 'mid' | 'far' | 'off';

export const RAW_GPS_COLORS: Record<RawGpsOffset, string> = { near: '#2f9e44', mid: '#f59f00', far: '#e03131', off: '#868e96' };

export const RAW_GPS_LABELS: Record<RawGpsOffset, string> = { near: 'within 5 m', mid: '5–10 m', far: 'over 10 m', off: 'parked or off the road' };

interface PointFeature { type: 'Feature'; properties: { offset: RawGpsOffset; heading?: number; faded?: boolean }; geometry: { type: 'Point'; coordinates: Coordinate } }
interface LineFeature { type: 'Feature'; properties: { offset: RawGpsOffset; faded?: boolean }; geometry: { type: 'LineString'; coordinates: Coordinate[] } }

export function rawGpsOffset(raw: Coordinate, shown: Coordinate | null | undefined, snapped: boolean): { offset: RawGpsOffset; metres?: number } {
    if (!shown || !snapped) return { offset: 'off' };
    const metres = distance(raw, shown);
    return { offset: metres <= 5 ? 'near' : metres <= 10 ? 'mid' : 'far', metres };
}

/**
 * The fixes recorded up to `time`, each where the GPS put it with the heading the receiver reported (never worked out from other fixes), coloured by how far it is from the road-matched position,
 * with a line to that position when it is more than 5 m away. Like the route lines, a van's fixes from before the trip it is on are left out
 * unless `withEarlier` says to show them for that van, and while a trip is highlighted every fix outside it is faded.
 */
export function rawGpsFeatures(devices: Device[], time: number, withEarlier: (id: string) => boolean = () => true, highlight?: TripRef | null): { points: PointFeature[]; lines: LineFeature[] } {
    const points: PointFeature[] = [];
    const lines: LineFeature[] = [];
    for (const device of devices) {
        const needTrips = !withEarlier(device.id) || highlight?.id === device.id;
        const trips = needTrips ? routeAtTime(device, time).trips : [];
        const first = withEarlier(device.id) ? 0 : trips.at(-1)?.start ?? 0;
        const picked = highlight?.id === device.id ? trips.find(trip => trip.startTime === highlight.trip) : undefined;
        device.points.forEach((point, index) => {
            if (index < first || point.timestamp > time) return;
            const shown = device.matched?.positions[index];
            const { offset } = rawGpsOffset(point.position, shown, Boolean(device.matched?.snapped[index]));
            const { heading } = point;
            const faded = Boolean(highlight) && !(picked && index >= picked.start && index <= picked.end);
            const properties = { offset, ...(heading == null ? {} : { heading }), ...(faded ? { faded } : {}) };
            points.push({ type: 'Feature', properties, geometry: { type: 'Point', coordinates: point.position } });
            if (shown && offset !== 'near' && offset !== 'off') lines.push({ type: 'Feature', properties: faded ? { offset, faded } : { offset }, geometry: { type: 'LineString', coordinates: [point.position, shown] } });
        });
    }
    return { points, lines };
}
