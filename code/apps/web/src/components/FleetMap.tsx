import { forwardRef, useState, type CSSProperties, type ReactNode } from 'react';
import Map, { Layer, Marker, Source, type MapRef } from 'react-map-gl/maplibre';
import { lastHeading, type Device } from '../lib/devices';
import { deviceColor } from '../lib/deviceColors';
import { TrackpadControls } from './TrackpadControls';
import { VanMarkers, type Van } from './VanMarkers';
import { routeAtTime } from '../lib/routePlayback';
import { VanInfoCard } from './VanInfoCard';
import type { ToolEvent } from '../lib/tools';
import { Spinner, Transition } from './ui';
import { useReducedMotion } from '../hooks/useMediaQuery';
import { accuracyCircle, type AccuracyFeature } from '../lib/accuracyCircle';
import { AccuracyOverlay } from './AccuracyOverlay';
import { ToolEventMarkers } from './ToolEventMarkers';
import type { Map as MaplibreMap, StyleSpecification } from 'maplibre-gl';
import { useMapStyle } from '../hooks/useMapStyle';
import { APPEAR_MS, usePresence } from '../hooks/usePresence';
import { registerPoiIcons } from '../lib/mapIcons';

// The credits sit behind the map's "i" button. MapLibre opens them at first and only closes them once the map is
// dragged, so close them straight away; clicking the button still shows them.
function collapseAttribution(map: MaplibreMap) {
    map.getContainer().querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
}

// Shown for the moment it takes to fetch the real style, so the map (and its ref) exists straight away.
const EMPTY_STYLE: StyleSpecification = { version: 8, sources: {}, layers: [] };

// Where the map opens: where it was last left, so the first tiles drawn are the ones you will look at, rather than
// a fixed spot the camera then jumps away from. Always flat, though: the map page frames the vans from straight above,
// and only tilts when it flies to a van or tool (a tilted view of a whole region is mostly sky).
const VIEW_KEY = 'map-view';
const DEFAULT_VIEW = { longitude: 9.921, latitude: 57.0486, zoom: 16, pitch: 0, bearing: 0 };
type View = typeof DEFAULT_VIEW;
function readStoredView(): View {
    try {
        const view = JSON.parse(localStorage.getItem(VIEW_KEY) ?? 'null') as Partial<View> | null;
        return view && Object.keys(DEFAULT_VIEW).every(key => Number.isFinite(view[key as keyof View])) ? { ...view as View, pitch: 0 } : DEFAULT_VIEW;
    } catch { return DEFAULT_VIEW; }
}
function storeView(map: MaplibreMap) {
    const { lng, lat } = map.getCenter();
    const view: View = { longitude: lng, latitude: lat, zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() };
    try { localStorage.setItem(VIEW_KEY, JSON.stringify(view)); } catch { /* Private windows can block storage; the map opens at the default spot. */ }
}

/** Whether the real map has drawn: its style is in (not the empty stand-in) and the tiles in view have arrived. */
function mapDrawn(map: MaplibreMap) {
    return map.isStyleLoaded() && map.getLayersOrder().length > 0 && map.areTilesLoaded();
}

// Shown inside the map's info button, next to the data credits.
const FIX_THE_MAP = '<a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">Fix the map</a>';

interface Props {
    devices: Device[]; time: number; dark: boolean; aerial: boolean;
    /** The tool whose readings are drawn as dots. */
    toolId?: string; toolName?: string; toolEvents: ToolEvent[];
    /** The clicked van: its card stays open with buttons. */
    selectedVanId: string | null; onVanClick: (van: Van) => void; onVanDoubleClick: (van: Van) => void; onVanClose: () => void; onOpenVan: (id: string) => void;
    onPitchEnd: (pitch: number) => void;
    /** Called once the map exists and can be moved. */
    onReady?: () => void;
    /** Extra markers drawn on the map. */
    children?: ReactNode;
}

export const FleetMap = forwardRef<MapRef, Props>(function FleetMap({ devices, time, dark, aerial, toolId, toolName, toolEvents, selectedVanId, onVanClick, onVanDoubleClick, onVanClose, onOpenVan, onPitchEnd, onReady, children }, ref) {
    const mapStyle = useMapStyle(dark, aerial);
    const reducedMotion = useReducedMotion();
    const [hoveredVan, setHoveredVan] = useState<string | null>(null);
    // Until the first tiles are in, the map is a blank box, so say it is loading.
    const [drawn, setDrawn] = useState(false);
    const checkDrawn = (map: MaplibreMap) => { if (!drawn && mapDrawn(map)) setDrawn(true); };
    const routes = devices.map(device => {
        const view = routeAtTime(device, time);
        const points = device.points.filter(point => point.timestamp <= time);
        return { device, view, points };
    });
    const appearMs = reducedMotion ? 0 : APPEAR_MS;
    const vans = routes.flatMap(({ device, view, points }) => view.position ? [{ id: device.id, position: view.position, heading: view.heading ?? lastHeading(points) }] : []);
    // Vans that just appeared grow in, and vans that are gone (out of the time window, say) fade out.
    const vanPresence = usePresence(vans, van => van.id, appearMs);
    const accuracyFeatures: AccuracyFeature[] = [];
    for (const { device, points } of routes) {
        const point = points.at(-1);
        if (!point || point.accuracy == null || (hoveredVan !== device.id && selectedVanId !== device.id)) continue;
        const feature = accuracyCircle(point.position, point.accuracy, deviceColor(device.id));
        if (feature) accuracyFeatures.push(feature);
    }
    // Tilting past 60° (the most MapLibre allows by default) brings the horizon and sky into view.
    const [initialView] = useState(readStoredView);
    // `reuseMaps` keeps the map, with its style and tiles, when you leave the page, so coming back shows it at once.
    return <Map ref={ref} reuseMaps projection="globe" renderWorldCopies={false} maxPitch={80} initialViewState={initialView} onMoveEnd={event => storeView(event.target)}
        attributionControl={{ customAttribution: FIX_THE_MAP, compact: true }}
        mapStyle={mapStyle ?? EMPTY_STYLE} style={{ width: '100%', height: '100%' }} onPitchEnd={event => onPitchEnd(event.viewState.pitch)}
        onLoad={event => { registerPoiIcons(event.target); collapseAttribution(event.target); onReady?.(); checkDrawn(event.target); }} onIdle={event => checkDrawn(event.target)}>
        {/* Fades in only if loading takes a moment (global.css), so a map that is already there doesn't flash it. */}
        {!drawn && <div role="status" className="map-loading pointer-events-none absolute left-1/2 top-1/2 z-[5] flex -translate-x-1/2 -translate-y-1/2 items-center gap-2 rounded-full border border-line bg-surface py-1.5 pl-2.5 pr-3.5 text-sm font-medium text-dimmed shadow-md">
            <Spinner size={15} className="text-primary" />Loading map…
        </div>}
        <TrackpadControls />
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
        {/* A soft glow in the van's colour under each van, so vans are easy to find when zoomed out and the model is tiny. */}
        {vanPresence.map(({ id, item: van, leaving }) => <Marker key={`glow-${id}`} longitude={van.position[0]} latitude={van.position[1]} pitchAlignment="map" rotationAlignment="map" style={{ pointerEvents: 'none' }}>
            <div className={`van-glow ${leaving ? 'map-leave' : 'map-appear'}`} style={{ '--van-color': deviceColor(id) } as CSSProperties} />
        </Marker>)}
        <VanMarkers vans={vanPresence} appearMs={appearMs} onHover={setHoveredVan} onSelect={onVanClick} onDoubleClick={onVanDoubleClick} />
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
