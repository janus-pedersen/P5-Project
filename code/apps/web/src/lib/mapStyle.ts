import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl';

// Our own layers (aerial photo, 3D buildings) sit just before this hidden layer,
// so they are above roads and land but below every label.
export const LABELS_ANCHOR = 'labels-anchor';

// Both themes are drawn from OpenFreeMap's positron layers and recoloured here: the upstream
// dark style is near-black with roads you can barely see.
export const BASE_STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';
// The base tiles load through this scheme, which tileProtocol.ts handles, so railway stubs between tunnels are cut out.
export const TILE_PROTOCOL = 'fleet-tiles';

// Worldwide aerial photos without a key. Aalborg has photos up to z17; deeper requests 404, so MapLibre stretches z17 instead.
export const WORLD_AERIAL = {
    tiles: ['https://tiles.versatiles.org/tiles/satellite-raster/{z}/{x}/{y}'],
    maxzoom: 17,
    attribution: '<a href="https://versatiles.org/sources/" target="_blank" rel="noreferrer">VersaTiles sources</a>'
};
// The Danish agency's spring orthophotos, sharp down to z20. Our worker adds the API key.
// Drawn over the worldwide photos, which show through wherever a Danish tile is missing.
export const DANISH_AERIAL = {
    tiles: ['/tiles/orto/{z}/{x}/{y}.jpg'],
    minzoom: 7,
    maxzoom: 20,
    bounds: [7.9, 54.5, 15.3, 57.8] as [number, number, number, number],
    attribution: 'Orthophoto: <a href="https://datafordeler.dk" target="_blank" rel="noreferrer">Klimadatastyrelsen, GeoDanmark</a>'
};

// Image ids of our own POI badges, drawn at runtime by mapIcons.ts.
export const POI_ICON = { fuel: 'poi-fuel', charging: 'poi-charging', merchant: 'poi-merchant', parking: 'poi-parking' } as const;

export interface Palette {
    land: string; residential: string; water: string; waterLine: string; waterLabel: string; park: string; wood: string; industrial: string;
    building: string; buildingOutline: string; extrusion: string; extrusionTall: string;
    motorway: string; motorwayCasing: string; major: string; majorCasing: string; minor: string; minorCasing: string; path: string;
    rail: string; railDash: string; aeroway: string; boundary: string;
    street: string; place: string; neighbourhood: string; halo: string; housenumber: string; poiLabel: string;
    sky: string; horizon: string; sunlight: string;
}

// Light follows CARTO Voyager and Google Maps: warm off-white land, white streets, soft green and blue.
// Dark follows Google's night style: blue-grey land with roads lighter than the ground, never pure black.
// Both stay muted so the green van routes are the most colourful thing on the map.
export const palettes: Record<'light' | 'dark', Palette> = {
    light: {
        land: '#f5f3ee', residential: '#f1eee8', water: '#b9d6e3', waterLine: '#a9cbdb', waterLabel: '#5a87a0', park: '#d6e8cc', wood: '#cde2c1', industrial: '#ece8ef',
        building: '#e6e1d9', buildingOutline: '#d9d2c7', extrusion: '#e3ddd3', extrusionTall: '#e9e6e1',
        motorway: '#f7d68f', motorwayCasing: '#e3ba6a', major: '#ffffff', majorCasing: '#dad4c9', minor: '#ffffff', minorCasing: '#e3ded4', path: '#e4dfd5',
        rail: '#cdc8bf', railDash: '#f5f3ee', aeroway: '#e8e5df', boundary: '#b8b2c8',
        street: '#5f6672', place: '#39424e', neighbourhood: '#7d838c', halo: '#ffffff', housenumber: '#8d8a84', poiLabel: '#5f6672',
        sky: '#a9cbe6', horizon: '#eef2f3', sunlight: '#fffcf7'
    },
    dark: {
        land: '#232a34', residential: '#242b36', water: '#16212e', waterLine: '#1b2938', waterLabel: '#6a88a4', park: '#25352b', wood: '#223127', industrial: '#282d37',
        building: '#2c333e', buildingOutline: '#343c48', extrusion: '#3e4756', extrusionTall: '#4a5466',
        motorway: '#86765a', motorwayCasing: '#1a2029', major: '#556071', majorCasing: '#1b212a', minor: '#3d4653', minorCasing: '#1d232c', path: '#343c48',
        rail: '#46505d', railDash: '#232a34', aeroway: '#2b323d', boundary: '#4f5768',
        street: '#aab3c0', place: '#e2e7ee', neighbourhood: '#8b95a3', halo: '#232a34', housenumber: '#7e8794', poiLabel: '#b7c0cc',
        sky: '#0e151f', horizon: '#34404f', sunlight: '#c9d6ea'
    }
};

// Place names start fading out at this zoom and are gone by street level (zoom 16).
const PLACE_MAX_ZOOM = 15.5;

const paint = (layer: LayerSpecification, values: Record<string, unknown>) => ({ ...layer, paint: { ...layer.paint, ...values } }) as LayerSpecification;

/** New colours for each positron layer we keep, by layer id. */
function recolour(layer: LayerSpecification, c: Palette): LayerSpecification {
    const id = layer.id;
    if (id === 'background') return paint(layer, { 'background-color': c.land });
    if (id === 'park') return paint(layer, { 'fill-color': c.park });
    if (id === 'landcover_wood') return paint(layer, { 'fill-color': c.wood });
    if (id === 'water') return paint(layer, { 'fill-color': c.water });
    if (id === 'waterway') return paint(layer, { 'line-color': c.waterLine });
    if (id === 'landuse_residential') return paint(layer, { 'fill-color': c.residential });
    if (id === 'road_area_pier' || id === 'road_pier') return paint(layer, { [layer.type === 'fill' ? 'fill-color' : 'line-color']: c.land });
    // Our 3D layer replaces the flat footprints once zoomed in.
    if (id === 'building') return { ...paint(layer, { 'fill-color': c.building, 'fill-outline-color': c.buildingOutline, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 15, 1] }), minzoom: 14 } as LayerSpecification;
    if (id === 'aeroway-area' || id === 'aeroway-runway') return paint(layer, { [layer.type === 'fill' ? 'fill-color' : 'line-color']: c.aeroway });
    if (id.startsWith('aeroway')) return paint(layer, { 'line-color': c.minorCasing });
    if (id === 'highway_path') return paint(layer, { 'line-color': c.path });
    if (id === 'highway_minor') return paint(layer, { 'line-color': c.minor, 'line-opacity': 1 });
    if (id === 'highway_major_casing') return paint(layer, { 'line-color': c.majorCasing });
    if (id === 'highway_major_inner') return paint(layer, { 'line-color': c.major });
    if (id === 'highway_major_subtle') return paint(layer, { 'line-color': c.majorCasing });
    if (id.includes('motorway') && id.endsWith('casing')) return paint(layer, { 'line-color': c.motorwayCasing });
    if (id.includes('motorway') && id.endsWith('inner')) return paint(layer, { 'line-color': c.motorway, 'line-opacity': id.startsWith('tunnel') ? 0.6 : 1 });
    if (id === 'highway_motorway_subtle') return paint(layer, { 'line-color': c.motorway });
    // Railways in a tunnel are hidden, as positron already does for the metro: drawn like surface tracks, they look like
    // a line you could see from the street (Øresundsbanen under Sydhavnsgade in Copenhagen, for one).
    if (id.startsWith('railway') && layer.type === 'line') return { ...paint(layer, { 'line-color': id.endsWith('dashline') ? c.railDash : c.rail }), filter: ['all', layer.filter ?? true, ['!=', ['get', 'brunnel'], 'tunnel']] } as LayerSpecification;
    if (id.startsWith('boundary')) return paint(layer, { 'line-color': c.boundary });
    if (id.startsWith('highway-name')) return paint(layer, { 'text-color': c.street, 'text-halo-color': c.halo, 'text-halo-width': 1.6, 'text-halo-blur': 0 });
    // Route numbers help when zoomed out, but at street level they are clutter.
    if (id.startsWith('highway-shield') || id === 'road_shield_us') return { ...layer, maxzoom: 13.5 };
    // Water names are smaller and halo-less, so they read as part of the water rather than another label.
    if (id.startsWith('water') && layer.type === 'symbol') return { ...paint(layer, { 'text-color': c.waterLabel, 'text-halo-width': 0 }), layout: { ...layer.layout, 'text-size': ['interpolate', ['linear'], ['zoom'], 0, 10, 8, 12] } } as LayerSpecification;
    // Town and neighbourhood names place you when zoomed out; at street level the street names do that job,
    // and a big "Aalborg" in the middle of the streets only gets in the way of the vans.
    if (id === 'label_other') return { ...paint(layer, { 'text-color': c.neighbourhood, 'text-halo-color': c.halo, 'text-halo-width': 1.4, 'text-halo-blur': 0 }), maxzoom: PLACE_MAX_ZOOM } as LayerSpecification;
    if (/^label_(city|town|village)/.test(id)) return { ...paint(layer, { 'text-color': c.place, 'text-halo-color': c.halo, 'text-halo-width': 1.6 }), maxzoom: PLACE_MAX_ZOOM } as LayerSpecification;
    if (id.startsWith('label_') || id === 'airport') return paint(layer, { 'text-color': c.place, 'text-halo-color': c.halo, 'text-halo-width': 1.6 });
    return layer;
}

// Up close, roads are drawn at their real width, as Google and Apple Maps do. Positron stops widening them at street
// level, so a 9 m road ends up a couple of metres wide and a van's track, which follows its lane rather than the
// road's centre line, looks like it ran beside the road. Zoomed out, positron's widths win: wider than real, so
// streets stay visible.
// Typical Danish carriageway widths in metres: the tiles carry each road's class, not its measured width.
const ROAD_METRES: Record<string, number> = { motorway: 11, trunk: 11, primary: 10, secondary: 9, tertiary: 7.5, minor: 6, service: 4, track: 3, path: 2 };
// Screen pixels per metre at zoom 0 in Denmark (latitude 56°), doubling with every zoom level. MapLibre tiles are 512 px.
const PX_PER_METRE_Z0 = 512 / (40_075_017 * Math.cos((56 * Math.PI) / 180));
const MAX_MAP_ZOOM = 22;

interface ZoomCurve { first: number; at: (zoom: number) => number }

/** Reads a width that is an `interpolate` over zoom with plain numbers, the form positron uses for its roads. */
function zoomCurve(width: unknown): ZoomCurve | undefined {
    if (!Array.isArray(width) || width[0] !== 'interpolate' || JSON.stringify(width[2]) !== '["zoom"]') return undefined;
    const [kind, base = 1] = width[1] as [string, number?];
    if (kind !== 'linear' && kind !== 'exponential') return undefined;
    const stops: [number, number][] = [];
    for (let i = 3; i + 1 < width.length; i += 2) {
        const [zoom, value] = [width[i], width[i + 1]];
        if (typeof zoom !== 'number' || typeof value !== 'number') return undefined;
        stops.push([zoom, value]);
    }
    if (stops.length === 0) return undefined;
    return {
        first: stops[0][0],
        at: zoom => {
            const next = stops.findIndex(([stop]) => stop >= zoom);
            if (next <= 0) return stops[next === 0 ? 0 : stops.length - 1][1];
            const [[z0, v0], [z1, v1]] = [stops[next - 1], stops[next]];
            const t = base === 1 ? (zoom - z0) / (z1 - z0) : (base ** (zoom - z0) - 1) / (base ** (z1 - z0) - 1);
            return v0 + (v1 - v0) * t;
        }
    };
}

/**
 * Positron's width until the road's real width is wider. An outline layer stays as much wider than its road as
 * positron draws it (`inner` is the road it outlines), so the edge keeps its look while the road grows.
 */
function realWidth(width: ZoomCurve, inner?: ZoomCurve): ExpressionSpecification {
    const stops: (number | ExpressionSpecification)[] = [];
    // A stop at every zoom level: in between, real widths double per level, and positron's curve barely differs.
    for (let zoom = width.first; zoom <= MAX_MAP_ZOOM; zoom = zoom === Math.ceil(zoom) ? zoom + 1 : Math.ceil(zoom)) {
        const upstream = width.at(zoom);
        const border = inner ? upstream - inner.at(zoom) : 0;
        const wider = Object.entries(ROAD_METRES).flatMap(([roadClass, metres]) => {
            const real = metres * PX_PER_METRE_Z0 * 2 ** zoom + border;
            return real > upstream ? [roadClass, Math.round(real * 10) / 10] : [];
        });
        stops.push(zoom, wider.length === 0 ? upstream : ['match', ['get', 'class'], ...wider, upstream] as unknown as ExpressionSpecification);
    }
    return ['interpolate', ['exponential', 2], ['zoom'], ...stops] as ExpressionSpecification;
}

/** Road layers (not rail, piers or the zoomed-out "subtle" lines) widened to their real width up close. */
function widenRoads(layers: LayerSpecification[]): LayerSpecification[] {
    const curves = new Map(layers.flatMap(layer => {
        const curve = layer.type === 'line' ? zoomCurve(layer.paint?.['line-width']) : undefined;
        return curve ? [[layer.id, curve] as const] : [];
    }));
    return layers.map(layer => {
        const curve = curves.get(layer.id);
        if (!curve || layer.type !== 'line' || layer['source-layer'] !== 'transportation' || !/^(highway|tunnel)_/.test(layer.id) || layer.id.includes('subtle')) return layer;
        const inner = layer.id.endsWith('_casing') ? curves.get(layer.id.replace(/_casing$/, '_inner')) ?? curves.get(layer.id.replace(/_casing$/, '')) : undefined;
        return paint(layer, { 'line-width': realWidth(curve, inner) });
    });
}

// How many zoom levels a layer takes to fade in after its minzoom, or out before its maxzoom.
const EDGE_FADE = 0.5;
const OPACITY: Partial<Record<LayerSpecification['type'], string[]>> = {
    fill: ['fill-opacity'], line: ['line-opacity'], symbol: ['text-opacity', 'icon-opacity'], 'fill-extrusion': ['fill-extrusion-opacity'],
    raster: ['raster-opacity'], circle: ['circle-opacity'], heatmap: ['heatmap-opacity'], hillshade: []
};

/**
 * Fades a layer in over half a zoom level from its minzoom, and out over half a level past its maxzoom (which is moved
 * out by as much). Without this, rail, one-way arrows, street names and the rest pop in and out of existence the moment
 * the zoom crosses their limit. Fading out past the limit, rather than before it, lets a layer that hands over to
 * another at that zoom (zoomed-out "subtle" roads to full roads) cross-fade with it instead of both dipping at once.
 */
function fadeAtZoomEdges(layer: LayerSpecification): LayerSpecification {
    const properties = OPACITY[layer.type];
    const low = layer.minzoom && layer.minzoom > 0 ? layer.minzoom : undefined;
    const high = layer.maxzoom !== undefined && layer.maxzoom <= MAX_MAP_ZOOM ? layer.maxzoom : undefined;
    if (!properties?.length || (low === undefined && high === undefined)) return layer;
    const width = Math.min(EDGE_FADE, ((high ?? Infinity) - (low ?? -Infinity)) / 2);
    const end = high === undefined ? undefined : high + width;
    const fade = (zoom: number) => Math.max(0, Math.min(1, low === undefined ? 1 : (zoom - low) / width, end === undefined ? 1 : (end - zoom) / width));
    const edges = [...(low === undefined ? [] : [low, low + width]), ...(high === undefined || end === undefined ? [] : [high, end])];
    const values: Record<string, unknown> = {};
    for (const property of properties) {
        const current = (layer.paint as Record<string, unknown> | undefined)?.[property] ?? 1;
        const curve = typeof current === 'number' ? { first: 0, at: () => current } : zoomCurve(current);
        let stops: (number | ExpressionSpecification)[];
        if (curve) {
            // The layer's own zoom fade, if any, times the edge fade, sampled at every point where either one bends.
            const own = Array.isArray(current) ? (current as unknown[]).slice(3).filter((_, i) => i % 2 === 0) as number[] : [];
            const zooms = [...new Set([...edges, ...own])].filter(zoom => (low === undefined || zoom >= low) && (end === undefined || zoom <= end)).sort((a, b) => a - b);
            stops = zooms.flatMap(zoom => [zoom, Math.round(curve.at(zoom) * fade(zoom) * 1000) / 1000]);
        } else if (!JSON.stringify(current).includes('"zoom"') && Array.isArray(current)) {
            // A data-driven opacity: shown as is between the fades.
            stops = edges.flatMap(zoom => [zoom, fade(zoom) === 1 ? current as ExpressionSpecification : 0]);
        } else continue; // A zoom expression we can't safely combine with: left as it is.
        values[property] = ['interpolate', ['linear'], ['zoom'], ...stops];
    }
    return { ...paint(layer, values), ...(end === undefined ? {} : { maxzoom: end }) } as LayerSpecification;
}

// Danish streets read better in Danish: the upstream styles prefer English names.
function preferLocalNames(value: unknown): unknown {
    if (!Array.isArray(value)) return value;
    if (value.length === 2 && value[0] === 'get' && value[1] === 'name_en') return ['get', 'name'];
    return value.map(preferLocalNames);
}

const localName: ExpressionSpecification = ['coalesce', ['get', 'name:da'], ['get', 'name']];
const isPoint: ExpressionSpecification = ['match', ['geometry-type'], ['Point', 'MultiPoint'], true, false];
const merchantSubclasses = ['doityourself', 'hardware', 'paint', 'trade', 'wholesale'];
// Street level: below this the icons crowd the map, especially with the camera tilted.
const POI_MIN_ZOOM = 17;
const poiIcon: ExpressionSpecification = ['match', ['get', 'subclass'], 'charging_station', POI_ICON.charging,
    ['match', ['get', 'class'], 'fuel', POI_ICON.fuel, 'parking', POI_ICON.parking, POI_ICON.merchant]];

/** Our extra layers: the land tint, the minor street outline, then the symbols in drawing order. */
function addedLayers(c: Palette): [LayerSpecification, LayerSpecification, ...LayerSpecification[]] {
    return [
        {
            id: 'landuse-industrial', type: 'fill', source: 'openmaptiles', 'source-layer': 'landuse', minzoom: 12,
            filter: ['match', ['get', 'class'], ['industrial', 'commercial', 'railway'], true, false],
            paint: { 'fill-color': c.industrial, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 12, 0, 13, 1] }
        },
        {
            // Positron draws small streets without an outline, so they blur into the land.
            id: 'highway_minor_casing', type: 'line', source: 'openmaptiles', 'source-layer': 'transportation', minzoom: 13,
            filter: ['all', ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false], ['match', ['get', 'class'], ['minor', 'service', 'track'], true, false]],
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: { 'line-color': c.minorCasing, 'line-width': ['interpolate', ['exponential', 1.55], ['zoom'], 13, 2.6, 20, 23], 'line-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0, 14, 1] }
        },
        {
            id: 'road-oneway', type: 'symbol', source: 'openmaptiles', 'source-layer': 'transportation', minzoom: 16,
            filter: ['all', ['in', ['get', 'oneway'], ['literal', [1, -1]]], ['!', ['in', ['get', 'class'], ['literal', ['motorway', 'trunk']]]]],
            layout: { 'icon-image': 'oneway', 'icon-rotate': ['case', ['==', ['get', 'oneway'], -1], 270, 90], 'icon-rotation-alignment': 'map', 'icon-size': ['interpolate', ['linear'], ['zoom'], 16, 0.5, 19, 0.9], 'icon-padding': 2, 'symbol-placement': 'line', 'symbol-spacing': 200 },
            paint: { 'icon-opacity': 0.4 }
        },
        {
            // Lets dispatchers read off where a van stopped.
            id: 'housenumber', type: 'symbol', source: 'openmaptiles', 'source-layer': 'housenumber', minzoom: 17,
            layout: { 'text-field': ['get', 'housenumber'], 'text-font': ['Noto Sans Regular'], 'text-size': 10, 'text-padding': 3 },
            paint: { 'text-color': c.housenumber, 'text-halo-color': c.halo, 'text-halo-width': 1, 'text-opacity': ['interpolate', ['linear'], ['zoom'], 17, 0, 17.5, 1] }
        },
        {
            // Fuel and charging, builder's merchants and named car parks: the stops a trades van makes.
            // Kept calm on purpose: only at street level, faded in, and never hidden by collisions,
            // so icons don't flicker in and out while panning. Names only appear when zoomed right in.
            id: 'poi-work', type: 'symbol', source: 'openmaptiles', 'source-layer': 'poi', minzoom: POI_MIN_ZOOM,
            filter: ['all', isPoint, ['any',
                ['==', ['get', 'class'], 'fuel'],
                ['in', ['get', 'subclass'], ['literal', merchantSubclasses]],
                ['all', ['==', ['get', 'class'], 'parking'], ['has', 'name']]
            ]],
            layout: {
                'icon-image': poiIcon, 'icon-size': 1, 'icon-allow-overlap': true, 'icon-ignore-placement': true,
                'text-field': ['step', ['zoom'], '', POI_MIN_ZOOM + 1, localName], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-max-width': 8,
                'text-anchor': 'top', 'text-offset': [0, 1.1], 'text-optional': true
            },
            paint: {
                'icon-opacity': ['interpolate', ['linear'], ['zoom'], POI_MIN_ZOOM, 0, POI_MIN_ZOOM + 0.5, 1],
                'text-color': c.poiLabel, 'text-halo-color': c.halo, 'text-halo-width': 1.4
            }
        }
    ];
}

/**
 * The aerial photos and 3D buildings. They are part of the style, rather than added by the map component, so that
 * switching theme fades their colours along with the rest of the map instead of removing and re-adding them.
 * The photo already shows roofs, and extruded blocks on top of it look wrong, so only one of the two is shown.
 */
function overlayLayers(c: Palette, aerial: boolean): LayerSpecification[] {
    const photo = aerial ? 'visible' : 'none';
    return [
        { id: 'aerial-world', type: 'raster', source: 'aerial-world', layout: { visibility: photo }, paint: { 'raster-fade-duration': 150 } },
        { id: 'aerial-denmark', type: 'raster', source: 'aerial-denmark', layout: { visibility: photo }, paint: { 'raster-fade-duration': 150 } },
        {
            id: '3d-buildings', type: 'fill-extrusion', source: 'openmaptiles', 'source-layer': 'building', minzoom: 14,
            layout: { visibility: aerial ? 'none' : 'visible' },
            paint: {
                // Taller buildings are a touch lighter, so towers stand out from the low blocks around them.
                'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 8], 8, c.extrusion, 40, c.extrusionTall],
                'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 8],
                'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
                'fill-extrusion-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 15, 0.9],
                // Walls darken towards the ground, which reads as soft shade at street level.
                'fill-extrusion-vertical-gradient': true
            }
        }
    ];
}

/** The vector sources loaded from OpenFreeMap, pointed at our tile scheme instead. */
function throughTileProtocol(sources: StyleSpecification['sources']): StyleSpecification['sources'] {
    return Object.fromEntries(Object.entries(sources).flatMap(([id, source]) =>
        source.type === 'vector' && source.url?.startsWith('https://tiles.openfreemap.org/') ? [[id, { ...source, url: source.url.replace(/^https:\/\//, `${TILE_PROTOCOL}://`) }]] : []));
}

/** Turns OpenFreeMap's positron style into our fleet map style, in light or dark colours, with or without the aerial photo. */
export function enrichStyle(style: StyleSpecification, dark: boolean, aerial = false): StyleSpecification {
    const colors = palettes[dark ? 'dark' : 'light'];
    const base: LayerSpecification[] = [];
    const labels: LayerSpecification[] = [];
    for (const original of style.layers) {
        let layer = recolour(original, colors);
        if (layer.type === 'symbol' && layer.layout?.['text-field']) layer = { ...layer, layout: { ...layer.layout, 'text-field': preferLocalNames(layer.layout['text-field']) as ExpressionSpecification } };
        (layer.type === 'symbol' ? labels : base).push(layer);
    }
    const added = addedLayers(colors);
    const anchor: LayerSpecification = { id: LABELS_ANCHOR, type: 'background', layout: { visibility: 'none' } };
    const at = (id: string) => base.findIndex(layer => layer.id === id);
    // Land tints go under roads, water lines and buildings; the minor street outline goes right under its street.
    const firstAboveLand = base.findIndex(layer => 'source-layer' in layer && ['waterway', 'transportation', 'building', 'aeroway'].includes(layer['source-layer'] ?? ''));
    const landEnd = firstAboveLand === -1 ? base.length : firstAboveLand;
    const minor = at('highway_minor') === -1 ? base.length : at('highway_minor');
    const [tint, casing, ...symbols] = added;
    return {
        ...style,
        sources: {
            ...style.sources,
            ...throughTileProtocol(style.sources),
            'aerial-world': { type: 'raster', tileSize: 256, ...WORLD_AERIAL },
            'aerial-denmark': { type: 'raster', tileSize: 256, ...DANISH_AERIAL }
        },
        // Sun from the south-west, fixed to the map, so a building keeps its lit and shaded sides as the camera turns.
        light: { anchor: 'map', position: [1.5, 210, 40], color: colors.sunlight, intensity: 0.5 },
        // Seen when the map is tilted far enough to reach the horizon, and as a glow around the globe when zoomed out.
        sky: {
            'sky-color': colors.sky, 'horizon-color': colors.horizon, 'fog-color': colors.land,
            'sky-horizon-blend': 0.5, 'horizon-fog-blend': 0.8, 'fog-ground-blend': 0.6,
            'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 4, 1, 6, 0]
        },
        // Colour changes, like switching theme, fade over half a second.
        transition: { duration: 500, delay: 0 },
        layers: widenRoads([
            ...base.slice(0, landEnd),
            tint,
            ...base.slice(landEnd, Math.max(landEnd, minor)),
            casing,
            ...base.slice(Math.max(landEnd, minor)),
            ...overlayLayers(colors, aerial),
            anchor,
            ...symbols,
            ...labels
        ]).map(fadeAtZoomEdges)
    };
}
