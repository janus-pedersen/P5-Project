import type { Device } from './devices';

export type TimeRange = 'day' | 'all';
export const DAY_MS = 24 * 60 * 60 * 1000;

/** The device with only the GPS points from `first` up to, but not including, `end`. Road matches are indexed by point, so they are cut the same way. */
export function sliceDevice(device: Device, first: number, end?: number): Device {
    const cut = <T>(list: T[]) => list.slice(first, end);
    const { matched } = device;
    return {
        ...device,
        points: cut(device.points),
        matched: matched && { positions: cut(matched.positions), snapped: cut(matched.snapped), paths: cut(matched.paths), streets: cut(matched.streets) }
    };
}

/** The device with only the GPS points from `start` on. */
export function deviceSince(device: Device, start: number): Device {
    const first = device.points.findIndex(point => point.timestamp >= start);
    if (first === 0) return device;
    if (first === -1) return { ...device, points: [], matched: undefined };
    return sliceDevice(device, first);
}

/** Events from `start` on, per tool. */
export function eventsSince<T extends { timestamp: number }>(events: Record<string, T[]>, start: number): Record<string, T[]> {
    return Object.fromEntries(Object.entries(events).map(([id, list]) => [id, list.filter(event => event.timestamp >= start)]));
}
