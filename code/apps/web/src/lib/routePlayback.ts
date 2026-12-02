import type { Device, GpsPoint } from './devices';

type Coordinate = [number, number];
const MAX_INTERPOLATION_GAP_MS = 5 * 60 * 1000;

export interface RouteAtTime {
    position?: Coordinate;
    heading?: number;
    past: Coordinate[];
    future: Coordinate[];
    interpolated: boolean;
}

interface PlaybackPosition {
    count: number;
    position?: Coordinate;
    heading?: number;
    interpolated: boolean;
}

/** Find the current position without constructing route geometry. Points must be sorted. */
function playbackPosition(points: GpsPoint[], time: number): PlaybackPosition {
    let low = 0;
    let high = points.length;
    while (low < high) {
        const middle = Math.floor((low + high) / 2);
        if (points[middle].timestamp <= time) low = middle + 1;
        else high = middle;
    }
    const count = low;
    if (!count) return { count, interpolated: false };
    const previous = points[count - 1];
    const next = points[count];
    const gap = next ? next.timestamp - previous.timestamp : 0;
    if (!next || gap <= 0 || gap > MAX_INTERPOLATION_GAP_MS || time <= previous.timestamp) {
        return { count, position: previous.position, interpolated: false };
    }
    const ratio = (time - previous.timestamp) / gap;
    const longitudeDelta = ((next.position[0] - previous.position[0] + 540) % 360) - 180;
    const longitude = ((previous.position[0] + longitudeDelta * ratio + 540) % 360) - 180;
    const position: Coordinate = [longitude, previous.position[1] + (next.position[1] - previous.position[1]) * ratio];
    let heading: number | undefined;
    if (longitudeDelta !== 0 || next.position[1] !== previous.position[1]) {
        const radians = Math.PI / 180;
        const lat1 = previous.position[1] * radians, lat2 = next.position[1] * radians;
        const delta = longitudeDelta * radians;
        heading = (Math.atan2(Math.sin(delta) * Math.cos(lat2), Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(delta)) / radians + 360) % 360;
    }
    return { count, position, heading, interpolated: true };
}

/** Use the matched position only once the entire matched history is visible. */
export function devicePositionAtTime(device: Device, time: number): Coordinate | undefined {
    const { position, count } = playbackPosition(device.points, time);
    if (!position) return undefined;
    return count === device.points.length ? device.matched?.position ?? position : position;
}

/** Never extrapolate, interpolate long gaps, or expose future points in the past route. */
export function routeAtTime(points: GpsPoint[], time: number): RouteAtTime {
    const { count, position, heading, interpolated } = playbackPosition(points, time);
    const past = points.slice(0, count).map(point => point.position);
    if (interpolated && position) past.push(position);
    const future = count === 0 ? points.map(point => point.position) : count < points.length && position ? [position, ...points.slice(count).map(point => point.position)] : [];
    return { position, heading, interpolated, past, future };
}
