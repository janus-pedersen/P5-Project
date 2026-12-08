import { forwardRef, useState, type ReactNode } from 'react';
import Map, { Layer, Marker, Source, type MapRef } from 'react-map-gl/maplibre';
import { lastHeading, type Device } from '../lib/devices';
import { deviceColor } from '../lib/deviceColors';
import { TrackpadControls } from './TrackpadControls';
import { VanMarkers } from './VanMarkers';
import { routeAtTime } from '../lib/routePlayback';
import { VanInfoCard } from './VanInfoCard';
import type { ToolEvent } from '../lib/tools';
import { Transition } from '@mantine/core';
import { useReducedMotion } from '@mantine/hooks';
import { accuracyCircle, type AccuracyFeature } from '../lib/accuracyCircle';
import { AccuracyOverlay } from './AccuracyOverlay';
import { ToolEventMarkers } from './ToolEventMarkers';
import type { Map as MaplibreMap, StyleSpecification } from 'maplibre-gl';
import { useMapStyle } from '../hooks/useMapStyle';
import { DANISH_AERIAL, LABELS_ANCHOR, WORLD_AERIAL, palettes } from '../lib/mapStyle';
import { registerPoiIcons } from '../lib/mapIcons';

function labelsBelow(map: MaplibreMap): string | undefined {
    if (map.getLayer(LABELS_ANCHOR)) return LABELS_ANCHOR;
    return map.getLayersOrder().find(id => map.getLayer(id)?.type === 'symbol');
}

// The credits sit behind the map's "i" button. MapLibre opens them at first and only closes them once the map is
// dragged, so close them straight away; clicking the button still shows them.
function collapseAttribution(map: MaplibreMap) {
    map.getContainer().querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
}

// Shown for the moment it takes to fetch the real style, so the map (and its ref) exists straight away.
const EMPTY_STYLE: StyleSpecification = { version: 8, sources: {}, layers: [] };

// Shown inside the map's info button, next to the data credits.
const FIX_THE_MAP = '<a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">Fix the map</a>';

interface Props {
    devices: Device[]; time: number; dark: boolean; aerial: boolean;
    /** The tool whose readings are drawn as dots. */
    toolId?: string; toolName?: string; toolEvents: ToolEvent[];
    /** The clicked van: its card stays open with buttons. */
    selectedVanId: string | null; onVanClick: (id: string) => void; onVanClose: () => void; onOpenVan: (id: string) => void;
    onPitchEnd: (pitch: number) => void;
    /** Called once the map exists and can be moved. */
    onReady?: () => void;
    /** Extra markers drawn on the map. */
    children?: ReactNode;
}

export const FleetMap = forwardRef<MapRef, Props>(function FleetMap({ devices, time, dark, aerial, toolId, toolName, toolEvents, selectedVanId, onVanClick, onVanClose, onOpenVan, onPitchEnd, onReady, children }, ref) {
    const mapStyle = useMapStyle(dark);
    // The layer our own layers go under, known once the map has actually applied the style. Normally our anchor;
    // if our additions failed to load, the first label of the plain style, so photos never cover routes or labels.
    const [beforeId, setBeforeId] = useState<string | undefined>(undefined);
    const hasTiles = beforeId !== undefined;
    const reducedMotion = useReducedMotion();
    const [hoveredVan, setHoveredVan] = useState<string | null>(null);
    const routes = devices.map(device => {
        const view = routeAtTime(device, time);
        const points = device.points.filter(point => point.timestamp <= time);
        return { device, view, points };
    });
    const vans = routes.flatMap(({ device, view, points }) => view.position ? [{ id: device.id, position: view.position, heading: view.heading ?? lastHeading(points) }] : []);
    const accuracyFeatures: AccuracyFeature[] = [];
    for (const { device, points } of routes) {
        const point = points.at(-1);
        if (!point || point.accuracy == null || (hoveredVan !== device.id && selectedVanId !== device.id)) continue;
        const feature = accuracyCircle(point.position, point.accuracy, deviceColor(device.id));
        if (feature) accuracyFeatures.push(feature);
    }
    return <Map ref={ref} projection="globe" renderWorldCopies={false} initialViewState={{ longitude: 9.921, latitude: 57.0486, zoom: 16, pitch: 60, bearing: -20 }}
        attributionControl={{ customAttribution: FIX_THE_MAP, compact: true }}
        mapStyle={mapStyle ?? EMPTY_STYLE} style={{ width: '100%', height: '100%' }} onPitchEnd={event => onPitchEnd(event.viewState.pitch)}
        onLoad={event => { registerPoiIcons(event.target); collapseAttribution(event.target); onReady?.(); }}
        onStyleData={event => setBeforeId(labelsBelow(event.target))}>
        <TrackpadControls />
        {hasTiles && aerial && <Source id="aerial-world" type="raster" tileSize={256} {...WORLD_AERIAL}>
            <Layer id="aerial-world" type="raster" beforeId={beforeId} paint={{ 'raster-fade-duration': 150 }} />
        </Source>}
        {hasTiles && aerial && <Source id="aerial-denmark" type="raster" tileSize={256} {...DANISH_AERIAL}>
            <Layer id="aerial-denmark" type="raster" beforeId={beforeId} paint={{ 'raster-fade-duration': 150 }} />
        </Source>}
        {/* The photo already shows roofs, and extruded blocks on top of it look wrong. */}
        {hasTiles && !aerial && <Layer id="3d-buildings" source="openmaptiles" source-layer="building" type="fill-extrusion" minzoom={14} beforeId={beforeId}
            paint={{ 'fill-extrusion-color': palettes[dark ? 'dark' : 'light'].extrusion, 'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 8], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 15, 0.8] }} />}
        <AccuracyOverlay id="vehicle-gps-accuracy" features={accuracyFeatures} />
        <ToolEventMarkers key={toolId ?? 'no-tool'} events={toolEvents} time={time} toolName={toolName} />
        {routes.map(({ device, view }) => view.past.length > 0 && <Source key={device.id} id={`route-${device.id}`} type="geojson" data={{ type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: view.past } }}>
            <Layer id={`route-casing-${device.id}`} type="line" paint={{ 'line-color': dark ? '#17212b' : '#ffffff', 'line-width': 8, 'line-opacity': 0.9 }} layout={{ 'line-cap': 'round', 'line-join': 'round' }} />
            <Layer id={`route-line-${device.id}`} type="line" paint={{ 'line-color': deviceColor(device.id), 'line-width': 5 }} layout={{ 'line-cap': 'round', 'line-join': 'round' }} />
        </Source>)}
        {routes.map(({ device, view }) => {
            return view.future.length > 0 && <Source key={`future-${device.id}`} id={`future-${device.id}`} type="geojson" data={{ type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: view.future } }}>
                <Layer id={`future-line-${device.id}`} type="line" paint={{ 'line-color': deviceColor(device.id), 'line-width': 4, 'line-opacity': 0.7, 'line-dasharray': [2, 2] }} layout={{ 'line-cap': 'round', 'line-join': 'round' }} />
            </Source>;
        })}
        <VanMarkers vans={vans} onHover={setHoveredVan} onSelect={onVanClick} />
        {routes.map(({ device, view, points }) => {
            const { position } = view;
            const point = points.at(-1);
            if (!position || !point) return null;
            const selected = selectedVanId === device.id;
            return <Marker key={`info-${device.id}`} longitude={position[0]} latitude={position[1]} anchor="bottom" offset={[0, -42]} style={{ zIndex: selected ? 7 : 3 }}>
                <Transition mounted={selected || hoveredVan === device.id} transition="fade-up" duration={reducedMotion ? 0 : 160}>{style => <div style={style}>
                    <VanInfoCard id={device.id} point={point} interpolated={view.interpolated} matched={view.snapped}
                        onOpen={selected ? () => onOpenVan(device.id) : undefined} onClose={selected ? onVanClose : undefined} />
                </div>}</Transition>
            </Marker>;
        })}
        {children}
    </Map>;
});
