import { forwardRef, useCallback, useState } from 'react';
import Map, { Layer, Marker, Source, type MapRef } from 'react-map-gl/maplibre';
import { lastHeading, type Device } from '../lib/devices';
import { deviceColor } from '../lib/deviceColors';
import { TrackpadControls } from './TrackpadControls';
import { VanMarkers } from './VanMarkers';
import { routeAtTime } from '../lib/routePlayback';
import { VanInfoCard } from './VanInfoCard';
import type { ToolEvent } from '../lib/tools';
import { useSelection } from '../selection/SelectionContext';
import { Transition } from '@mantine/core';
import { useReducedMotion } from '@mantine/hooks';
import { accuracyCircle, type AccuracyFeature } from '../lib/accuracyCircle';
import { AccuracyOverlay } from './AccuracyOverlay';
import { ToolEventMarkers } from './ToolEventMarkers';
import type { TransformStyleFunction } from 'maplibre-gl';

// OpenFreeMap also draws flat building footprints separately from our 3D layer.
const fadeBuildingFootprints: TransformStyleFunction = (_previous, next) => ({
    ...next,
    layers: next.layers.map(layer => layer.id === 'building' && layer.type === 'fill'
        ? { ...layer, minzoom: 14, paint: { ...layer.paint, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 15, 1] } }
        : layer)
});

export const FleetMap = forwardRef<MapRef, { devices: Device[]; time: number; dark: boolean; toolId?: string; toolName?: string; toolEvents: ToolEvent[]; onPitchEnd: (pitch: number) => void }>(function FleetMap({ devices, time, dark, toolId, toolName, toolEvents, onPitchEnd }, ref) {
    const { selection, setSelection } = useSelection();
    const reducedMotion = useReducedMotion();
    const [hoveredVan, setHoveredVan] = useState<string | null>(null);
    const selectVan = useCallback((id: string) => setSelection(selection?.kind === 'vehicle' && selection.id === id ? null : { kind: 'vehicle', id }), [selection, setSelection]);
    const routes = devices.map(device => {
        const view = routeAtTime(device.points, time);
        const points = device.points.filter(point => point.timestamp <= time);
        const matched = points.length === device.points.length ? device.matched : undefined;
        return { device, view, points, matched };
    });
    const vans = routes.flatMap(({ device, view, points, matched }) => {
        const position = matched?.position ?? view.position;
        return position ? [{ id: device.id, position, heading: matched?.heading ?? view.heading ?? lastHeading(points) }] : [];
    });
    const accuracyFeatures: AccuracyFeature[] = [];
    for (const { device, points } of routes) {
        const point = points.at(-1);
        if (!point || point.accuracy == null || (hoveredVan !== device.id && !(selection?.kind === 'vehicle' && selection.id === device.id))) continue;
        const feature = accuracyCircle(point.position, point.accuracy, deviceColor(device.id));
        if (feature) accuracyFeatures.push(feature);
    }
    return <Map ref={ref} projection="globe" renderWorldCopies={false} initialViewState={{ longitude: 9.921, latitude: 57.0486, zoom: 16, pitch: 60, bearing: -20 }}
        mapStyle={`https://tiles.openfreemap.org/styles/${dark ? 'dark' : 'positron'}`} transformStyle={fadeBuildingFootprints} style={{ width: '100%', height: '100%' }} onPitchEnd={event => onPitchEnd(event.viewState.pitch)}>
        <TrackpadControls />
        <Layer id="3d-buildings" source="openmaptiles" source-layer="building" type="fill-extrusion" minzoom={14}
            paint={{ 'fill-extrusion-color': dark ? '#343e48' : '#d6dce0', 'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 8], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 15, 0.8] }} />
        <AccuracyOverlay id="vehicle-gps-accuracy" features={accuracyFeatures} />
        <ToolEventMarkers key={toolId ?? 'no-tool'} events={toolEvents} time={time} toolName={toolName} />
        {routes.map(({ device, view, matched }) => view.past.length > 1 && <Source key={device.id} id={`route-${device.id}`} type="geojson" data={{ type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: matched?.segments ?? [view.past] } }}>
            <Layer id={`route-casing-${device.id}`} type="line" paint={{ 'line-color': dark ? '#17212b' : '#ffffff', 'line-width': 8, 'line-opacity': 0.9 }} layout={{ 'line-cap': 'round', 'line-join': 'round' }} />
            <Layer id={`route-line-${device.id}`} type="line" paint={{ 'line-color': deviceColor(device.id), 'line-width': 5 }} layout={{ 'line-cap': 'round', 'line-join': 'round' }} />
        </Source>)}
        {routes.map(({ device, view }) => {
            return view.future.length > 1 && <Source key={`future-${device.id}`} id={`future-${device.id}`} type="geojson" data={{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: view.future } }}>
                <Layer id={`future-line-${device.id}`} type="line" paint={{ 'line-color': deviceColor(device.id), 'line-width': 4, 'line-opacity': 0.7, 'line-dasharray': [2, 2] }} layout={{ 'line-cap': 'round', 'line-join': 'round' }} />
            </Source>;
        })}
        <VanMarkers vans={vans} onHover={setHoveredVan} onSelect={selectVan} />
        {routes.map(({ device, view, points, matched }) => {
            const position = matched?.position ?? view.position;
            const point = points.at(-1);
            if (!position || !point) return null;
            const showCard = hoveredVan === device.id || (selection?.kind === 'vehicle' && selection.id === device.id);
            return <Marker key={`info-${device.id}`} longitude={position[0]} latitude={position[1]} anchor="bottom" offset={[0, -42]} style={{ zIndex: 3 }}>
                <Transition mounted={showCard} transition="fade-up" duration={reducedMotion ? 0 : 160}>{style => <div style={style}><VanInfoCard id={device.id} point={point} interpolated={view.interpolated} matched={Boolean(matched?.position)} /></div>}</Transition>
            </Marker>;
        })}
    </Map>;
});
