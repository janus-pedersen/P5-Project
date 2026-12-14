import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Wrench } from 'lucide-react';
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
import { useMapView, type Padding } from '../hooks/useMapView';
import { useNow } from '../hooks/useNow';
import { useTimelinePlayback } from '../hooks/useTimelinePlayback';
import { deviceColors } from '../lib/deviceColors';
import type { Device } from '../lib/devices';
import { shortWhen } from '../lib/format';
import { devicePositionAtTime } from '../lib/routePlayback';
import type { TripRef } from '../lib/routeLines';
import { readStored, store } from '../lib/storage';
import { DAY_MS, deviceSince, eventsSince, type TimeRange } from '../lib/timeRange';
import { toolMapPosition, type Tool, type ToolEvent } from '../lib/tools';
import { toolStatus } from '../lib/toolStatus';
import { vanTrips } from '../lib/trips';
import { navigate, type MapFocus } from '../router';

const RANGE_KEY = 'timeline-range';
const EARLIER_TRIPS_KEY = 'map-earlier-trips';

/** Room around framed vans, so the timeline, toolbar and missing-tools card don't cover them. With the list in the menu, only the timeline and zoom stack sit on the map. */
function fitPadding(width: number, docked: boolean): Padding {
    return docked ? { top: 100, bottom: 50, left: 50, right: 80 } : { top: 110, bottom: 90, left: width >= 700 ? 340 : 50 /* the open missing-tools card is about 300px wide */, right: 50 };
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
    const view = useMapView();
    const { map, mapReady, rawGps, pickedView, flyToSpot, zoomProps } = view;
    const { fleet, catalog } = useFleetData();
    const { devices } = fleet;
    // On wide screens the missing tools and view settings sit in the left menu, leaving the map clear.
    const docked = useContext(NavSlotContext) !== null;
    // Off unless asked for: every earlier trip of every van at once is a tangle of lines over the same roads.
    const [earlierTrips, setEarlierTrips] = useState(() => readStored(EARLIER_TRIPS_KEY) === '1');
    // A trip clicked on the map opens on its own. The line may show only the part of it within the last 24 hours, so look for the whole trip.
    const openTrip = useCallback(({ id, trip: start }: TripRef) => {
        const van = devices.find(device => device.id === id);
        const trip = van && vanTrips(van).find(trip => trip.endTime >= start);
        if (trip) navigate({ page: 'trip', vanId: id, time: trip.startTime });
    }, [devices]);
    const [range, setRange] = useState<TimeRange>(() => readStored(RANGE_KEY) === 'all' ? 'all' : 'day');
    // Moved on once a minute, so the last-24-hours window slides without re-rendering every second.
    const now = useNow(60_000);
    const rangeStart = range === 'day' ? now - DAY_MS : -Infinity;
    // What the routes and timeline show: everything, or only the last 24 hours. Missing tools stay missing either way.
    const mapDevices = useMemo(() => range === 'all' ? devices : devices.map(device => deviceSince(device, rangeStart)), [devices, range, rangeStart]);
    const mapEvents = useMemo(() => range === 'all' ? catalog.events : eventsSince(catalog.events, rangeStart), [catalog.events, range, rangeStart]);
    const colors = useMemo(() => deviceColors(devices.map(device => device.id)), [devices]);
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
    const focusedTool = focus?.kind === 'tool' ? catalog.tools.find(tool => tool.id === focus.id) : undefined;
    const focusedStatus = focusedTool && toolStatus(focusedTool, catalog.events[focusedTool.id], catalog.failedIds.includes(focusedTool.id), devices, time);
    const focusedLost = focusedTool && lost.find(tool => tool.id === focusedTool.id);
    // The red pin already marks where it was taken out, so leave out the reading's dot underneath it.
    const focusedEvents = useMemo(() => {
        const events = focusedTool ? mapEvents[focusedTool.id] ?? [] : [];
        return focusedLost ? events.filter(event => event.id !== focusedLost.eventId) : events;
    }, [focusedTool, focusedLost, mapEvents]);

    const fitPositions = (positions: [number, number][], options?: { flat?: boolean; maxZoom?: number }) =>
        view.fitPositions(positions, fitPadding(map.current?.getContainer().clientWidth ?? 0, docked), options);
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
    const openLostTool = useCallback((id: string | null) => { setOpenLost(id); if (id) setSelectedVan(null); }, []);
    function showLost(tool: LostTool) {
        openLostTool(tool.id);
        flyToSpot(tool.position, 16);
    }
    const refreshAll = () => {
        view.viewProps.onRefresh();
        if (!focus) focusVehicles();
    };

    const missingProps = { tools: lost, loading: catalog.loading, live: playback.live, time, openId: openLost, onShow: showLost };
    const viewProps = {
        ...view.viewProps, earlierTrips,
        onToggleEarlierTrips: () => {
            const next = !earlierTrips;
            setEarlierTrips(next);
            store(EARLIER_TRIPS_KEY, next ? '1' : '0');
        },
        onRefresh: refreshAll
    };

    // The page is the positioning box for everything floating on the map, so it all centres on the map, not the window,
    // and a size container, so the layout follows the map's width (narrower than the window beside the menu).
    // `map-page` and `map-page-docked` place and restyle MapLibre's credits button in global.css.
    return <div className={cn('map-page @container relative size-full overflow-hidden', docked && 'map-page-docked')}>
        <FleetMap
            ref={map} {...view.mapProps} devices={mapDevices} colors={colors} time={time} earlierTrips={earlierTrips} onTripClick={openTrip}
            toolId={focusedTool?.id} toolName={focusedTool?.name} toolEvents={focusedEvents}
            selectedVanId={selectedVan} onVanClick={selectVan} onVanDoubleClick={zoomToVan} onVanClose={closeVan}>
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
