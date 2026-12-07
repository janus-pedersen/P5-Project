interface Secrets {
    /** Datafordeler API key for the Danish aerial photos. Set with `wrangler secret put DATAFORDELER_API_KEY`. */
    DATAFORDELER_API_KEY?: string;
}

const ORTHOPHOTO_PATH = /^\/tiles\/orto\/(\d{1,2})\/(\d{1,7})\/(\d{1,7})\.jpg$/;
const ORTHOPHOTO_MAX_ZOOM = 20;
const ORTHOPHOTO_UPSTREAM = 'https://wmts.datafordeler.dk/GeoDanmarkOrto/orto_foraar_webm/1.0.0/WMTS/orto_foraar_webm/default/DFD_GoogleMapsCompatible';
// The photos are flown once a year, so tiles can be cached for a long time.
const ORTHOPHOTO_CACHE_SECONDS = 30 * 24 * 60 * 60;

/** Fetches a Danish orthophoto tile, keeping the API key on the server. */
async function orthophotoTile(match: RegExpExecArray, apiKey: string | undefined): Promise<Response> {
    const [z, x, y] = match.slice(1).map(Number);
    if (!apiKey || z > ORTHOPHOTO_MAX_ZOOM || x >= 2 ** z || y >= 2 ** z) return new Response(null, { status: 404 });
    const upstream = await fetch(`${ORTHOPHOTO_UPSTREAM}/${z}/${y}/${x}.jpg?apikey=${encodeURIComponent(apiKey)}`, {
        cf: { cacheEverything: true, cacheTtl: ORTHOPHOTO_CACHE_SECONDS }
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
