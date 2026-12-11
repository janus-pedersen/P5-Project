import type { Device } from './devices';

type Coordinate = [number, number];
const MAX_INTERPOLATION_GAP_MS = 5 * 60 * 1000;

interface RouteAtTime {
    position?: Coordinate;
    heading?: number;
    /** Lines driven so far; the route breaks where the tracker was silent for a long time. */
    past: Coordinate[][];
    future: Coordinate[][];
    interpolated: boolean;
    /** Whether the position lies on a road-matched point or path. */
    snapped: boolean;
}

interface PlaybackPosition {
    count: number;
    position?: Coordinate;
    heading?: number;
    interpolated: boolean;
    snapped: boolean;
    /** Index of the leg being driven, and the path cut at the current position. */
    leg?: { index: number; before: Coordinate[]; after: Coordinate[] };
}

/** Compass bearing from one position to another, in degrees clockwise from north; undefined when they are the same. */
export function bearing(from: Coordinate, to: Coordinate): number | undefined {
    const longitudeDelta = ((to[0] - from[0] + 540) % 360) - 180;
    if (longitudeDelta === 0 && to[1] === from[1]) return undefined;
    const radians = Math.PI / 180;
    const lat1 = from[1] * radians, lat2 = to[1] * radians, delta = longitudeDelta * radians;
    return (Math.atan2(Math.sin(delta) * Math.cos(lat2), Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(delta)) / radians + 360) % 360;
}

function lerp(from: Coordinate, to: Coordinate, ratio: number): Coordinate {
    const longitudeDelta = ((to[0] - from[0] + 540) % 360) - 180;
    return [((from[0] + longitudeDelta * ratio + 540) % 360) - 180, from[1] + (to[1] - from[1]) * ratio];
}

function displayPosition(device: Device, index: number): Coordinate {
    return device.matched?.positions[index] ?? device.points[index].position;
}

/** The geometry driven from point `index` to the next: the road path when known, otherwise a straight line. */
function leg(device: Device, index: number): Coordinate[] {
    return device.matched?.paths[index] ?? [displayPosition(device, index), displayPosition(device, index + 1)];
}

/** Direction of travel at the end of a leg, ignoring repeated points. */
function finalHeading(path: Coordinate[]): number | undefined {
    for (let i = path.length - 2; i >= 0; i--) {
        const heading = bearing(path[i], path[path.length - 1]);
        if (heading !== undefined) return heading;
    }
    return undefined;
}

/** Cut a path at `ratio` of its length. */
function cut(path: Coordinate[], ratio: number): { point: Coordinate; heading?: number; before: Coordinate[]; after: Coordinate[] } {
    const lengths = path.slice(1).map((point, i) => Math.hypot((point[0] - path[i][0]) * Math.cos(point[1] * Math.PI / 180), point[1] - path[i][1]));
    const total = lengths.reduce((sum, length) => sum + length, 0);
    let remaining = total * ratio;
    for (let i = 0; i < lengths.length; i++) {
        if (remaining <= lengths[i] || i === lengths.length - 1) {
            const point = lerp(path[i], path[i + 1], lengths[i] ? Math.min(1, remaining / lengths[i]) : 1);
            return { point, heading: bearing(path[i], path[i + 1]), before: [...path.slice(0, i + 1), point], after: [point, ...path.slice(i + 1)] };
        }
        remaining -= lengths[i];
    }
    return { point: path[0], before: [path[0]], after: path };
}

/** Find the current position without constructing route geometry. Points must be sorted. */
function playbackPosition(device: Device, time: number): PlaybackPosition {
    const { points } = device;
    let low = 0;
    let high = points.length;
    while (low < high) {
        const middle = Math.floor((low + high) / 2);
        if (points[middle].timestamp <= time) low = middle + 1;
        else high = middle;
    }
    const count = low;
    if (!count) return { count, interpolated: false, snapped: false };
    const previous = points[count - 1];
    const next = points[count];
    const gap = next ? next.timestamp - previous.timestamp : 0;
    const snapped = Boolean(device.matched?.snapped[count - 1]);
    const path = next ? leg(device, count - 1) : [];
    const standing = path.every(point => point[0] === path[0][0] && point[1] === path[0][1]);
    if (!next || gap <= 0 || gap > MAX_INTERPOLATION_GAP_MS || time <= previous.timestamp || standing) {
        // Standing at a fix: face the way the van last moved, along the road when matched.
        let heading: number | undefined;
        for (let index = count - 2; index >= 0 && heading === undefined; index--) heading = finalHeading(leg(device, index));
        return { count, position: displayPosition(device, count - 1), heading, interpolated: false, snapped };
    }
    const { point, heading, before, after } = cut(path, (time - previous.timestamp) / gap);
    return { count, position: point, heading, interpolated: true, snapped: snapped && Boolean(device.matched?.snapped[count]), leg: { index: count - 1, before, after } };
}

/** The van's position at a time, on the road when it could be matched. */
export function devicePositionAtTime(device: Device, time: number): Coordinate | undefined {
    return playbackPosition(device, time).position;
}

/** Join legs into lines, starting a new line after each silent gap (`null`). */
function join(paths: (Coordinate[] | null)[]): Coordinate[][] {
    const lines: Coordinate[][] = [];
    let line: Coordinate[] = [];
    for (const path of paths) {
        if (!path) {
            if (line.length > 1) lines.push(line);
            line = [];
            continue;
        }
        const last = line[line.length - 1];
        line.push(...(last && last[0] === path[0][0] && last[1] === path[0][1] ? path.slice(1) : path));
    }
    if (line.length > 1) lines.push(line);
    return lines;
}

/** Never extrapolate, interpolate long gaps, or expose future points in the past route. */
export function routeAtTime(device: Device, time: number): RouteAtTime {
    const { count, position, heading, interpolated, snapped, leg: current } = playbackPosition(device, time);
    const { points } = device;
    const legs = points.slice(1).map((_, index) => index);
    // Do not draw a line across a long silence: where the van went is unknown.
    const pathFor = (index: number) => points[index + 1].timestamp - points[index].timestamp > MAX_INTERPOLATION_GAP_MS ? null : leg(device, index);
    if (!count) return { interpolated, snapped, past: [], future: join(legs.map(pathFor)) };
    const finished = legs.slice(0, count - 1).map(pathFor);
    const pending = legs.slice(count - 1).map(pathFor);
    const past = current ? join([...finished, current.before]) : join(finished);
    const future = current ? join([current.after, ...pending.slice(1)]) : join(pending);
    return { position, heading, interpolated, snapped, past, future };
}
