import type { Device } from './devices';
import { distance } from './mapMatching.ts';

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

/**
 * The fixes recorded up to `time`, each where the GPS put it and pointing the way the receiver said the van was going, coloured by how far it is from the road-matched position,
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
            // Only the direction the receiver reported: nothing here is worked out from other fixes.
            const { heading } = point;
            points.push({ type: 'Feature', properties: heading == null ? { offset } : { offset, heading }, geometry: { type: 'Point', coordinates: point.position } });
            if (shown && offset !== 'near' && offset !== 'off') lines.push({ type: 'Feature', properties: { offset }, geometry: { type: 'LineString', coordinates: [point.position, shown] } });
        });
    }
    return { points, lines };
}
