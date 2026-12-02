import { GpsUpdatePacketSchema } from '@rfidtool/contract';
import type { MatchedRoute } from './mapMatching';
import { api, decodePayload } from './api';

export interface GpsPoint { position: [number, number]; timestamp: number; heading?: number; accuracy?: number; speed?: number }
export interface Device { id: string; points: GpsPoint[]; matched?: MatchedRoute; matching?: boolean; matchError?: string }

export async function fetchDeviceIds(signal?: AbortSignal): Promise<string[]> {
    const response = await api.device.$get({}, { init: { signal } });
    if (!response.ok) throw new Error(`Server returned ${response.status}`);
    const devices = await response.json();
    return [...new Set(devices.map(device => device.cn))];
}

/** Read GPS_UPDATE packets returned by GET /device/:cn/packets. */
export async function fetchDevice(id: string, signal?: AbortSignal): Promise<Device> {
    const response = await api.device[':cn'].packets.$get({ param: { cn: encodeURIComponent(id) } }, { init: { signal } });
    if (!response.ok) throw new Error(`Server returned ${response.status}`);
    const rows = await response.json();
    const points: GpsPoint[] = [];
    for (const row of rows) {
        if (!row || typeof row !== 'object' || row.type !== 'GPS_UPDATE') continue;
        const parsed = GpsUpdatePacketSchema.safeParse(decodePayload(row.payload));
        if (!parsed.success) continue;
        const { coordinates, timestamp, heading, accuracy, speed } = parsed.data;
        points.push({ position: [coordinates.longitude, coordinates.latitude], timestamp: Date.parse(timestamp), heading, accuracy, speed });
    }
    points.sort((a, b) => a.timestamp - b.timestamp);
    return { id, points, matching: points.length >= 2 };
}

export function lastHeading(points: GpsPoint[]): number {
    const last = points[points.length - 1];
    if (!last) return 0;
    if (last.heading != null) return last.heading;
    let previous: GpsPoint | undefined;
    for (let index = points.length - 2; index >= 0; index--) {
        const point = points[index];
        if (point.position[0] !== last.position[0] || point.position[1] !== last.position[1]) { previous = point; break; }
    }
    if (!previous) return 0;
    const rad = Math.PI / 180;
    const [lon1, lat1] = previous.position.map(n => n * rad);
    const [lon2, lat2] = last.position.map(n => n * rad);
    return (Math.atan2(Math.sin(lon2 - lon1) * Math.cos(lat2), Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(lon2 - lon1)) / rad + 360) % 360;
}

