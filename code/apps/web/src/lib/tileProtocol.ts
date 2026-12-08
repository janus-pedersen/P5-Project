import { addProtocol } from 'maplibre-gl';
import { TILE_PROTOCOL } from './mapStyle';
import { withoutTunnelStubs } from './tunnelStubs';

const TILE_PATH = /\/(\d+)\/\d+\/(\d+)\.pbf(?:\?|$)/;

/**
 * Lets the map load OpenFreeMap's tiles through `withoutTunnelStubs`. The style points the base source at
 * `fleet-tiles://` (see `enrichStyle`), and this fetches the same address over https. The source's TileJSON comes
 * back with its tile addresses on the same scheme, so the tiles come through here too.
 */
export function registerTileProtocol() {
    addProtocol(TILE_PROTOCOL, async (params, abortController) => {
        const url = params.url.replace(`${TILE_PROTOCOL}://`, 'https://');
        const response = await fetch(url, { signal: abortController.signal });
        if (params.type === 'json') {
            if (!response.ok) throw new Error(`Map tiles description returned ${response.status}`);
            const tileJson = await response.json() as { tiles?: string[] };
            return { data: { ...tileJson, tiles: tileJson.tiles?.map(tile => tile.replace(/^https:\/\//, `${TILE_PROTOCOL}://`)) } };
        }
        // No tile there (open sea, beyond the data): an empty tile, as MapLibre treats a 404 itself.
        if (response.status === 204 || response.status === 404) return { data: new ArrayBuffer(0) };
        if (!response.ok) throw new Error(`Map tile returned ${response.status}`);
        const data = await response.arrayBuffer();
        const tile = TILE_PATH.exec(url);
        if (!tile || data.byteLength === 0) return { data };
        try {
            return { data: withoutTunnelStubs(data, Number(tile[1]), Number(tile[2])) };
        } catch (error) {
            console.warn('Could not tidy a map tile, showing it as it came', error);
            return { data };
        }
    });
}
