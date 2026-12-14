import type { GpsPoint } from './devices';

type Coordinate = [number, number];

/**
 * Road-matched view of a recorded trace, aligned with its points by index.
 * `positions[i]` is where to draw point i (null: its recorded position), and `snapped[i]` says
 * whether that position is on a road. `paths[i]` is the geometry driven from point i to point
 * i + 1, from `positions[i]` to `positions[i + 1]` (null: no trustworthy road path is known).
 * `streets[i]` is the name of the road point i was matched to (null: not on a road, or it has no name).
 * Because everything is indexed by point, a prefix of the trace stays valid for a prefix of the points.
 */
export interface MatchedRoute { positions: (Coordinate | null)[]; snapped: boolean[]; paths: (Coordinate[] | null)[]; streets: (string | null)[] }

interface TraceResponse {
    shape?: string;
    edges?: { begin_shape_index?: number; end_shape_index?: number; traversability?: 'forward' | 'backward' | 'both'; names?: string[] | null }[];
    matched_points?: { lon: number; lat: number; type: 'matched' | 'interpolated' | 'unmatched'; edge_index?: number; begin_route_discontinuity?: boolean; end_route_discontinuity?: boolean }[];
}

export const DEFAULT_MATCHING_URL = 'https://valhalla1.openstreetmap.de';
// Bump when the drawn result changes, so routes matched by an older version are matched again.
const CACHE_VERSION = 'v8';
const CACHE_AGE_MS = 7 * 24 * 60 * 60 * 1000;
// Valhalla limits a trace to 16,000 points and 200 km; stay well inside both.
const MAX_BATCH_POINTS = 2000;
const MAX_BATCH_METRES = 150_000;
// Do not guess which roads were driven while the tracker was silent.
const MAX_PATH_GAP_MS = 5 * 60 * 1000;
// A road path much longer than the straight line between two fixes is a bad match.
const MAX_DETOUR = 2;
const DETOUR_ALLOWANCE_METRES = 50;
// A van that got this far between the minute before and the minute after a fix is moving.
const MOVING_METRES = 25;
const MOVEMENT_WINDOW_MS = 60 * 1000;
// Parked fixes within this distance of the stop's centre belong to that stop.
const STOP_RADIUS_METRES = 75;
const STOP_MEMORY = 30;
// A wander from a stop that stays within this distance and ends this close to it is still the stop.
const EXCURSION_METRES = 300;
const EXCURSION_RETURN_METRES = 150;
// A stop this close to the road is in traffic or at the kerb, so it is drawn on the road.
const STOP_SNAP_METRES = 15;
// A fix below this speed (metres per second) with no newer fix for this long is where the van parked.
const PARKED_SPEED = 1;
const PARKED_AFTER_MS = 2 * 60 * 1000;
// Fixes reporting a worse accuracy than this are not used to place the van.
const MAX_ACCURACY_METRES = 50;
// Never move a fix further than this onto a road, nor less than this when accuracy is optimistic.
const MAX_SNAP_METRES = 50;
const MIN_SNAP_METRES = 25;
// Half a lane: how far right of a two-way street's centre line vans are drawn.
const LANE_OFFSET_METRES = 1.75;
/** One request's result: where each fix sits on the road, that road's name, and the road driven between them. */
interface Match { snapped: (Coordinate | null)[]; paths: (Coordinate[] | null)[]; streets: (string | null)[] }
/** Results by the exact trace sent, so a finished trip is not sent again whenever the van records a new fix. */
type TraceCache = Map<string, Match & { savedAt: number }>;
interface CacheEntry { signature: string; savedAt: number; matched: MatchedRoute; traces?: [string, Match & { savedAt: number }][] }
const memoryCache = new Map<string, CacheEntry>();
const traceCaches = new Map<string, TraceCache>();

const fresh = (savedAt: number) => Number.isFinite(savedAt) && Date.now() >= savedAt && Date.now() - savedAt < CACHE_AGE_MS;

function validMatch(value: unknown, length: number): value is MatchedRoute {
    if (!value || typeof value !== 'object') return false;
    const route = value as MatchedRoute;
    const coordinate = (point: unknown) => Array.isArray(point) && point.length === 2 && point.every(Number.isFinite);
    return Array.isArray(route.positions) && route.positions.length === length && route.positions.every(point => point === null || coordinate(point))
        && Array.isArray(route.snapped) && route.snapped.length === length && route.snapped.every(value => typeof value === 'boolean')
        && Array.isArray(route.paths) && route.paths.length === Math.max(0, length - 1)
        && route.paths.every(path => path === null || (Array.isArray(path) && path.length >= 2 && path.every(coordinate)))
        && Array.isArray(route.streets) && route.streets.length === length;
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
    if (cached && cached.signature === signature && fresh(cached.savedAt) && validMatch(cached.matched, points.length)) {
        signal?.throwIfAborted();
        memoryCache.set(key, cached);
        return cached.matched;
    }
    // Kept between calls, so trips matched before a newer fix cancelled the work are not lost.
    const traces: TraceCache = traceCaches.get(key) ?? new Map(Array.isArray(cached?.traces) ? cached.traces : []);
    traceCaches.set(key, traces);
    const matched = await matchRoute(baseUrl, points, signal, onRetry, traces);
    signal?.throwIfAborted();
    const entry: CacheEntry = { signature, savedAt: Date.now(), matched, traces: [...traces] };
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
function decodePolyline6(encoded: string): Coordinate[] {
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

/**
 * OpenStreetMap draws a two-way street as one centre line; vans drive in the right-hand lane.
 * Shift the driven shape to the right of the direction of travel on two-way streets. One-way
 * streets and each carriageway of a divided road are already drawn where the traffic is.
 */
function keepRight(shape: Coordinate[], edges: NonNullable<TraceResponse['edges']>): Coordinate[] {
    const twoWay = shape.map(() => false);
    for (const edge of edges) {
        if (edge.traversability !== 'both') continue;
        for (let i = edge.begin_shape_index ?? 0; i <= (edge.end_shape_index ?? -1) && i < shape.length; i++) twoWay[i] = true;
    }
    const metres = 6371008.8 * Math.PI / 180;
    return shape.map((point, i) => {
        if (!twoWay[i]) return point;
        const scale = Math.cos(point[1] * Math.PI / 180);
        // Unit right-hand normal of the stretch from a to b, in metres east and north.
        const normal = (a: Coordinate, b: Coordinate): [number, number] | undefined => {
            const east = (b[0] - a[0]) * scale, north = b[1] - a[1];
            const length = Math.hypot(east, north);
            return length ? [north / length, -east / length] : undefined;
        };
        // The stretches arriving at and leaving this vertex, ignoring repeated points.
        let before = i, after = i;
        while (before > 0 && shape[before][0] === point[0] && shape[before][1] === point[1]) before--;
        while (after < shape.length - 1 && shape[after][0] === point[0] && shape[after][1] === point[1]) after++;
        const arriving = normal(shape[before], point), leaving = normal(point, shape[after]);
        const first = arriving ?? leaving, second = leaving ?? arriving;
        if (!first || !second) return point;
        // At a corner, move to where the two shifted stretches meet, so the line stays a half lane from both
        // streets. Averaging the two directions instead put a corner a few metres after a short stretch on the
        // wrong side of the road, drawing a hook at every turn. Hairpins are capped at twice the offset.
        const cos = first[0] * second[0] + first[1] * second[1];
        let [x, y] = [first[0] + second[0], first[1] + second[1]];
        const sum = Math.hypot(x, y);
        if (sum < 1e-6) [x, y] = second;
        else {
            const miter = Math.min(sum / Math.max(1 + cos, 1e-6), 2);
            [x, y] = [(x / sum) * miter, (y / sum) * miter];
        }
        return [point[0] + (x * LANE_OFFSET_METRES) / (metres * scale), point[1] + (y * LANE_OFFSET_METRES) / metres];
    });
}

/**
 * Split a trace into one batch per trip (`starts` holds the first fix of each), and long trips into
 * overlapping batches the public service accepts. A fix alone in its trip has nothing to match.
 */
function batches(points: GpsPoint[], starts: Set<number>): [number, number][] {
    const result: [number, number][] = [];
    let start = 0, metres = 0;
    for (let i = 1; i < points.length; i++) {
        if (starts.has(i)) {
            if (i - 1 > start) result.push([start, i - 1]);
            start = i;
            metres = 0;
            continue;
        }
        metres += distance(points[i - 1].position, points[i].position);
        if (i - start + 1 >= MAX_BATCH_POINTS || metres >= MAX_BATCH_METRES || i === points.length - 1) {
            result.push([start, i]);
            start = i;
            metres = 0;
        }
    }
    return result;
}

/** Snap one batch of fixes with a single request. */
async function matchBatch(url: URL, batch: GpsPoint[], signal?: AbortSignal, onRetry?: () => void): Promise<Match> {
    const snapped: (Coordinate | null)[] = batch.map(() => null);
    const paths: (Coordinate[] | null)[] = batch.slice(1).map(() => null);
    const streets: (string | null)[] = batch.map(() => null);
    const body = JSON.stringify({
        shape: batch.map(point => ({ lon: point.position[0], lat: point.position[1] })),
        costing: 'auto',
        shape_match: 'map_snap',
        filters: { action: 'include', attributes: ['shape', 'edge.begin_shape_index', 'edge.end_shape_index', 'edge.traversability', 'edge.names', 'matched.point', 'matched.type', 'matched.edge_index', 'matched.begin_route_discontinuity', 'matched.end_route_discontinuity'] }
    });
    const response = await fetchWithRetry(url, body, signal, onRetry);
    // A 400 means this stretch could not be matched (for example far from any road); keep it as recorded.
    if (response.status === 400) return { snapped, paths, streets };
    if (!response.ok) throw new Error(`Map matching returned ${response.status}`);
    const result: TraceResponse = await response.json();
    const matchedPoints = result.matched_points;
    const edges = result.edges;
    if (!result.shape || !edges || !matchedPoints || matchedPoints.length !== batch.length) return { snapped, paths, streets };
    const shape = keepRight(decodePolyline6(result.shape), edges);
    if (shape.length < 2) return { snapped, paths, streets };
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
        snapped[i] = offset === undefined ? null : pointAlong(shape, cumulative, offset).point;
        // A road can have several names, the street's own first and then numbers such as "O1".
        streets[i] = edge?.names?.[0] ?? null;
        if (i > 0) paths[i - 1] = continuous && previous !== undefined && offset !== undefined ? slice(shape, cumulative, previous, offset) : null;
        previous = offset;
    }
    return { snapped, paths, streets };
}

/** Snap a list of fixes, trip by trip; paths are not yet checked for gaps or detours. Results are reused from and kept in `cache`. */
async function matchFixes(url: URL, points: GpsPoint[], starts: Set<number>, signal?: AbortSignal, onRetry?: () => void, cache: TraceCache = new Map()): Promise<Match> {
    const snapped: (Coordinate | null)[] = points.map(() => null);
    const paths: (Coordinate[] | null)[] = points.slice(1).map(() => null);
    const streets: (string | null)[] = points.map(() => null);
    const used = new Set<string>();
    for (const [first, last] of batches(points, starts)) {
        const batch = points.slice(first, last + 1);
        const trace = JSON.stringify(batch.map(point => point.position));
        let match = cache.get(trace);
        if (!match || !fresh(match.savedAt)) {
            match = { ...await matchBatch(url, batch, signal, onRetry), savedAt: Date.now() };
            cache.set(trace, match);
        }
        used.add(trace);
        match.snapped.forEach((point, i) => { snapped[first + i] = point; });
        match.paths.forEach((path, i) => { paths[first + i] = path; });
        match.streets.forEach((street, i) => { streets[first + i] = street; });
    }
    for (const trace of cache.keys()) if (!used.has(trace)) cache.delete(trace);
    return { snapped, paths, streets };
}

function median(values: number[]): number {
    const sorted = [...values].sort((a, b) => a - b);
    const middle = sorted.length >> 1;
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function centre(positions: Coordinate[]): Coordinate {
    return [median(positions.map(position => position[0])), median(positions.map(position => position[1]))];
}

/**
 * Whether the van really went somewhere around each fix: compare where it was over the
 * minute before with the minute after. Medians ignore single wild fixes, so a parked van's
 * wobble stays "parked", while slow city driving, turns and traffic lights stay "moving".
 */
function movement(points: GpsPoint[], usable: boolean[]): boolean[] {
    return points.map((point, i) => {
        if (!usable[i]) return false;
        const side = (step: -1 | 1) => {
            const positions = [point.position];
            for (let j = i + step, previous = i; j >= 0 && j < points.length; j += step) {
                if (!usable[j]) continue;
                if (Math.abs(points[j].timestamp - points[previous].timestamp) > MAX_PATH_GAP_MS) break;
                // Always include the neighbouring fix, so sparse traces still show their movement.
                if (positions.length > 1 && Math.abs(points[j].timestamp - point.timestamp) > MOVEMENT_WINDOW_MS) break;
                positions.push(points[j].position);
                previous = j;
            }
            return centre(positions);
        };
        return distance(side(-1), side(1)) >= MOVING_METRES;
    });
}

interface Group { anchor: number; stop: boolean; members: Coordinate[] }

/**
 * Group fixes into moves (one fix each) and stops (all fixes while parked in one place).
 * Each group is matched once: a stop at the centre of its fixes, so wobble never becomes a drive.
 * Returns each fix's group anchor (the group's first fix) and the groups by anchor.
 */
function groupFixes(points: GpsPoint[]): { anchors: number[]; groups: Map<number, Group> } {
    const usable = points.map(point => point.accuracy === undefined || point.accuracy <= MAX_ACCURACY_METRES);
    const moving = movement(points, usable);
    const anchors: number[] = [];
    const groups = new Map<number, Group>();
    let current: Group | undefined;
    for (let i = 0; i < points.length; i++) {
        const position = points[i].position;
        if (!usable[i]) {
            // A fix too inaccurate to place belongs wherever the van was just before,
            // or, after a long silence, wherever it shows up next.
            anchors.push(current && i > 0 && points[i].timestamp - points[i - 1].timestamp <= MAX_PATH_GAP_MS ? current.anchor : -1);
            continue;
        }
        if (!moving[i] && current?.stop) {
            const here = centre(current.members.slice(-STOP_MEMORY));
            const next = points.findIndex((_, j) => j > i && usable[j]);
            // A single wild fix between two at the stop is noise, not a trip around the block.
            const wild = next >= 0 && !moving[next] && distance(here, points[next].position) <= STOP_RADIUS_METRES;
            if (distance(here, position) <= STOP_RADIUS_METRES || wild) {
                if (distance(here, position) <= STOP_RADIUS_METRES) current.members.push(position);
                anchors.push(current.anchor);
                continue;
            }
        }
        current = { anchor: i, stop: !moving[i], members: [position] };
        groups.set(i, current);
        anchors.push(i);
    }
    // Unplaced fixes join the next group (or the last one at the end of the trace).
    for (let i = anchors.length - 1, next = -1; i >= 0; i--) {
        if (anchors[i] >= 0) next = anchors[i];
        else anchors[i] = next;
    }
    for (let i = 0, previous = -1; i < anchors.length; i++) {
        if (anchors[i] >= 0) previous = anchors[i];
        else anchors[i] = previous;
    }
    absorbExcursions(points, anchors, groups);
    return { anchors, groups };
}

/**
 * A parked van does not move, but its GPS can wander a couple of hundred metres (worse indoors
 * or between buildings), sometimes with believable speeds. So a van only counts as having left a
 * stop once it gets well away or settles somewhere else: a wander that comes back is merged into
 * the stop, as is the latest wander that has not yet gone clearly away.
 */
function absorbExcursions(points: GpsPoint[], anchors: number[], groups: Map<number, Group>) {
    const order = [...groups.keys()];
    const merged = new Map<number, number>();
    const absorb = (stop: Group, anchors: number[], following?: Group) => {
        if (following) stop.members.push(...following.members);
        for (const anchor of anchors) { merged.set(anchor, stop.anchor); groups.delete(anchor); }
    };
    // Fixes before the first stop that never got clearly away from it were already parked there.
    const first = order.findIndex(anchor => groups.get(anchor)?.stop);
    if (first > 0) {
        const stop = groups.get(order[first]);
        if (stop && order.slice(0, first).every(anchor => distance(centre(stop.members), points[anchor].position) <= EXCURSION_RETURN_METRES)) {
            const start: Group = { anchor: order[0], stop: true, members: stop.members };
            groups.set(order[0], start);
            absorb(start, order.slice(1, first + 1));
            order.splice(1, first);
        }
    }
    const where = (anchor: number) => {
        const group = groups.get(anchor);
        return group?.stop ? centre(group.members) : points[anchor].position;
    };
    for (let k = 0; k < order.length; k++) {
        const stop = groups.get(order[k]);
        if (!stop?.stop) continue;
        const here = centre(stop.members);
        // Follow the wander (including pauses) while it stays near; remember the last time it came back.
        let last = k, j = k + 1;
        for (; j < order.length && distance(here, where(order[j])) <= EXCURSION_METRES; j++) {
            if (groups.get(order[j])?.stop && distance(here, where(order[j])) <= EXCURSION_RETURN_METRES) last = j;
        }
        // The latest wander has not gone clearly away yet, so the van is still parked.
        if (j === order.length && order.slice(last + 1).every(anchor => distance(here, where(anchor)) <= EXCURSION_RETURN_METRES)) last = order.length - 1;
        if (last === k) continue;
        const absorbed = order.slice(k + 1, last + 1);
        for (const anchor of absorbed) {
            const group = groups.get(anchor);
            if (group?.stop && distance(here, centre(group.members)) <= EXCURSION_RETURN_METRES) stop.members.push(...group.members);
        }
        absorb(stop, absorbed);
        order.splice(k + 1, absorbed.length);
    }
    for (let i = 0; i < anchors.length; i++) anchors[i] = merged.get(anchors[i]) ?? anchors[i];
}

/**
 * Whether the van stood still at this fix until it drove off much later (or still stands there).
 * While parked the van saves only its spot, averaged from all its fixes, so the last fix before it leaves is the most exact.
 */
function parkedAt(points: GpsPoint[], i: number): boolean {
    const { speed, timestamp } = points[i];
    if (speed === undefined || speed >= PARKED_SPEED) return false;
    const next = points[i + 1];
    return !next || next.timestamp - timestamp >= PARKED_AFTER_MS;
}

/** How far a fix may be moved onto a road before the match is treated as a different road. */
function maxSnapMetres(point: GpsPoint): number {
    return Math.min(MAX_SNAP_METRES, Math.max(MIN_SNAP_METRES, 2 * (point.accuracy ?? 0)));
}

/**
 * Snap the trace to roads and keep the road geometry driven between consecutive fixes.
 * Moving fixes go onto the road. A stop goes onto the road only when it is right next to it
 * (stopped in traffic or parked at the kerb); a van parked in a yard keeps its spot.
 */
export async function matchRoute(baseUrl: string, points: GpsPoint[], signal?: AbortSignal, onRetry?: () => void, cache?: TraceCache): Promise<MatchedRoute> {
    const url = new URL('trace_attributes', `${baseUrl.replace(/\/+$/, '')}/`);
    const { anchors, groups } = groupFixes(points);
    if (!groups.size) return { positions: points.map(() => null), snapped: points.map(() => false), paths: points.slice(1).map(() => null), streets: points.map(() => null) };
    const kept = [...new Set(anchors)];
    const order = new Map(kept.map((index, position) => [index, position]));
    // Each group is represented by one fix: a stop by the centre of its fixes.
    const representatives = kept.map(index => {
        const group = groups.get(index);
        return group?.stop ? { ...points[index], position: centre(group.members) } : points[index];
    });
    // After a silence the van can turn up anywhere, so each trip is matched on its own. Matched together, the
    // matcher explains how the van got from its parking spot to the next fix by moving the start of the trip onto a nearby road.
    const starts = new Set<number>();
    for (let i = 1; i < points.length; i++) {
        if (anchors[i] !== anchors[i - 1] && points[i].timestamp - points[i - 1].timestamp > MAX_PATH_GAP_MS) starts.add(order.get(anchors[i]) ?? -1);
    }
    const fixes = await matchFixes(url, representatives, starts, signal, onRetry, cache);
    // A fix snapped further than its accuracy allows probably landed on the wrong road.
    const plausible = representatives.map((point, position) => {
        const fix = fixes.snapped[position];
        return fix && distance(fix, point.position) <= maxSnapMetres(point) ? fix : null;
    });
    // Where the van parked, its own averaged spot is more exact than a road or the centre of the stop's fixes.
    const parkedSpot = new Map<number, Coordinate>();
    points.forEach((point, i) => { if (parkedAt(points, i)) parkedSpot.set(anchors[i], point.position); });
    const display = kept.map((index, position) => {
        const spot = parkedSpot.get(index);
        if (spot) return { position: spot, snapped: false };
        const fix = plausible[position];
        if (!groups.get(index)?.stop) return { position: fix, snapped: Boolean(fix) };
        const kerb = fix && distance(fix, representatives[position].position) <= STOP_SNAP_METRES;
        return { position: kerb ? fix : representatives[position].position, snapped: Boolean(kerb) };
    });
    const groupOf = (i: number) => order.get(anchors[i]) ?? -1;
    const positions = points.map((_, i) => display[groupOf(i)]?.position ?? (anchors[i] === i ? null : points[anchors[i]].position));
    const snapped = points.map((_, i) => Boolean(display[groupOf(i)]?.snapped));
    const streets = points.map((_, i) => plausible[groupOf(i)] ? fixes.streets[groupOf(i)] : null);
    const at = (i: number) => positions[i] ?? points[i].position;
    const paths = points.slice(1).map((point, i): Coordinate[] | null => {
        if (anchors[i] === anchors[i + 1]) return [at(i), at(i)];
        if (point.timestamp - points[i].timestamp > MAX_PATH_GAP_MS) return null;
        // The matched leg runs from point i's group to point i + 1's group.
        const from = groupOf(i), to = groupOf(i + 1);
        const path = to === from + 1 ? fixes.paths[from] : null;
        if (!path || !plausible[from] || !plausible[to]) return null;
        // Reject loops the matcher invented to explain inaccurate fixes.
        const straight = distance(representatives[from].position, representatives[to].position);
        if (pathLength(path) > straight * MAX_DETOUR + DETOUR_ALLOWANCE_METRES) return null;
        // Leave and join the road from a stop's own spot when it is not on the road.
        return [...(snapped[i] ? [] : [at(i)]), ...path, ...(snapped[i + 1] ? [] : [at(i + 1)])];
    });
    return { positions, snapped, paths, streets };
}
