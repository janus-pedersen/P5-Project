import type { GpsPoint } from './devices';

type Coordinate = [number, number];

/**
 * Road-matched view of a recorded trace, aligned with its points by index.
 * `positions[i]` is where to draw point i (null: its recorded position), and `snapped[i]` says
 * whether that position is on a road. `paths[i]` is the geometry driven from point i to point
 * i + 1, from `positions[i]` to `positions[i + 1]` (null: no trustworthy road path is known).
 * Because everything is indexed by point, a prefix of the trace stays valid for a prefix of the points.
 */
export interface MatchedRoute { positions: (Coordinate | null)[]; snapped: boolean[]; paths: (Coordinate[] | null)[] }

interface TraceResponse {
    shape?: string;
    edges?: { begin_shape_index?: number; end_shape_index?: number }[];
    matched_points?: { lon: number; lat: number; type: 'matched' | 'interpolated' | 'unmatched'; edge_index?: number; begin_route_discontinuity?: boolean; end_route_discontinuity?: boolean }[];
}

export const DEFAULT_MATCHING_URL = 'https://valhalla1.openstreetmap.de';
const CACHE_VERSION = 'v2';
const CACHE_AGE_MS = 7 * 24 * 60 * 60 * 1000;
// Valhalla limits a trace to 16,000 points and 200 km; stay well inside both.
const MAX_BATCH_POINTS = 2000;
const MAX_BATCH_METRES = 150_000;
// Do not guess which roads were driven while the tracker was silent.
const MAX_PATH_GAP_MS = 5 * 60 * 1000;
// A road path much longer than the straight line between two fixes is a bad match.
const MAX_DETOUR = 2;
const DETOUR_ALLOWANCE_METRES = 50;
// Fixes slower than a crawl (about 11 km/h) close to where the van stopped belong to that stop.
const STOP_SPEED = 3;
const STOP_RADIUS_METRES = 100;
const STOP_RADIUS_UNKNOWN_SPEED_METRES = 15;
// Never move a fix further than this onto a road, nor less than this when accuracy is optimistic.
const MAX_SNAP_METRES = 50;
const MIN_SNAP_METRES = 25;
interface CacheEntry { signature: string; savedAt: number; matched: MatchedRoute }
const memoryCache = new Map<string, CacheEntry>();

function validMatch(value: unknown, length: number): value is MatchedRoute {
    if (!value || typeof value !== 'object') return false;
    const route = value as MatchedRoute;
    const coordinate = (point: unknown) => Array.isArray(point) && point.length === 2 && point.every(Number.isFinite);
    return Array.isArray(route.positions) && route.positions.length === length && route.positions.every(point => point === null || coordinate(point))
        && Array.isArray(route.snapped) && route.snapped.length === length && route.snapped.every(value => typeof value === 'boolean')
        && Array.isArray(route.paths) && route.paths.length === Math.max(0, length - 1)
        && route.paths.every(path => path === null || (Array.isArray(path) && path.length >= 2 && path.every(coordinate)));
}

/** Cache only successful matches, and invalidate when the service or any matching input changes. */
export async function matchRouteCached(baseUrl: string, deviceId: string, points: GpsPoint[], signal?: AbortSignal, onRetry?: () => void): Promise<MatchedRoute> {
    const key = `rfidtool:road-match:${CACHE_VERSION}:${encodeURIComponent(baseUrl)}:${encodeURIComponent(deviceId)}`;
    const signature = JSON.stringify(points.map(point => [point.position[0], point.position[1], point.timestamp]));
    let cached = memoryCache.get(key);
    if (!cached) {
        try {
            const value = localStorage.getItem(key);
            if (value) cached = JSON.parse(value) as CacheEntry;
        } catch { /* Storage can be disabled or full. */ }
    }
    if (cached && cached.signature === signature && Number.isFinite(cached.savedAt) && Date.now() >= cached.savedAt && Date.now() - cached.savedAt < CACHE_AGE_MS && validMatch(cached.matched, points.length)) {
        signal?.throwIfAborted();
        memoryCache.set(key, cached);
        return cached.matched;
    }
    const matched = await matchRoute(baseUrl, points, signal, onRetry);
    signal?.throwIfAborted();
    const entry = { signature, savedAt: Date.now(), matched };
    memoryCache.set(key, entry);
    try { localStorage.setItem(key, JSON.stringify(entry)); } catch { /* The in-memory cache still works. */ }
    return matched;
}

// Serialize requests within this page, and across same-origin tabs when Web Locks
// is available. Keep the lock for at least 1.1 seconds even on errors or aborts.
let queue: Promise<void> = Promise.resolve();
const rateLimitedUntil = new Map<string, number>();
const MAX_AUTO_RETRY_DELAY = 5 * 60_000;

class RateLimitError extends Error {
    readonly retryAt: number;
    constructor(retryAt: number) {
        super('Road-matching service is rate limited');
        this.retryAt = retryAt;
    }
}

function retryAt(response: Response): number {
    const retryAfter = response.headers.get('Retry-After');
    const seconds = retryAfter === null ? NaN : Number(retryAfter);
    const date = retryAfter === null ? NaN : Date.parse(retryAfter);
    const delay = Number.isFinite(seconds) ? seconds * 1000 : Number.isFinite(date) ? date - Date.now() : 60_000;
    return Date.now() + Math.max(1000, delay);
}

function limitedFetch(url: URL, body: string, signal?: AbortSignal): Promise<Response> {
    const run = async () => {
        const execute = async () => {
            signal?.throwIfAborted();
            const blockedUntil = rateLimitedUntil.get(url.origin) ?? 0;
            if (blockedUntil > Date.now()) throw new RateLimitError(blockedUntil);
            const started = Date.now();
            try {
                const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, signal });
                if (response.status === 429) {
                    const until = retryAt(response);
                    rateLimitedUntil.set(url.origin, until);
                    throw new RateLimitError(until);
                }
                return response;
            } finally {
                const remaining = Math.max(0, 1100 - (Date.now() - started));
                if (remaining) await new Promise(resolve => setTimeout(resolve, remaining));
            }
        };
        return navigator.locks
            ? navigator.locks.request('rfidtool-road-matching', { signal }, execute)
            : execute();
    };
    const result = queue.then(run);
    queue = result.then(() => undefined, () => undefined);
    return result;
}

function waitForRetry(delay: number, signal?: AbortSignal): Promise<void> {
    signal?.throwIfAborted();
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => { signal?.removeEventListener('abort', abort); resolve(); }, delay);
        function abort() { clearTimeout(timer); reject(signal?.reason); }
        signal?.addEventListener('abort', abort, { once: true });
    });
}

/** Retry each rate-limited batch once; other failures keep the recorded route. */
async function fetchWithRetry(url: URL, body: string, signal?: AbortSignal, onRetry?: () => void): Promise<Response> {
    try {
        return await limitedFetch(url, body, signal);
    } catch (error) {
        if (!(error instanceof RateLimitError)) throw error;
        const delay = Math.max(0, error.retryAt - Date.now());
        if (delay > MAX_AUTO_RETRY_DELAY) throw error;
        onRetry?.();
        await waitForRetry(delay + 250 + Math.random() * 750, signal);
        return limitedFetch(url, body, signal);
    }
}

/** Decode a Valhalla polyline (six decimal places) into [longitude, latitude] pairs. */
export function decodePolyline6(encoded: string): Coordinate[] {
    const coordinates: Coordinate[] = [];
    let index = 0, latitude = 0, longitude = 0;
    const next = () => {
        let result = 0, shift = 0, byte: number;
        do {
            byte = encoded.charCodeAt(index++) - 63;
            result |= (byte & 0x1f) << shift;
            shift += 5;
        } while (byte >= 0x20 && index < encoded.length);
        return result & 1 ? ~(result >> 1) : result >> 1;
    };
    while (index < encoded.length) {
        latitude += next();
        longitude += next();
        coordinates.push([longitude / 1e6, latitude / 1e6]);
    }
    return coordinates;
}

/** Equirectangular distance in metres; accurate enough between nearby points. */
export function distance(from: Coordinate, to: Coordinate): number {
    const r = Math.PI / 180;
    const x = (to[0] - from[0]) * r * Math.cos(((from[1] + to[1]) / 2) * r);
    const y = (to[1] - from[1]) * r;
    return Math.hypot(x, y) * 6371008.8;
}

/** Distance along `shape` of the closest point to `point` within shape indices [first, last]. */
function along(shape: Coordinate[], cumulative: number[], point: Coordinate, first: number, last: number): number {
    let best = Infinity, result = cumulative[first];
    const scale = Math.cos(point[1] * Math.PI / 180);
    for (let i = first; i < last; i++) {
        const [ax, ay] = shape[i], [bx, by] = shape[i + 1];
        const dx = (bx - ax) * scale, dy = by - ay;
        const lengthSquared = dx * dx + dy * dy;
        const t = lengthSquared ? Math.max(0, Math.min(1, (((point[0] - ax) * scale) * dx + (point[1] - ay) * dy) / lengthSquared)) : 0;
        const offset = Math.hypot((point[0] - ax) * scale - t * dx, point[1] - ay - t * dy);
        if (offset < best) { best = offset; result = cumulative[i] + t * (cumulative[i + 1] - cumulative[i]); }
    }
    return result;
}

function pointAlong(shape: Coordinate[], cumulative: number[], target: number): { point: Coordinate; segment: number } {
    let segment = 0;
    while (segment < shape.length - 2 && cumulative[segment + 1] < target) segment++;
    const length = cumulative[segment + 1] - cumulative[segment];
    const t = length ? Math.max(0, Math.min(1, (target - cumulative[segment]) / length)) : 0;
    const [ax, ay] = shape[segment], [bx, by] = shape[segment + 1];
    return { point: [ax + (bx - ax) * t, ay + (by - ay) * t], segment };
}

function slice(shape: Coordinate[], cumulative: number[], start: number, end: number): Coordinate[] {
    const from = pointAlong(shape, cumulative, start), to = pointAlong(shape, cumulative, end);
    return [from.point, ...shape.slice(from.segment + 1, to.segment + 1), to.point];
}

function pathLength(path: Coordinate[]): number {
    let total = 0;
    for (let i = 1; i < path.length; i++) total += distance(path[i - 1], path[i]);
    return total;
}

/** Split a trace into overlapping batches the public service accepts. */
function batches(points: GpsPoint[]): [number, number][] {
    const result: [number, number][] = [];
    let start = 0, metres = 0;
    for (let i = 1; i < points.length; i++) {
        metres += distance(points[i - 1].position, points[i].position);
        if (i - start + 1 >= MAX_BATCH_POINTS || metres >= MAX_BATCH_METRES || i === points.length - 1) {
            result.push([start, i]);
            start = i;
            metres = 0;
        }
    }
    return result;
}

/** Snap one list of moving fixes; paths are not yet checked for gaps or detours. */
async function matchFixes(url: URL, points: GpsPoint[], signal?: AbortSignal, onRetry?: () => void): Promise<{ snapped: (Coordinate | null)[]; paths: (Coordinate[] | null)[] }> {
    const snapped: (Coordinate | null)[] = points.map(() => null);
    const paths: (Coordinate[] | null)[] = points.slice(1).map(() => null);
    for (const [first, last] of batches(points)) {
        const batch = points.slice(first, last + 1);
        const body = JSON.stringify({
            shape: batch.map(point => ({ lon: point.position[0], lat: point.position[1] })),
            costing: 'auto',
            shape_match: 'map_snap',
            filters: { action: 'include', attributes: ['shape', 'edge.begin_shape_index', 'edge.end_shape_index', 'matched.point', 'matched.type', 'matched.edge_index', 'matched.begin_route_discontinuity', 'matched.end_route_discontinuity'] }
        });
        const response = await fetchWithRetry(url, body, signal, onRetry);
        // A 400 means this stretch could not be matched (for example far from any road); keep it as recorded.
        if (response.status === 400) continue;
        if (!response.ok) throw new Error(`Map matching returned ${response.status}`);
        const result: TraceResponse = await response.json();
        const matchedPoints = result.matched_points;
        const edges = result.edges;
        if (!result.shape || !edges || !matchedPoints || matchedPoints.length !== batch.length) continue;
        const shape = decodePolyline6(result.shape);
        if (shape.length < 2) continue;
        const cumulative = [0];
        for (let i = 1; i < shape.length; i++) cumulative.push(cumulative[i - 1] + distance(shape[i - 1], shape[i]));
        let previous: number | undefined;
        for (let i = 0; i < batch.length; i++) {
            const match = matchedPoints[i];
            const edge = match.type !== 'unmatched' && match.edge_index !== undefined ? edges[match.edge_index] : undefined;
            let offset: number | undefined;
            if (edge && Number.isFinite(match.lon) && Number.isFinite(match.lat)) {
                const begin = Math.max(0, Math.min(shape.length - 2, edge.begin_shape_index ?? 0));
                const end = Math.max(begin + 1, Math.min(shape.length - 1, edge.end_shape_index ?? shape.length - 1));
                offset = along(shape, cumulative, [match.lon, match.lat], begin, end);
            }
            const continuous = i > 0 && previous !== undefined && offset !== undefined && !matchedPoints[i - 1].end_route_discontinuity && !match.begin_route_discontinuity;
            // Jitter can place a slow van slightly "behind" itself; keep it where it was.
            if (continuous && previous !== undefined && offset !== undefined && offset < previous) offset = previous;
            snapped[first + i] = offset === undefined ? null : pointAlong(shape, cumulative, offset).point;
            if (i > 0) paths[first + i - 1] = continuous && previous !== undefined && offset !== undefined ? slice(shape, cumulative, previous, offset) : null;
            previous = offset;
        }
    }
    return { snapped, paths };
}

/**
 * A parked van's fixes wander around; map matching would turn that into drives around the block.
 * Fold slow fixes near the start of a stop into that stop, so the van stays put until it moves on.
 */
function stops(points: GpsPoint[]): number[] {
    const anchors: number[] = [];
    let anchor = 0;
    const near = (i: number) => {
        const point = points[i];
        // Without a reported speed, only fold fixes that barely moved.
        const radius = point.speed === undefined ? STOP_RADIUS_UNKNOWN_SPEED_METRES : point.speed < STOP_SPEED ? STOP_RADIUS_METRES : 0;
        return distance(points[anchor].position, point.position) < radius;
    };
    for (let i = 0; i < points.length; i++) {
        // A single wild fix between two fixes at the stop is noise, not a trip around the block.
        const outlier = i > 0 && i < points.length - 1 && points[anchor].speed !== undefined && points[i + 1].timestamp - points[i - 1].timestamp <= MAX_PATH_GAP_MS && anchors[i - 1] === anchor && near(i + 1);
        if (i > 0 && (near(i) || outlier)) anchors.push(anchor);
        else anchors.push(anchor = i);
    }
    return anchors;
}

/** How far a fix may be moved onto a road before the match is treated as a different road. */
function maxSnapMetres(point: GpsPoint): number {
    return Math.min(MAX_SNAP_METRES, Math.max(MIN_SNAP_METRES, 2 * (point.accuracy ?? 0)));
}

/**
 * Snap moving fixes to the road and keep the road geometry driven between consecutive fixes.
 * Stopped vans keep their recorded spot: a van parked in a yard is not on the nearest street.
 */
export async function matchRoute(baseUrl: string, points: GpsPoint[], signal?: AbortSignal, onRetry?: () => void): Promise<MatchedRoute> {
    const url = new URL('trace_attributes', `${baseUrl.replace(/\/+$/, '')}/`);
    const anchors = stops(points);
    const kept = [...new Set(anchors)];
    const order = new Map(kept.map((index, position) => [index, position]));
    const fixes = kept.length > 1 ? await matchFixes(url, kept.map(index => points[index]), signal, onRetry) : { snapped: [null], paths: [] };
    // A fix snapped further than its accuracy allows probably landed on the wrong road.
    const plausible = kept.map((index, position) => {
        const fix = fixes.snapped[position];
        return fix && distance(fix, points[index].position) <= maxSnapMetres(points[index]) ? fix : null;
    });
    const stopped = (anchor: number) => anchors[anchor + 1] === anchor || (points[anchor].speed ?? Infinity) < STOP_SPEED;
    const display = kept.map((index, position) => stopped(index) ? null : plausible[position]);
    // Fixes folded into a stop are drawn at the stop, so a parked van does not wander.
    const positions = anchors.map((anchor, i) => display[order.get(anchor) ?? -1] ?? (anchor === i ? null : points[anchor].position));
    const snapped = anchors.map(anchor => Boolean(display[order.get(anchor) ?? -1]));
    const at = (i: number) => positions[i] ?? points[i].position;
    const paths = points.slice(1).map((point, i): Coordinate[] | null => {
        if (anchors[i] === anchors[i + 1]) return [at(i), at(i)];
        if (point.timestamp - points[i].timestamp > MAX_PATH_GAP_MS) return null;
        // Point i + 1 starts a new stop or movement, so the matched leg runs from point i's stop to it.
        const from = order.get(anchors[i]) ?? -1, to = order.get(anchors[i + 1]) ?? -1;
        const path = fixes.paths[from];
        if (!path || !plausible[from] || !plausible[to]) return null;
        // Reject loops the matcher invented to explain inaccurate fixes.
        const straight = distance(points[anchors[i]].position, point.position);
        if (pathLength(path) > straight * MAX_DETOUR + DETOUR_ALLOWANCE_METRES) return null;
        // Leave and join the road from a stopped van's recorded spot.
        return [...(snapped[i] ? [] : [at(i)]), ...path, ...(snapped[i + 1] ? [] : [at(i + 1)])];
    });
    // Even with no road match, the folded stops keep parked vans still.
    return { positions, snapped, paths };
}
