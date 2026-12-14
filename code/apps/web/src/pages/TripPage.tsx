import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import { VanNotFound } from '../components/fleet/VanNotFound';
import { TripTitle, tripFacts } from '../components/fleet/TripText';
import { FleetMap } from '../components/FleetMap';
import { LostToolMarkers } from '../components/map/LostToolMarkers';
import { lostTools } from '../components/map/lostTools';
import { RawGpsKey } from '../components/map/RawGpsOverlay';
import { MapToolbar, MapViewSettings, MapZoomControls } from '../components/MapToolbar';
import { NavSlot, NavSlotContext } from '../components/NavSlot';
import { Page } from '../components/Page';
import { SelectionCard } from '../components/SelectionCard';
import { TimelineControl } from '../components/TimelineControl';
import { Alert, cn, IconButton, Spinner, TextLink, Tooltip } from '../components/ui';
import { useFleetData } from '../data/FleetData';
import { useMapView } from '../hooks/useMapView';
import { useTimelinePlayback } from '../hooks/useTimelinePlayback';
import type { Device } from '../lib/devices';
import { deviceColors } from '../lib/deviceColors';
import { dayName } from '../lib/format';
import { duringTrip, tripAt, tripDevice, vanTrips, type VanTrip } from '../lib/trips';
import { closeTo, navigate, routeHref, type Route } from '../router';

/** A missing tool's pin stands this far above its spot. */
const PIN_HEIGHT = 40;

/** One trip on the map, found by its van and a time during the trip. Waits for the data when the address is opened directly. */
export function TripPage({ vanId, time }: { vanId: string; time: number }) {
    const { fleet, catalog } = useFleetData();
    const device = fleet.devices.find(item => item.id === vanId);
    const trips = useMemo(() => device ? vanTrips(device) : [], [device]);
    const trip = tripAt(trips, time);
    const list: Route = { page: 'van', vanId, tab: 'trips' };
    const back = <TextLink href={routeHref(list)} className="mb-2 inline-flex items-center gap-1 text-sm"><ArrowLeft size={15} aria-hidden />Trips</TextLink>;

    if (!device) return <VanNotFound vanId={vanId} back={back} />;
    if (!trip) return <Page back={back} title={vanId}>
        <Alert tone="gray" title="This trip wasn’t found">{vanId} has no trip at that time. <TextLink href={routeHref(list)}>See all its trips</TextLink></Alert>
    </Page>;
    // The tools too, so the pin of one left behind is in view from the start.
    if (catalog.loading && !catalog.tools.length) return <div className="flex h-full items-center justify-center text-primary-text"><Spinner size={36} label="Loading the trip" /></div>;
    return <TripMap address={time} device={device} trips={trips} trip={trip} onClose={() => closeTo(list)} />;
}

interface Props {
    /** The time in the address. The trip it names can gain fixes while you watch; a new address means another trip. */
    address: number;
    device: Device; trips: VanTrip[]; trip: VanTrip; onClose: () => void;
}

/** The map with only this trip on it: a timeline that replays it on top, and a card that names it below. */
function TripMap({ address, device, trips, trip, onClose }: Props) {
    const { fleet, catalog } = useFleetData();
    // On wide screens the view settings sit in the left menu, as on the map of the whole fleet.
    const docked = useContext(NavSlotContext) !== null;
    const view = useMapView();
    const { map, mapReady, rawGps, fitPositions, viewProps, zoomProps } = view;
    const colors = useMemo(() => deviceColors(fleet.devices.map(item => item.id)), [fleet.devices]);
    const van = useMemo(() => tripDevice(device, trip), [device, trip]);
    const shownVans = useMemo(() => [van], [van]);
    const timestamps = useMemo(() => [...new Set(van.points.map(point => point.timestamp))], [van]);

    const playback = useTimelinePlayback(timestamps, { startLive: false, startSpeed: 60 });
    const time = Math.min(playback.time, trip.endTime);
    // Another trip opens at its end, like the first one did.
    useLayoutEffect(() => playback.select(Infinity), [address]);

    // Only the tools this van left on this trip. The van's whole history is used, as an old reading without a position is placed where the van was.
    const leftAt = (moment: number) => {
        const during = duringTrip(trips, trip);
        return lostTools(catalog.tools, catalog.events, catalog.failedIds, fleet.devices, moment).filter(tool => tool.vanId === device.id && during(tool.at));
    };
    const [openTool, setOpenTool] = useState<string | null>(null);
    const [vanOpen, setVanOpen] = useState(false);
    const openVan = useCallback(() => setVanOpen(true), []);

    // Frame each trip once, on its recorded positions, so the road match arriving later doesn't move the map.
    const top = useRef<HTMLDivElement>(null);
    const bottom = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!mapReady) return;
        const positions = [...van.points.map(point => point.position), ...leftAt(trip.endTime).map(tool => tool.position)];
        const height = (box: typeof top) => box.current?.offsetHeight ?? 0;
        fitPositions(positions, { top: height(top) + PIN_HEIGHT + 30, bottom: height(bottom) + 50, left: 50, right: docked ? 80 : 50 }, { flat: true });
    }, [mapReady, address]);

    const index = trips.indexOf(trip);
    /** A button to the trip before or after. It takes this one's place in the history, so Back still returns to the list. */
    const stepButton = (label: string, other: VanTrip | undefined, Icon: typeof ChevronLeft) => <Tooltip label={label}>
        <IconButton aria-label={label} disabled={!other} onClick={() => { if (other) navigate({ page: 'trip', vanId: device.id, time: other.startTime }, { replace: true }); }}><Icon size={20} /></IconButton>
    </Tooltip>;

    return <div className={cn('map-page @container relative size-full overflow-hidden', docked && 'map-page-docked')}>
        <FleetMap ref={map} {...view.mapProps} devices={shownVans} colors={colors} time={time} alwaysMarkStart toolEvents={[]}
            selectedVanId={vanOpen ? device.id : null} onVanClick={openVan} onVanDoubleClick={openVan} onVanClose={() => setVanOpen(false)}>
            <LostToolMarkers tools={leftAt(time)} openId={openTool} onOpen={setOpenTool} />
        </FleetMap>
        <div ref={top} className="pointer-events-none absolute inset-x-3 top-3 z-10 flex justify-center *:pointer-events-auto">
            <TimelineControl time={time} live={false} timestamps={timestamps} playing={playback.playing} speed={playback.speed}
                onSelect={playback.select} onTogglePlayback={playback.togglePlayback} onSpeed={playback.setSpeed} />
        </div>
        <div ref={bottom} className={cn('pointer-events-none absolute inset-x-3 z-10 flex flex-col items-center gap-2 *:pointer-events-auto', docked ? 'bottom-6' : 'bottom-3')}>
            <SelectionCard mounted className="w-[440px] max-md:px-1" title={<TripTitle trip={trip} />} description={`${dayName(trip.startTime, Date.now(), true)} · ${tripFacts(trip)}`}
                before={stepButton('Earlier trip', trips[index - 1], ChevronLeft)} after={stepButton('Later trip', trips[index + 1], ChevronRight)}
                onClose={onClose} closeLabel="Back to trips" />
            {rawGps && <RawGpsKey />}
            {!docked && <MapToolbar {...viewProps} {...zoomProps} />}
        </div>
        {docked && <div className="absolute bottom-[60px] right-3 z-10"><MapZoomControls {...zoomProps} /></div>}
        {docked && <NavSlot><div className="mt-auto"><MapViewSettings {...viewProps} /></div></NavSlot>}
    </div>;
}
