import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Wrench } from 'lucide-react';
import type { MapRef } from 'react-map-gl/maplibre';
import { FleetMap } from '../components/FleetMap';
import type { Van } from '../components/VanMarkers';
import { MapToolbar, MapViewSettings, MapZoomControls } from '../components/MapToolbar';
import { NavSlot, NavSlotContext } from '../components/NavSlot';
import { cn } from '../components/ui';
import { SelectionCard } from '../components/SelectionCard';
import { TimelineControl } from '../components/TimelineControl';
import { statusLabel } from '../components/ToolStatusBadge';
import { RawGpsKey } from '../components/map/RawGpsOverlay';
import { LostToolMarkers } from '../components/map/LostToolMarkers';
import { MissingToolsCard, MissingToolsPanel } from '../components/map/MissingToolsCard';
import { lostTools, type LostTool } from '../components/map/lostTools';
import { useFleetData } from '../data/FleetData';
import { useColorScheme } from '../hooks/useMediaQuery';
import { useNow } from '../hooks/useNow';
import { useTimelinePlayback } from '../hooks/useTimelinePlayback';
import type { Device } from '../lib/devices';
import { shortWhen } from '../lib/format';
import { boundsForPositions } from '../lib/mapBounds';
import { devicePositionAtTime } from '../lib/routePlayback';
import type { TripRef } from '../lib/routeLines';
import { readStored, store } from '../lib/storage';
import { DAY_MS, deviceSince, eventsSince, type TimeRange } from '../lib/timeRange';
import { toolMapPosition, type Tool, type ToolEvent } from '../lib/tools';
import { toolStatus } from '../lib/toolStatus';
import { missingByVan } from '../lib/vanState';
import { navigate, type MapFocus } from '../router';

const AERIAL_KEY = 'map-aerial';
const RANGE_KEY = 'timeline-range';
const RAW_GPS_KEY = 'map-raw-gps';
const ALL_TRIPS_KEY = 'map-all-trips';

/** How far the map tilts in 3D. */
const TILT = 60;

/** Room around framed vans, so the timeline, toolbar and missing-tools card don't cover them or the name tags hanging under them. With the list in the menu, only the timeline and zoom stack sit on the map. */
function fitPadding(container: HTMLElement, docked: boolean) {
    const { clientWidth: width, clientHeight: height } = container;
    const padding = docked ? { top: 100, bottom: 70, left: 60, right: 90 } : { top: 110, bottom: 125, left: width >= 700 ? 340 : 60 /* the open missing-tools card is about 300px wide */, right: 60 };
    // MapLibre refuses to fit when the padding leaves no room, which happens on small phones.
    if (padding.top + padding.bottom > height - 80) padding.top = padding.bottom = 30;
    if (padding.left + padding.right > width - 80) padding.left = padding.right = 30;
    return padding;
}

/** Where to go for a focus: a van where it is; a tool in the van that has it, where it was taken out, or where it was last read. */
function focusPosition(focus: MapFocus, devices: Device[], tools: Tool[], events: Record<string, ToolEvent[]>, failedIds: string[], time: number): [number, number] | undefined {
    if (focus.kind === 'vehicle') {
        const van = devices.find(device => device.id === focus.id);
        return van && (devicePositionAtTime(van, time) ?? van.points.at(-1)?.position);
    }
    const tool = tools.find(item => item.id === focus.id);
    if (!tool) return undefined;
    const list = events[tool.id] ?? [];
    const status = toolStatus(tool, list, failedIds.includes(tool.id), devices, time);
    if (status.kind === 'lost') return status.lostAt;
    const van = status.vanId ? devices.find(device => device.id === status.vanId) : undefined;
    return (van && devicePositionAtTime(van, time)) ?? status.last?.position ?? toolMapPosition(list, devices, time);
}

/** Map: where the vans are and where tools were lost. */
export function MapPage({ focus }: { focus?: MapFocus }) {
    const map = useRef<MapRef>(null);
    const dark = useColorScheme() === 'dark';
    const { fleet, catalog } = useFleetData();
    const { devices } = fleet;
    // On wide screens the missing tools and view settings sit in the left menu, leaving the map clear.
    const docked = useContext(NavSlotContext) !== null;
    const [mapReady, setMapReady] = useState(false);
    // The map opens flat, framing the vans from straight above; it tilts when it flies to a van or tool, or when you pick 3D.
    const [is3D, setIs3D] = useState(false);
    // What you last picked with the 2D/3D switch, if anything. Picking 2D keeps the map flat when it flies somewhere too.
    const pickedView = useRef<'2d' | '3d' | null>(null);
    const [aerial, setAerial] = useState(() => readStored(AERIAL_KEY) === '1');
    const [rawGps, setRawGps] = useState(() => readStored(RAW_GPS_KEY) === '1');
    // Off unless asked for: at rest the map shows no routes, only a short tail behind each driving van.
    const [allTrips, setAllTrips] = useState(() => readStored(ALL_TRIPS_KEY) === '1');
    // A trip clicked on the map stands out; clicking it again, or the empty map, lets it go.
    const [highlightedTrip, setHighlightedTrip] = useState<TripRef | null>(null);
    const clickTrip = useCallback((trip: TripRef | null) => setHighlightedTrip(current => trip && (current?.id !== trip.id || current.trip !== trip.trip) ? trip : null), []);
    const [range, setRange] = useState<TimeRange>(() => readStored(RANGE_KEY) === 'all' ? 'all' : 'day');
    // Moved on once a minute, so the last-24-hours window slides without re-rendering every second.
    const now = useNow(60_000);
    const rangeStart = range === 'day' ? now - DAY_MS : -Infinity;
    // What the routes and timeline show: everything, or only the last 24 hours. Missing tools stay missing either way.
    const mapDevices = useMemo(() => range === 'all' ? devices : devices.map(device => deviceSince(device, rangeStart)), [devices, range, rangeStart]);
    const mapEvents = useMemo(() => range === 'all' ? catalog.events : eventsSince(catalog.events, rangeStart), [catalog.events, range, rangeStart]);
    const timestamps = useMemo(() => [...new Set([...mapDevices.flatMap(device => device.points.map(point => point.timestamp)), ...Object.values(mapEvents).flatMap(events => events.map(event => event.timestamp))])].sort((a, b) => a - b), [mapDevices, mapEvents]);
    const playback = useTimelinePlayback(timestamps);
    const { time } = playback;
    // Replaying a moment that has just left the window: return to live rather than show an empty map.
    useEffect(() => {
        if (!playback.live && time < rangeStart) playback.goLive();
    }, [playback, time, rangeStart]);
    function changeRange(next: TimeRange) {
        setRange(next);
        store(RANGE_KEY, next);
    }

    // A new focus in the address opens that van's card or that tool's callout.
    const focusKey = focus ? `${focus.kind}:${focus.id}` : '';
    const [selectedVan, setSelectedVan] = useState<string | null>(focus?.kind === 'vehicle' ? focus.id : null);
    const [openLost, setOpenLost] = useState<string | null>(focus?.kind === 'tool' ? focus.id : null);
    const [shownFocus, setShownFocus] = useState(focusKey);
    if (shownFocus !== focusKey) {
        setShownFocus(focusKey);
        if (focus) {
            setSelectedVan(focus.kind === 'vehicle' ? focus.id : null);
            setOpenLost(focus.kind === 'tool' ? focus.id : null);
        }
    }

    const lost = useMemo(() => lostTools(catalog.tools, catalog.events, catalog.failedIds, devices, time), [catalog.tools, catalog.events, catalog.failedIds, devices, time]);
    // Counted from the same list as the missing tools panel, so a van's tag always agrees with it.
    const missing = useMemo(() => missingByVan(lost), [lost]);
    const focusedTool = focus?.kind === 'tool' ? catalog.tools.find(tool => tool.id === focus.id) : undefined;
    const focusedStatus = focusedTool && toolStatus(focusedTool, catalog.events[focusedTool.id], catalog.failedIds.includes(focusedTool.id), devices, time);
    const focusedLost = focusedTool && lost.find(tool => tool.id === focusedTool.id);
    // The red pin already marks where it was taken out, so leave out the reading's dot underneath it.
    const focusedEvents = useMemo(() => {
        const events = focusedTool ? mapEvents[focusedTool.id] ?? [] : [];
        return focusedLost ? events.filter(event => event.id !== focusedLost.eventId) : events;
    }, [focusedTool, focusedLost, mapEvents]);

    // The first camera move puts the map in place; later ones fly so you can follow where it went.
    const firstMove = useRef(true);
    const moveDuration = () => {
        const duration = firstMove.current ? 0 : 800;
        firstMove.current = false;
        return duration;
    };
    /** The camera move of "Show on map": fly over to the spot, zooming in to street level if further out, and tilt to 3D unless you picked 2D. */
    const flyToSpot = (position: [number, number], zoom = 15) => {
        const current = map.current;
        if (!current) return;
        const tilt = pickedView.current !== '2d';
        if (tilt) setIs3D(true);
        current.flyTo({ center: position, zoom: Math.max(zoom, current.getZoom()), pitch: tilt ? TILT : current.getPitch(), duration: moveDuration() });
    };
    /** Frame these spots. `flat` looks straight down with north up, as the map opens; otherwise the current tilt and turn are kept. */
    const fitPositions = (positions: [number, number][], { flat = false, maxZoom = 16 } = {}) => {
        const bounds = boundsForPositions(positions);
        const current = map.current;
        if (!bounds || !current) return;
        const bearing = flat ? 0 : current.getBearing();
        const camera = current.cameraForBounds(bounds, { padding: fitPadding(current.getContainer(), docked), maxZoom, bearing });
        if (!camera?.center || camera.zoom == null) return;
        if (flat) {
            setIs3D(false);
            current.easeTo({ center: camera.center, zoom: camera.zoom, pitch: 0, bearing, duration: moveDuration() });
            return;
        }
        // The framing assumes a flat view; tilted, the near (bottom) part of the map spreads wider, so step back to keep it all in view.
        const tilt = Math.min(current.getPitch(), 70) / 60;
        current.easeTo({ center: camera.center, zoom: camera.zoom - tilt * 0.55, duration: moveDuration() });
    };
    const vehiclePositions = mapDevices.flatMap(device => {
        const position = devicePositionAtTime(device, time);
        return position ? [position] : [];
    });
    const focusVehicles = () => fitPositions(vehiclePositions);
    /**
     * The opening view: flat, framing where the vans are (or, when none has been seen in the window, their whole history),
     * unless you picked 3D. Missing tools count too, so no red pin starts off screen.
     */
    const fitOverview = () => {
        const spots = vehiclePositions.length ? vehiclePositions : devices.flatMap(device => device.points.map(point => point.position));
        // Not all the way to street level when there is only one van, so you can see where it is.
        fitPositions([...spots, ...lost.map(tool => tool.position)], { flat: pickedView.current !== '3d', maxZoom: 14 });
    };

    // Without a focus, frame the vans once; background updates leave the camera where the user put it.
    const fitPending = useRef(true);
    useEffect(() => {
        // Wait for the tools too, so the missing-tool pins are framed with the vans.
        if (!mapReady || !fitPending.current || focus || catalog.loading || !devices.some(device => device.points.length)) return;
        fitPending.current = false;
        fitOverview();
    }, [mapReady, devices, focusKey, catalog.loading]);

    // Fly to a focus once what it points at has loaded, and again whenever the address names another one.
    const flownFocus = useRef('');
    useEffect(() => {
        if (!focus) { flownFocus.current = ''; return; }
        if (!mapReady || flownFocus.current === focusKey) return;
        const loaded = focus.kind === 'vehicle' ? devices.some(device => device.id === focus.id) || !fleet.loading : !catalog.loading && !fleet.loading;
        if (!loaded) return;
        flownFocus.current = focusKey;
        const position = focusPosition(focus, devices, catalog.tools, catalog.events, catalog.failedIds, time);
        if (position) {
            fitPending.current = false;
            flyToSpot(position);
        } else if (fitPending.current) {
            // Nothing to show for it (say, a tool no van has read yet), so show the vans instead of an empty spot.
            fitPending.current = false;
            fitOverview();
        }
    }, [mapReady, focusKey, devices, catalog.tools, catalog.events, catalog.failedIds, catalog.loading, fleet.loading]);

    // Stable, so the 3D van layer is not rebuilt on every render.
    // Clicking a van opens its card and glides it to the middle; double-clicking does what "Show on map" does.
    const selectVan = useCallback((van: Van) => {
        setSelectedVan(van.id);
        setOpenLost(null);
        map.current?.easeTo({ center: van.position, duration: 600 });
    }, []);
    const zoomToVan = useCallback((van: Van) => {
        setSelectedVan(van.id);
        setOpenLost(null);
        flyToSpot(van.position);
    }, []);
    const closeVan = useCallback(() => setSelectedVan(null), []);
    const openVan = useCallback((id: string) => navigate({ page: 'van', vanId: id }), []);
    const openLostTool = useCallback((id: string | null) => { setOpenLost(id); if (id) setSelectedVan(null); }, []);
    function showLost(tool: LostTool) {
        openLostTool(tool.id);
        flyToSpot(tool.position, 16);
    }
    const refreshAll = () => {
        void fleet.refresh();
        void catalog.refresh();
        if (!focus) focusVehicles();
    };

    const missingProps = { tools: lost, loading: catalog.loading, live: playback.live, time, openId: openLost, onShow: showLost };
    const viewProps = {
        loading: fleet.loading || catalog.loading, error: [fleet.error, catalog.error].filter(Boolean).join(' '), is3D, aerial, rawGps, allTrips,
        onToggleAerial: () => {
            const next = !aerial;
            setAerial(next);
            store(AERIAL_KEY, next ? '1' : '0');
        },
        onToggleRawGps: () => {
            const next = !rawGps;
            setRawGps(next);
            store(RAW_GPS_KEY, next ? '1' : '0');
        },
        onToggleAllTrips: () => {
            const next = !allTrips;
            setAllTrips(next);
            store(ALL_TRIPS_KEY, next ? '1' : '0');
        },
        onRefresh: refreshAll,
        onToggleView: () => {
            const next = !is3D;
            setIs3D(next);
            pickedView.current = next ? '3d' : '2d';
            map.current?.easeTo({ pitch: next ? TILT : 0, duration: 500 });
        }
    };
    const zoomProps = { onZoomIn: () => map.current?.zoomIn(), onZoomOut: () => map.current?.zoomOut(), map, mapReady };

    // The page is the positioning box for everything floating on the map, so it all centres on the map, not the window,
    // and a size container, so the layout follows the map's width (narrower than the window beside the menu).
    // `map-page` and `map-page-docked` place and restyle MapLibre's credits button in global.css.
    return <div className={cn('map-page @container relative size-full overflow-hidden', docked && 'map-page-docked')}>
        <FleetMap
            ref={map} devices={mapDevices} time={time} live={playback.live} missing={missing} dark={dark} aerial={aerial} rawGps={rawGps} allTrips={allTrips} highlightedTrip={highlightedTrip} onTripClick={clickTrip}
            toolId={focusedTool?.id} toolName={focusedTool?.name} toolEvents={focusedEvents}
            selectedVanId={selectedVan} onVanClick={selectVan} onVanDoubleClick={zoomToVan} onVanClose={closeVan} onOpenVan={openVan}
            onPitchEnd={pitch => setIs3D(pitch > 1)} onReady={() => setMapReady(true)}>
            <LostToolMarkers tools={lost} openId={openLost} onOpen={openLostTool} focusedId={focusedTool?.id} />
        </FleetMap>
        {/* Top of the map: the timeline centred, the missing-tools card under it on the left; on wide maps the card moves up
            to the top-left corner beside the timeline. The box stops above the bottom controls so a long list scrolls instead
            of running under them. Empty parts let clicks through to the map. */}
        <div className={cn(
            'pointer-events-none absolute inset-x-3 top-3 z-10 grid grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] items-start justify-items-center gap-2 *:pointer-events-auto',
            '@min-[1280px]:grid-cols-[minmax(0,1fr)_minmax(0,680px)_minmax(0,1fr)] @min-[1280px]:grid-rows-[minmax(0,1fr)]',
            focusedTool ? 'bottom-[150px]' : 'bottom-20'
        )}>
            <TimelineControl
                className="row-start-1 @min-[1280px]:col-start-2"
                time={time} live={playback.live} timestamps={timestamps} playing={playback.playing} speed={playback.speed}
                range={range} onRange={changeRange}
                onSelect={playback.select} onLive={playback.goLive} onTogglePlayback={playback.togglePlayback} onSpeed={playback.setSpeed}
            />
            {!docked && <MissingToolsCard {...missingProps} className="row-start-2 justify-self-start @min-[1280px]:col-start-1 @min-[1280px]:row-start-1" />}
        </div>
        {/* Spans the map's width and centres its children, rather than a box at left: 50%, which can only be half the map wide.
            The toolbar (phones) sits close to the bottom edge, where a thumb reaches it. */}
        <div className={cn('pointer-events-none absolute inset-x-3 z-10 flex flex-col items-center gap-2 *:pointer-events-auto', docked ? 'bottom-6' : 'bottom-3')}>
            <SelectionCard mounted={!!focusedTool} icon={<Wrench size={18} />} color={focusedStatus?.kind === 'lost' ? 'red' : undefined}
                title={focusedTool?.name ?? ''} description={focusedStatus ? [statusLabel(focusedStatus), focusedStatus.vanId, focusedStatus.last && shortWhen(focusedStatus.last.timestamp)].filter(Boolean).join(' · ') : ''} onClose={() => navigate({ page: 'map' })} />
            {rawGps && <RawGpsKey />}
            {!docked && <MapToolbar {...viewProps} {...zoomProps} />}
        </div>
        {/* Above the map credits button in the bottom-right corner. */}
        {docked && <div className="absolute bottom-[60px] right-3 z-10"><MapZoomControls {...zoomProps} /></div>}
        {docked && <NavSlot>
            <MissingToolsPanel {...missingProps} />
            <MapViewSettings {...viewProps} />
        </NavSlot>}
    </div>;
}
