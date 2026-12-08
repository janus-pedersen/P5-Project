import { VectorTile, type VectorTileFeature, type VectorTileLayer } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { fromVectorTileJs, type VectorTileFeatureLike, type VectorTileLayerLike } from '@maplibre/vt-pbf';

// Railway tunnels are hidden on our map (see mapStyle.ts), as on Apple Maps. A tunnel line in OpenStreetMap is often
// broken by short open stretches, a cutting or a vent, which on their own show up as stray bits of track in the middle
// of the street (Øresundsbanen under Sydhavnsgade in Copenhagen has two). Apple leaves those out too. A style filter
// can't, because the tiles join every surface track into one feature, so the stretches are cut out of the tiles here.

/** Open stretches up to this long between two tunnel mouths are left out. */
const MAX_STUB_METRES = 300;
/** How close a stretch's end has to be to a tunnel's end to count as joining it. */
const JOIN_METRES = 1.5;
const RAIL_CLASSES = new Set(['rail', 'transit']);
const LINE = 2;

type Line = ReturnType<VectorTileFeature['loadGeometry']>[number];

const length = (line: Line) => line.reduce((sum, point, i) => i === 0 ? 0 : sum + point.dist(line[i - 1]), 0);

/**
 * The vector tile at zoom `z` and row `y` without the short open stretches of railway that run from one tunnel to
 * another. The tile comes back as it was when there are none, which is nearly always.
 */
export function withoutTunnelStubs(data: ArrayBuffer, z: number, y: number): ArrayBuffer {
    const tile = new VectorTile(new PbfReader(data));
    const layer = tile.layers.transportation;
    if (!layer) return data;
    const mouths: Line = [];
    const open: number[] = [];
    for (let i = 0; i < layer.length; i++) {
        const feature = layer.feature(i);
        if (feature.type !== LINE || !RAIL_CLASSES.has(String(feature.properties.class))) continue;
        if (feature.properties.brunnel === 'tunnel') for (const line of feature.loadGeometry()) mouths.push(line[0], line[line.length - 1]);
        else if (feature.properties.brunnel === undefined) open.push(i);
    }
    if (mouths.length === 0 || open.length === 0) return data;

    // Ground metres per tile unit at this tile's latitude.
    const n = Math.PI * (1 - (2 * (y + 0.5)) / 2 ** z);
    const metresPerUnit = (40_075_017 * Math.cos(Math.atan(Math.sinh(n)))) / 2 ** z / layer.extent;
    const join = Math.max(1, JOIN_METRES / metresPerUnit);
    const atMouth = (point: Line[number]) => mouths.some(mouth => mouth.dist(point) <= join);
    const isStub = (line: Line) => line.length > 1 && length(line) * metresPerUnit <= MAX_STUB_METRES && atMouth(line[0]) && atMouth(line[line.length - 1]);

    const trimmed = new Map<number, Line[]>();
    for (const i of open) {
        const lines = layer.feature(i).loadGeometry();
        const kept = lines.filter(line => !isStub(line));
        if (kept.length < lines.length) trimmed.set(i, kept);
    }
    if (trimmed.size === 0) return data;

    const keep = Array.from({ length: layer.length }, (_, i) => i).filter(i => trimmed.get(i)?.length !== 0);
    const transportation: VectorTileLayerLike = {
        version: layer.version, name: layer.name, extent: layer.extent, length: keep.length,
        feature: (index: number): VectorTileFeatureLike => {
            const i = keep[index];
            const feature = layer.feature(i);
            const lines = trimmed.get(i);
            return lines ? { type: feature.type, properties: feature.properties, id: feature.id, extent: feature.extent, loadGeometry: () => lines } : feature;
        }
    };
    const layers: Record<string, VectorTileLayer | VectorTileLayerLike> = { ...tile.layers, transportation };
    const encoded = fromVectorTileJs({ layers });
    return encoded.buffer.slice(encoded.byteOffset, encoded.byteOffset + encoded.byteLength) as ArrayBuffer;
}
