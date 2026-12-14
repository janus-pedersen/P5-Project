import { forwardRef, useMemo, useState, type ReactNode } from 'react';
import Map, { Marker, type MapRef } from 'react-map-gl/maplibre';
import { lastHeading, type Device } from '../lib/devices';
import { TrackpadControls } from './TrackpadControls';
import { VanMarkers, type Van } from './VanMarkers';
import { routeAtTime } from '../lib/routePlayback';
import { VanInfoCard } from './VanInfoCard';
import type { ToolEvent } from '../lib/tools';
import { Spinner, Transition } from './ui';
import { accuracyCircle, type AccuracyFeature } from '../lib/accuracyCircle';
import { AccuracyOverlay } from './AccuracyOverlay';
import { ToolEventMarkers } from './ToolEventMarkers';
import type { Map as MaplibreMap, StyleSpecification } from 'maplibre-gl';
import { useMapStyle } from '../hooks/useMapStyle';
import { useAppearMs, usePresence } from '../hooks/usePresence';
import { registerPoiIcons } from '../lib/mapIcons';
import { readStored, store } from '../lib/storage';
import { tapsGpsPoint } from './map/GpsPointCard';
import { RawGpsOverlay } from './map/RawGpsOverlay';
import { RouteLines, TRIP_HIT_LAYERS } from './map/RouteLines';
import { vanGreen, type RouteInput, type TripRef } from '../lib/routeLines';
import { useNow } from '../hooks/useNow';
import { deviceHealth } from '../lib/deviceHealth';
import { vanState } from '../lib/vanState';
import { vanMotion } from './fleet/vanInfo';
import { VanTags } from './map/VanTags';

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
        const view = JSON.parse(readStored(VIEW_KEY) ?? 'null') as Partial<View> | null;
        return view && Object.keys(DEFAULT_VIEW).every(key => Number.isFinite(view[key as keyof View])) ? { ...view as View, pitch: 0 } : DEFAULT_VIEW;
    } catch { return DEFAULT_VIEW; }
}
function storeView(map: MaplibreMap) {
    const { lng, lat } = map.getCenter();
    const view: View = { longitude: lng, latitude: lat, zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() };
    store(VIEW_KEY, JSON.stringify(view));
}

/** Whether the real map has drawn: its style is in (not the empty stand-in) and the tiles in view have arrived. */
function mapDrawn(map: MaplibreMap) {
    return map.isStyleLoaded() && map.getLayersOrder().length > 0 && map.areTilesLoaded();
}

// Shown inside the map's info button, next to the data credits.
const FIX_THE_MAP = '<a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">Fix the map</a>';

interface Props {
    devices: Device[]; dark: boolean; aerial: boolean;
    /** How many tools each van is missing, by its id. */
    missing: Record<string, number>;
    /** Replays the vans' trip: they are drawn where they were at this time. Left out, the map shows each van's latest position. */
    time?: number;
    /** Also draw every GPS fix where the receiver put it. */
    rawGps?: boolean;
    /** With no van picked, draw every van's trips. A picked van always shows its own, alone. */
    allTrips?: boolean;
    /** Called when a route is clicked. Without it, routes can't be clicked. */
    onTripClick?: (trip: TripRef) => void;
    /** The tool whose readings are drawn as dots. */
    toolId?: string; toolName?: string; toolEvents: ToolEvent[];
    /** The clicked van: its card stays open with buttons. */
    selectedVanId: string | null; onVanClick: (van: Van) => void; onVanDoubleClick: (van: Van) => void; onVanClose: () => void;
    onPitchEnd: (pitch: number) => void;
    /** Called once the map exists and can be moved. */
    onReady: () => void;
    /** Extra markers drawn on the map. */
    children?: ReactNode;
}

export const FleetMap = forwardRef<MapRef, Props>(function FleetMap({ devices, missing, time, dark, aerial, rawGps = false, allTrips = false, onTripClick, toolId, toolName, toolEvents, selectedVanId, onVanClick, onVanDoubleClick, onVanClose, onPitchEnd, onReady, children }, ref) {
    const mapStyle = useMapStyle(dark, aerial);
    const [hoveredVan, setHoveredVan] = useState<string | null>(null);
    // Until the first tiles are in, the map is a blank box, so say it is loading.
    const [drawn, setDrawn] = useState(false);
    const checkDrawn = (map: MaplibreMap) => { if (!drawn && mapDrawn(map)) setDrawn(true); };
    // Moved on once a minute, so a van that goes silent turns grey without new data.
    const now = useNow(60_000);
    const tracks = useMemo(() => devices.map(device => ({
        device, view: routeAtTime(device, time),
        point: time === undefined ? device.points.at(-1) : device.points.findLast(point => point.timestamp <= time),
        whole: time === undefined ? undefined : routeAtTime(device).past
    })), [devices, time]);
    const routes = tracks.map(track => ({
        ...track,
        state: vanState({ health: deviceHealth(track.device, now), motion: vanMotion(track.point, time ?? now), missing: missing[track.device.id] ?? 0, live: time === undefined })
    }));
    const appearMs = useAppearMs();
    const vans = routes.flatMap(({ device, view, state }) => view.position ? [{ id: device.id, position: view.position, heading: view.heading ?? lastHeading(device.points), offline: state.offline, state }] : []);
    // Vans that just appeared grow in, and vans that are gone fade out.
    const vanPresence = usePresence(vans, van => van.id, appearMs);
    const accuracyFeatures: AccuracyFeature[] = [];
    for (const { device, point } of routes) {
        if (!point || point.accuracy == null || (hoveredVan !== device.id && selectedVanId !== device.id)) continue;
        const feature = accuracyCircle(point.position, point.accuracy, vanGreen(dark || aerial));
        if (feature) accuracyFeatures.push(feature);
    }
    const routeInputs: RouteInput[] = routes.map(({ device, view, whole, state }) => ({ id: device.id, driving: state.driving, past: view.past, trips: view.trips.map(trip => trip.startTime), whole }));
    const [overTrip, setOverTrip] = useState(false);
    const [initialView] = useState(readStoredView);
    // `reuseMaps` keeps the map, with its style and tiles, when you leave the page, so coming back shows it at once.
    // Tilting past 60° (the most MapLibre allows by default) brings the horizon and sky into view.
    return <Map ref={ref} reuseMaps projection="globe" renderWorldCopies={false} maxPitch={80} initialViewState={initialView} onMoveEnd={event => storeView(event.target)}
        attributionControl={{ customAttribution: FIX_THE_MAP, compact: true }}
        mapStyle={mapStyle ?? EMPTY_STYLE} style={{ width: '100%', height: '100%' }} onPitchEnd={event => onPitchEnd(event.viewState.pitch)}
        interactiveLayerIds={onTripClick ? TRIP_HIT_LAYERS : undefined} cursor={overTrip ? 'pointer' : undefined}
        onMouseEnter={() => setOverTrip(true)} onMouseLeave={() => setOverTrip(false)}
        onClick={event => {
            // Clicks on a van or other marker are theirs, not the map's.
            if (event.originalEvent.target !== event.target.getCanvas()) return;
            if (rawGps && tapsGpsPoint(event.target as unknown as MapRef, event.point)) return;
            const properties = event.features?.[0]?.properties;
            if (typeof properties?.trip === 'number') onTripClick?.({ id: String(properties.id), trip: properties.trip });
        }}
        onLoad={event => { registerPoiIcons(event.target); collapseAttribution(event.target); onReady(); checkDrawn(event.target); }} onIdle={event => checkDrawn(event.target)}>
        {/* Fades in only if loading takes a moment (global.css), so a map that is already there doesn't flash it. */}
        {!drawn && <div role="status" className="map-loading pointer-events-none absolute left-1/2 top-1/2 z-[5] flex -translate-x-1/2 -translate-y-1/2 items-center gap-2 rounded-full border border-line bg-surface py-1.5 pl-2.5 pr-3.5 text-sm font-medium text-dimmed shadow-md">
            <Spinner size={15} className="text-primary" />Loading map…
        </div>}
        <TrackpadControls />
        <AccuracyOverlay id="vehicle-gps-accuracy" features={accuracyFeatures} />
        <ToolEventMarkers key={toolId ?? 'no-tool'} events={toolEvents} toolName={toolName} />
        <RouteLines routes={routeInputs} selectedId={selectedVanId} showAll={allTrips} dark={dark} aerial={aerial} />
        {rawGps && <RawGpsOverlay devices={devices} dark={dark} showEarlier={allTrips} selectedId={selectedVanId} vans={vans.map(van => van.position)} overVan={hoveredVan !== null} />}
        {/* A soft pulsing glow under each van that is driving, so the eye goes to what moves; parked and offline vans lie still. */}
        {vanPresence.filter(({ item: van }) => van.state.driving).map(({ id, item: van, leaving }) => <Marker key={`glow-${id}`} longitude={van.position[0]} latitude={van.position[1]} pitchAlignment="map" rotationAlignment="map" style={{ pointerEvents: 'none' }}>
            <div className={`van-glow ${leaving ? 'map-leave' : 'map-appear'}`} />
        </Marker>)}
        <VanTags vans={vans} />
        <VanMarkers vans={vanPresence} appearMs={appearMs} onHover={setHoveredVan} onSelect={onVanClick} onDoubleClick={onVanDoubleClick} />
        {routes.map(({ device, view, point }) => {
            const { position } = view;
            if (!position || !point) return null;
            const selected = selectedVanId === device.id;
            return <Marker key={`info-${device.id}`} longitude={position[0]} latitude={position[1]} anchor="bottom" offset={[0, -42]} style={{ zIndex: selected ? 7 : 3 }}>
                <Transition mounted={selected || hoveredVan === device.id} transition="fade-up" duration={160}>{style => <div style={style}>
                    <VanInfoCard id={device.id} point={point} matched={view.snapped} onClose={selected ? onVanClose : undefined} />
                </div>}</Transition>
            </Marker>;
        })}
        {children}
    </Map>;
});
