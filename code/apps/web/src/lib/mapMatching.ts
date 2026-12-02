import type { GpsPoint } from './devices';

type Coordinate = [number, number];
interface MatchResponse {
    code: string;
    tracepoints?: ({ location: Coordinate; matchings_index: number } | null)[];
    matchings?: { geometry: { type: 'LineString'; coordinates: Coordinate[] }; confidence: number }[];
}
export interface MatchedRoute { segments: Coordinate[][]; position?: Coordinate; heading?: number }

export const DEFAULT_OSRM_URL = 'https://routing.openstreetmap.de/routed-car';
const CACHE_VERSION = 'v1';
const CACHE_AGE_MS = 7 * 24 * 60 * 60 * 1000;
interface CacheEntry { signature: string; savedAt: number; matched: MatchedRoute }
const memoryCache = new Map<string, CacheEntry>();

function validMatch(value: unknown): value is MatchedRoute {
    if (!value || typeof value !== 'object') return false;
    const route = value as MatchedRoute;
    const coordinate = (point: unknown) => Array.isArray(point) && point.length === 2 && point.every(Number.isFinite);
    return Array.isArray(route.segments) && route.segments.length > 0 && route.segments.every(segment => Array.isArray(segment) && segment.length >= 2 && segment.every(coordinate))
        && (route.position === undefined || coordinate(route.position)) && (route.heading === undefined || Number.isFinite(route.heading));
}

/** Cache only successful matches, and invalidate when the service or any matching input changes. */
export async function matchRouteCached(baseUrl: string, deviceId: string, points: GpsPoint[], signal?: AbortSignal, onRetry?: () => void): Promise<MatchedRoute> {
    const key = `rfidtool:road-match:${CACHE_VERSION}:${encodeURIComponent(baseUrl)}:${encodeURIComponent(deviceId)}`;
    const signature = JSON.stringify(points.map(point => [point.position[0], point.position[1], point.timestamp, point.accuracy ?? null]));
    let cached = memoryCache.get(key);
    if (!cached) {
        try {
            const value = localStorage.getItem(key);
            if (value) cached = JSON.parse(value) as CacheEntry;
        } catch { /* Storage can be disabled or full. */ }
    }
    if (cached && cached.signature === signature && Number.isFinite(cached.savedAt) && Date.now() >= cached.savedAt && Date.now() - cached.savedAt < CACHE_AGE_MS && validMatch(cached.matched)) {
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

function limitedFetch(url: URL, signal?: AbortSignal): Promise<Response> {
    const run = async () => {
        const execute = async () => {
            signal?.throwIfAborted();
            const blockedUntil = rateLimitedUntil.get(url.origin) ?? 0;
            if (blockedUntil > Date.now()) throw new RateLimitError(blockedUntil);
            const started = Date.now();
            try {
                const response = await fetch(url, { signal });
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
            ? navigator.locks.request('rfidtool-osrm', { signal }, execute)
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
async function fetchWithRetry(url: URL, signal?: AbortSignal, onRetry?: () => void): Promise<Response> {
    try {
        return await limitedFetch(url, signal);
    } catch (error) {
        if (!(error instanceof RateLimitError)) throw error;
        const delay = Math.max(0, error.retryAt - Date.now());
        if (delay > MAX_AUTO_RETRY_DELAY) throw error;
        onRetry?.();
        await waitForRetry(delay + 250 + Math.random() * 750, signal);
        return limitedFetch(url, signal);
    }
}

function bearing(from: Coordinate, to: Coordinate): number {
    const r = Math.PI / 180;
    const a = from[1] * r, b = to[1] * r, delta = (to[0] - from[0]) * r;
    return (Math.atan2(Math.sin(delta) * Math.cos(b), Math.cos(a) * Math.sin(b) - Math.sin(a) * Math.cos(b) * Math.cos(delta)) / r + 360) % 360;
}

/** Match bounded batches; null/outlier points and split traces stay unmatched. */
export async function matchRoute(baseUrl: string, points: GpsPoint[], signal?: AbortSignal, onRetry?: () => void): Promise<MatchedRoute> {
    const segments: Coordinate[][] = [];
    let position: Coordinate | undefined;
    let heading: number | undefined;
    for (let start = 0; start < points.length - 1; start += 99) {
        const batch = points.slice(start, start + 100);
        const coordinates = batch.map(point => point.position.join(',')).join(';');
        const url = new URL(`match/v1/driving/${coordinates}`, `${baseUrl.replace(/\/+$/, '')}/`);
        url.search = new URLSearchParams({ geometries: 'geojson', overview: 'full', gaps: 'split', timestamps: batch.map(point => Math.floor(point.timestamp / 1000)).join(';'), radiuses: batch.map(point => String(point.accuracy ?? 10)).join(';') }).toString();
        const response = await fetchWithRetry(url, signal, onRetry);
        if (!response.ok) throw new Error(`Map matching returned ${response.status}`);
        const result: MatchResponse = await response.json();
        if (result.code !== 'Ok' || !result.matchings || !result.tracepoints) throw new Error('No road match found');
        for (const match of result.matchings) {
            if (match.geometry?.type === 'LineString' && match.geometry.coordinates.length >= 2) segments.push(match.geometry.coordinates);
        }
        // Only move the van if the final recorded point itself was matched.
        if (start + batch.length === points.length) {
            const last = result.tracepoints[result.tracepoints.length - 1];
            const geometry = last && result.matchings[last.matchings_index]?.geometry.coordinates;
            if (last && geometry && geometry.length >= 2) {
                position = last.location;
                for (let i = geometry.length - 2; i >= 0; i--) {
                    if (geometry[i][0] !== geometry[geometry.length - 1][0] || geometry[i][1] !== geometry[geometry.length - 1][1]) {
                        heading = bearing(geometry[i], geometry[geometry.length - 1]);
                        break;
                    }
                }
            }
        }
    }
    if (!segments.length) throw new Error('No road match found');
    return { segments, position, heading };
}
