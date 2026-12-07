import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl';

// Our own layers (aerial photo, 3D buildings) are inserted just before this hidden layer,
// so they sit above roads and land but below every label.
export const LABELS_ANCHOR = 'labels-anchor';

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

interface Palette { water: string; park: string; wood: string; industrial: string; label: string; halo: string; poi: string }

const palettes: Record<'light' | 'dark', Palette> = {
    light: { water: '#c3d6e2', park: '#dde8d6', wood: '#d6e3cf', industrial: '#ebe7ee', label: '#7b7b7b', halo: '#ffffff', poi: '#6f6f6f' },
    dark: { water: '#16202a', park: '#18231a', wood: '#1a261c', industrial: '#1c1a20', label: '#8a8f94', halo: '#0c0c0c', poi: '#8a8f94' }
};

function fill(layer: LayerSpecification, color: string): LayerSpecification {
    if (layer.type !== 'fill') return layer;
    // Patterns (like the dark style's wood texture) would hide the colour.
    const paint = { ...layer.paint, 'fill-color': color };
    delete paint['fill-pattern'];
    return { ...layer, paint };
}

// Danish streets read better in Danish: the upstream styles prefer English names.
function preferLocalNames(value: unknown): unknown {
    if (!Array.isArray(value)) return value;
    if (value.length === 2 && value[0] === 'get' && value[1] === 'name_en') return ['get', 'name'];
    return value.map(preferLocalNames);
}

const localName: ExpressionSpecification = ['coalesce', ['get', 'name:da'], ['get', 'name']];
const isPoint: ExpressionSpecification = ['match', ['geometry-type'], ['Point', 'MultiPoint'], true, false];
// Icons come from OpenFreeMap's own sprite. It has no hardware or EV charger symbols, so those reuse the nearest one.
const workIcon: ExpressionSpecification = ['match', ['get', 'class'], 'fuel', 'fuel', 'parking', 'parking', 'shop'];
// Street level: below this the icons crowd the map, especially with the camera tilted.
const POI_MIN_ZOOM = 17;
const merchantSubclasses = ['doityourself', 'hardware', 'paint', 'trade', 'wholesale'];

function addedLayers(colors: Palette, dark: boolean): LayerSpecification[] {
    const layers: LayerSpecification[] = [
        {
            id: 'landuse-industrial', type: 'fill', source: 'openmaptiles', 'source-layer': 'landuse', minzoom: 12,
            filter: ['match', ['get', 'class'], ['industrial', 'commercial', 'railway'], true, false],
            paint: { 'fill-color': colors.industrial, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 12, 0, 13, 0.8] }
        }
    ];
    if (!dark) layers.push({
        // The dark style already has its own one-way arrows.
        id: 'road-oneway', type: 'symbol', source: 'openmaptiles', 'source-layer': 'transportation', minzoom: 16,
        filter: ['all', ['in', ['get', 'oneway'], ['literal', [1, -1]]], ['!', ['in', ['get', 'class'], ['literal', ['motorway', 'trunk']]]]],
        layout: { 'icon-image': 'oneway', 'icon-rotate': ['case', ['==', ['get', 'oneway'], -1], 270, 90], 'icon-rotation-alignment': 'map', 'icon-size': ['interpolate', ['linear'], ['zoom'], 16, 0.5, 19, 0.9], 'icon-padding': 2, 'symbol-placement': 'line', 'symbol-spacing': 200 },
        paint: { 'icon-opacity': 0.45 }
    });
    layers.push(
        {
            // Lets dispatchers read off where a van stopped.
            id: 'housenumber', type: 'symbol', source: 'openmaptiles', 'source-layer': 'housenumber', minzoom: 17,
            layout: { 'text-field': ['get', 'housenumber'], 'text-font': ['Noto Sans Regular'], 'text-size': 10, 'text-padding': 3 },
            paint: { 'text-color': colors.label, 'text-halo-color': colors.halo, 'text-halo-width': 1, 'text-opacity': ['interpolate', ['linear'], ['zoom'], 17, 0, 17.5, 0.8] }
        },
        {
            // Fuel and charging, builder's merchants and named car parks: the stops a trades van makes.
            // Kept calm on purpose: only at street level, faded in, muted, and never hidden by collisions,
            // so icons don't flicker in and out while panning. Names only appear when zoomed right in.
            id: 'poi-work', type: 'symbol', source: 'openmaptiles', 'source-layer': 'poi', minzoom: POI_MIN_ZOOM,
            filter: ['all', isPoint, ['any',
                ['==', ['get', 'class'], 'fuel'],
                ['in', ['get', 'subclass'], ['literal', merchantSubclasses]],
                ['all', ['==', ['get', 'class'], 'parking'], ['has', 'name']]
            ]],
            layout: {
                'icon-image': workIcon, 'icon-size': 0.7, 'icon-allow-overlap': true, 'icon-ignore-placement': true,
                'text-field': ['step', ['zoom'], '', POI_MIN_ZOOM + 1, localName], 'text-font': ['Noto Sans Regular'], 'text-size': 10, 'text-max-width': 8,
                'text-anchor': 'top', 'text-offset': [0, 0.8], 'text-optional': true
            },
            paint: {
                'icon-opacity': ['interpolate', ['linear'], ['zoom'], POI_MIN_ZOOM, 0, POI_MIN_ZOOM + 0.5, 0.55],
                'text-color': colors.poi, 'text-halo-color': colors.halo, 'text-halo-width': 1.2
            }
        }
    );
    return layers;
}

/** Turns OpenFreeMap's minimal positron/dark style into our fleet map style. */
export function enrichStyle(style: StyleSpecification, dark: boolean): StyleSpecification {
    const colors = palettes[dark ? 'dark' : 'light'];
    const base: LayerSpecification[] = [];
    const labels: LayerSpecification[] = [];
    for (const original of style.layers) {
        let layer = original;
        if (layer.type === 'symbol' && layer.layout?.['text-field']) layer = { ...layer, layout: { ...layer.layout, 'text-field': preferLocalNames(layer.layout['text-field']) as ExpressionSpecification } };
        const sourceLayer = 'source-layer' in layer ? layer['source-layer'] : undefined;
        if (layer.type === 'fill' && sourceLayer === 'water') layer = fill(layer, colors.water);
        else if (layer.type === 'line' && sourceLayer === 'waterway') layer = { ...layer, paint: { ...layer.paint, 'line-color': colors.water } };
        else if (layer.type === 'fill' && (sourceLayer === 'park' || layer.id === 'landuse_park')) layer = fill(layer, colors.park);
        else if (layer.id === 'landcover_wood') layer = fill(layer, colors.wood);
        // Our 3D layer replaces the flat footprints once zoomed in.
        else if (layer.id === 'building' && layer.type === 'fill') layer = { ...layer, minzoom: 14, paint: { ...layer.paint, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 15, 1] } };
        (layer.type === 'symbol' ? labels : base).push(layer);
    }
    const added = addedLayers(colors, dark);
    const anchor: LayerSpecification = { id: LABELS_ANCHOR, type: 'background', layout: { visibility: 'none' } };
    // Land tints go under roads, water lines and buildings, so they never wash them out.
    const firstAboveLand = base.findIndex(layer => 'source-layer' in layer && ['waterway', 'transportation', 'building', 'aeroway'].includes(layer['source-layer'] ?? ''));
    const landEnd = firstAboveLand === -1 ? base.length : firstAboveLand;
    return {
        ...style,
        layers: [
            ...base.slice(0, landEnd),
            ...added.filter(layer => layer.type !== 'symbol'),
            ...base.slice(landEnd),
            anchor,
            ...added.filter(layer => layer.type === 'symbol'),
            ...labels
        ]
    };
}
