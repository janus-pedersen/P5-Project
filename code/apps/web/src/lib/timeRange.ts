import type { Device } from './devices';

export type TimeRange = 'day' | 'all';
export const DAY_MS = 24 * 60 * 60 * 1000;

/** The device with only the GPS points from `start` on. Road matches are indexed by point, so they are cut the same way. */
export function deviceSince(device: Device, start: number): Device {
    const first = device.points.findIndex(point => point.timestamp >= start);
    if (first === 0) return device;
    if (first === -1) return { ...device, points: [], matched: undefined };
    const { matched } = device;
    return {
        ...device,
        points: device.points.slice(first),
        matched: matched && { positions: matched.positions.slice(first), snapped: matched.snapped.slice(first), paths: matched.paths.slice(first) },
    };
}

/** Events from `start` on, per tool. */
export function eventsSince<T extends { timestamp: number }>(events: Record<string, T[]>, start: number): Record<string, T[]> {
    return Object.fromEntries(Object.entries(events).map(([id, list]) => [id, list.filter(event => event.timestamp >= start)]));
}
