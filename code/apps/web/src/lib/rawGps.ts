import type { Device } from './devices';
import { distance } from './mapMatching.ts';
import { bearing } from './routePlayback.ts';

type Coordinate = [number, number];

/** How far a recorded fix lies from where the van is drawn: within 5 m, 5–10 m, over 10 m, or off the road (parked, in a car park, or not matched yet). */
export type RawGpsOffset = 'near' | 'mid' | 'far' | 'off';

export const RAW_GPS_COLORS: Record<RawGpsOffset, string> = { near: '#2f9e44', mid: '#f59f00', far: '#e03131', off: '#868e96' };

export const RAW_GPS_LABELS: Record<RawGpsOffset, string> = { near: 'within 5 m', mid: '5–10 m', far: 'over 10 m', off: 'parked or off the road' };

interface PointFeature { type: 'Feature'; properties: { offset: RawGpsOffset; heading?: number }; geometry: { type: 'Point'; coordinates: Coordinate } }
interface LineFeature { type: 'Feature'; properties: { offset: RawGpsOffset }; geometry: { type: 'LineString'; coordinates: Coordinate[] } }

export function rawGpsOffset(raw: Coordinate, shown: Coordinate | null | undefined, snapped: boolean): { offset: RawGpsOffset; metres?: number } {
    if (!shown || !snapped) return { offset: 'off' };
    const metres = distance(raw, shown);
    return { offset: metres <= 5 ? 'near' : metres <= 10 ? 'mid' : 'far', metres };
}

// Without a heading from the receiver, a fix points at the next one, if the van got at least this far.
const MIN_MOVE_METRES = 5;

/** Which way the van was going at a fix: the receiver's heading, or else towards the next fix. */
export function rawGpsHeading(device: Device, index: number): number | undefined {
    const point = device.points[index];
    if (point.heading != null) return point.heading;
    const next = device.points[index + 1];
    return next && distance(point.position, next.position) >= MIN_MOVE_METRES ? bearing(point.position, next.position) : undefined;
}

/**
 * The fixes recorded up to `time`, each where the GPS put it and pointing the way the van was going, coloured by how far it is from the road-matched position,
 * with a line to that position when it is more than 5 m away.
 */
export function rawGpsFeatures(devices: Device[], time: number): { points: PointFeature[]; lines: LineFeature[] } {
    const points: PointFeature[] = [];
    const lines: LineFeature[] = [];
    for (const device of devices) {
        device.points.forEach((point, index) => {
            if (point.timestamp > time) return;
            const shown = device.matched?.positions[index];
            const { offset } = rawGpsOffset(point.position, shown, Boolean(device.matched?.snapped[index]));
            const heading = rawGpsHeading(device, index);
            points.push({ type: 'Feature', properties: heading === undefined ? { offset } : { offset, heading }, geometry: { type: 'Point', coordinates: point.position } });
            if (shown && offset !== 'near' && offset !== 'off') lines.push({ type: 'Feature', properties: { offset }, geometry: { type: 'LineString', coordinates: [point.position, shown] } });
        });
    }
    return { points, lines };
}
