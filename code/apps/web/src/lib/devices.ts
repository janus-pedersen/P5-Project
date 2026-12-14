import { DeviceStatusPacketSchema, GpsUpdatePacketSchema } from '@rfidtool/contract';
import type { MatchedRoute } from './mapMatching';
import { api, decodePayload } from './api';

export interface GpsPoint { position: [number, number]; timestamp: number; heading?: number; accuracy?: number; speed?: number }
type DeviceStatus = ReturnType<typeof DeviceStatusPacketSchema.parse>;
/** What the server knows about a device besides its GPS history. */
export interface DeviceInfo { id: string; lastSeen?: number; status?: DeviceStatus }
/** `received` is when the server received the newest GPS packet loaded, so a refresh can ask only for later ones. */
export interface Device extends DeviceInfo { points: GpsPoint[]; received?: number; matched?: MatchedRoute; matching?: boolean; matchError?: string;
    /** The points are one trip already (tripDevice), so they are not split into trips again. */
    oneTrip?: boolean;
}

/** The devices from GET /device, with when the server last heard from each and its last status. */
export async function fetchDeviceInfos(signal?: AbortSignal): Promise<DeviceInfo[]> {
    const response = await api.device.$get({}, { init: { signal } });
    if (!response.ok) throw new Error(`Server returned ${response.status}`);
    const devices = await response.json();
    const infos = new Map<string, DeviceInfo>();
    for (const device of devices) {
        if (infos.has(device.cn)) continue;
        const lastSeen = device.lastSeen ? Date.parse(device.lastSeen) : NaN;
        const status = DeviceStatusPacketSchema.safeParse(device.status);
        infos.set(device.cn, { id: device.cn, lastSeen: Number.isNaN(lastSeen) ? undefined : lastSeen, status: status.success ? status.data : undefined });
    }
    return [...infos.values()];
}

/**
 * Read a device's GPS history from GET /device/:cn/packets. Given the device as last loaded, it asks only for
 * the GPS packets received since and adds them, because reading the whole history every refresh used up
 * the database's daily read allowance.
 */
export async function fetchDevice(id: string, signal?: AbortSignal, previous?: Device): Promise<Device> {
    const after = previous?.received;
    const query = after === undefined ? { type: 'GPS_UPDATE' } : { type: 'GPS_UPDATE', after: String(after) };
    const response = await api.device[':cn'].packets.$get({ param: { cn: encodeURIComponent(id) }, query }, { init: { signal } });
    if (!response.ok) throw new Error(`Server returned ${response.status}`);
    const rows = await response.json();
    if (previous && after !== undefined && !rows.length) return { id, points: previous.points, received: after, matching: previous.points.length >= 2 };
    const points: GpsPoint[] = after === undefined || !previous ? [] : [...previous.points];
    let received = after;
    for (const row of rows) {
        const time = Date.parse(row.recieved);
        if (!Number.isNaN(time)) received = Math.max(received ?? time, time);
        if (row.type !== 'GPS_UPDATE') continue;
        const parsed = GpsUpdatePacketSchema.safeParse(decodePayload(row.payload));
        if (!parsed.success) continue;
        const { coordinates, timestamp, heading, accuracy, speed } = parsed.data;
        points.push({ position: [coordinates.longitude, coordinates.latitude], timestamp: Date.parse(timestamp), heading, accuracy, speed });
    }
    points.sort((a, b) => a.timestamp - b.timestamp);
    return { id, points, received, matching: points.length >= 2 };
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

