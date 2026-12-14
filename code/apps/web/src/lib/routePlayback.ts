import type { Device } from './devices';
import { distance } from './mapMatching.ts';

type Coordinate = [number, number];
const MAX_INTERPOLATION_GAP_MS = 5 * 60 * 1000;
/** A van that stays within this many metres for this long has stopped, and the route splits into trips there. */
export const STOP_RADIUS_M = 30;
const STOP_MS = 10 * 60 * 1000;

interface RouteAtTime {
    position?: Coordinate;
    heading?: number;
    /** Trips driven so far, oldest first; the route breaks where the tracker was silent or the van stood still for a long time. */
    past: Coordinate[][];
    /** For each trip in `past`, the fixes it was driven between (indices into the device's points) and when it set off. */
    trips: Trip[];
    future: Coordinate[][];
    interpolated: boolean;
    /** Whether the position lies on a road-matched point or path. */
    snapped: boolean;
}

export interface Trip { start: number; end: number; startTime: number }

interface PlaybackPosition {
    count: number;
    position?: Coordinate;
    heading?: number;
    interpolated: boolean;
    snapped: boolean;
    /** Index of the leg being driven, and the path cut at the current position. */
    leg?: { index: number; before: Coordinate[]; after: Coordinate[] };
}

function bearing(from: Coordinate, to: Coordinate): number | undefined {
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

/** Legs that are part of a long stop: from a fix, the van stayed within 30 m for 10 minutes or more. */
function stoppedLegs(device: Device): boolean[] {
    const { points } = device;
    const stopped = points.slice(1).map(() => false);
    if (device.oneTrip) return stopped;
    let start = 0;
    for (let index = 1; index <= points.length; index++) {
        if (index < points.length && distance(points[start].position, points[index].position) <= STOP_RADIUS_M) continue;
        if (points[index - 1].timestamp - points[start].timestamp >= STOP_MS) stopped.fill(true, start, index - 1);
        start = index;
    }
    return stopped;
}

const moves = (line: Coordinate[]) => line.some(point => point[0] !== line[0][0] || point[1] !== line[0][1]);

/**
 * Join legs into lines, starting a new line after each break (`null`). Lines that go nowhere are left out.
 * Leg `index` runs from fix `index` to the next, so each line also gets the fixes it spans.
 */
function join(paths: (Coordinate[] | null)[]): { lines: Coordinate[][]; spans: [number, number][] } {
    const lines: Coordinate[][] = [];
    const spans: [number, number][] = [];
    let line: Coordinate[] = [];
    let first = 0;
    const close = (end: number) => {
        if (moves(line)) { lines.push(line); spans.push([first, end]); }
        line = [];
    };
    paths.forEach((path, index) => {
        if (!path) { close(index); return; }
        if (!line.length) first = index;
        const last = line[line.length - 1];
        line.push(...(last && last[0] === path[0][0] && last[1] === path[0][1] ? path.slice(1) : path));
    });
    close(paths.length);
    return { lines, spans };
}

/** The road driven on each leg, or `null` where a trip breaks: across a long silence (where the van went is unknown) or a long stop. */
function tripLegs(device: Device): (Coordinate[] | null)[] {
    const { points } = device;
    const stopped = stoppedLegs(device);
    return points.slice(1).map((point, index) => stopped[index] || point.timestamp - points[index].timestamp > MAX_INTERPOLATION_GAP_MS ? null : leg(device, index));
}

/** The first and last fix of every trip in the van's whole history, oldest first. Judged on the recorded positions, so the road match changes nothing. */
export function tripSpans(device: Device): [number, number][] {
    return join(tripLegs({ ...device, matched: undefined })).spans;
}

/** Never extrapolate, interpolate long gaps, or expose future points in the past route. */
export function routeAtTime(device: Device, time: number): RouteAtTime {
    const { count, position, heading, interpolated, snapped, leg: current } = playbackPosition(device, time);
    const paths = tripLegs(device);
    if (!count) return { interpolated, snapped, past: [], trips: [], future: join(paths).lines };
    const finished = paths.slice(0, count - 1);
    const pending = paths.slice(count - 1);
    const moving = current && pending[0] ? current : undefined;
    const { lines: past, spans } = join(moving ? [...finished, moving.before] : finished);
    const future = moving ? join([moving.after, ...pending.slice(1)]).lines : join(pending).lines;
    // A trip being driven ends at the last fix so far.
    const trips = spans.map(([start, end]) => ({ start, end: Math.min(end, count - 1), startTime: device.points[start].timestamp }));
    return { position, heading, interpolated, snapped, past, trips, future };
}
