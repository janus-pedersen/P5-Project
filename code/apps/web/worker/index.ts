interface Secrets {
    /** Datafordeler API key for the Danish aerial photos. Set with `wrangler secret put DATAFORDELER_API_KEY`. */
    DATAFORDELER_API_KEY?: string;
}

const ORTHOPHOTO_PATH = /^\/tiles\/orto\/(\d{1,2})\/(\d{1,7})\/(\d{1,7})\.jpg$/;
const ORTHOPHOTO_MIN_ZOOM = 7;
const ORTHOPHOTO_MAX_ZOOM = 20;
// Denmark incl. Bornholm (west, south, east, north). Matches DANISH_AERIAL.bounds in the frontend;
// refusing other tiles stops anyone from spending our Datafordeler allowance on the rest of the world.
const DENMARK = [7.9, 54.5, 15.3, 57.8];

const tileX = (lon: number, z: number) => Math.floor((lon + 180) / 360 * 2 ** z);
const tileY = (lat: number, z: number) => Math.floor((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * 2 ** z);
const inDenmark = (z: number, x: number, y: number) =>
    x >= tileX(DENMARK[0], z) && x <= tileX(DENMARK[2], z) && y >= tileY(DENMARK[3], z) && y <= tileY(DENMARK[1], z);
const ORTHOPHOTO_UPSTREAM = 'https://wmts.datafordeler.dk/GeoDanmarkOrto/orto_foraar_webm/1.0.0/WMTS/orto_foraar_webm/default/DFD_GoogleMapsCompatible';
// The photos are flown once a year, so tiles can be cached for a long time.
const ORTHOPHOTO_CACHE_SECONDS = 30 * 24 * 60 * 60;

/** Fetches a Danish orthophoto tile, keeping the API key on the server. */
async function orthophotoTile(match: RegExpExecArray, apiKey: string | undefined): Promise<Response> {
    const [z, x, y] = match.slice(1).map(Number);
    if (!apiKey || z < ORTHOPHOTO_MIN_ZOOM || z > ORTHOPHOTO_MAX_ZOOM || !inDenmark(z, x, y)) return new Response(null, { status: 404 });
    const upstream = await fetch(`${ORTHOPHOTO_UPSTREAM}/${z}/${y}/${x}.jpg?apikey=${encodeURIComponent(apiKey)}`, {
        // Cache by status so a refused or failed request (a new key still activating) is retried, not kept for a month.
        cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': ORTHOPHOTO_CACHE_SECONDS, '404': 86400, '500-599': 0 } }
    } as RequestInit);
    // Never pass Datafordeler's error body on: it can echo request details.
    if (!upstream.ok) return new Response(null, { status: upstream.status === 404 ? 404 : 502 });
    return new Response(upstream.body, {
        headers: { 'content-type': upstream.headers.get('content-type') ?? 'image/jpeg', 'cache-control': `public, max-age=${ORTHOPHOTO_CACHE_SECONDS}` }
    });
}

export default {
    fetch(request, env) {
        const url = new URL(request.url);

        // Redirect all `/api` requests to the server worker
        if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
            // Remove `/api` prefix
            url.pathname = url.pathname.replace(/^\/api(?=\/|$)/, '') || '/';

            return env.SERVER.fetch(new Request(url, request));
        }

        const orthophoto = request.method === 'GET' ? ORTHOPHOTO_PATH.exec(url.pathname) : null;
        if (orthophoto) return orthophotoTile(orthophoto, env.DATAFORDELER_API_KEY);

        return new Response(null, { status: 404 });
    }
} satisfies ExportedHandler<Env & Secrets>;
