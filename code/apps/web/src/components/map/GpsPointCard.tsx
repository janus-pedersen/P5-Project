import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Layer, Marker, Source, useMap, type MapLayerMouseEvent, type MapRef } from 'react-map-gl/maplibre';
import { accuracyCircle } from '../../lib/accuracyCircle';
import type { Device } from '../../lib/devices';
import { exactWhen } from '../../lib/format';
import { RAW_GPS_COLORS, RAW_GPS_LABELS, type RawGpsPoint } from '../../lib/rawGps';
import { canHover } from '../../hooks/useMediaQuery';
import { AccuracyOverlay } from '../AccuracyOverlay';
import { cn } from '../ui';
import { FixStats } from '../VanInfoCard';

/** The layer the dots are drawn in. */
export const GPS_POINTS_LAYER = 'raw-gps-points';

/** How far outside a dot still counts as on it, in pixels: a little for a mouse, more for a finger. */
const MOUSE_REACH = 3;
const TAP_REACH = 14;
/** A tap this close to a van is for the van, which already shows its latest fix. */
const VAN_REACH = 22;

interface GpsPointRef { id: string; t: number }

/** The dot nearest to a spot on the screen; of dots on the same spot, the newest. */
function gpsPointAt(map: MapRef, { x, y }: { x: number; y: number }, reach: number): GpsPointRef | null {
    if (!map.getLayer(GPS_POINTS_LAYER)) return null;
    let best: GpsPointRef | null = null;
    let nearest = Infinity;
    for (const { geometry, properties } of map.queryRenderedFeatures([[x - reach, y - reach], [x + reach, y + reach]], { layers: [GPS_POINTS_LAYER] })) {
        if (geometry.type !== 'Point') continue;
        const dot = map.project(geometry.coordinates as [number, number]);
        const away = Math.hypot(dot.x - x, dot.y - y);
        if (away > nearest || (best && away === nearest && properties.t <= best.t)) continue;
        best = { id: properties.id, t: properties.t };
        nearest = away;
    }
    return best;
}

/** Whether a click is a finger on a GPS dot, which opens the dot's card rather than picking the trip under it. */
export const tapsGpsPoint = (map: MapRef, point: { x: number; y: number }) => !canHover() && gpsPointAt(map, point, TAP_REACH) !== null;

/** Where the card goes so the edge of the map does not cut it off: under a dot near the top, and moved in from the sides. */
function cardPlace(map: MapRef, position: [number, number]) {
    const { x, y } = map.project(position);
    const width = map.getContainer().clientWidth;
    const side = 100; // Half the card and a little room.
    return { below: y < 140, shift: Math.round(Math.min(Math.max(x, side), width - side) - x) };
}

interface Props {
    devices: Device[]; dark: boolean;
    /** The dots on the map. */
    points: RawGpsPoint[];
    /** Where the vans are drawn. */
    vans: [number, number][];
    /** The pointer is on a van, whose own card shows instead. */
    overVan: boolean;
}

/**
 * The card of the GPS dot under the pointer, or of the one last tapped on a touch screen: when it was recorded, the speed,
 * and how precise it is. Keeps the hover to itself, so moving over the dots does not redraw the map's routes.
 * Drawn before the dots, so the ring and the accuracy circle lie under them.
 */
export function GpsPointCard({ devices, dark, points, vans, overVan }: Props) {
    const { current: map } = useMap();
    const [active, setActive] = useState<GpsPointRef | null>(null);
    const latestVans = useRef(vans);
    latestVans.current = vans;
    useEffect(() => {
        if (!map) return;
        // Keeps the same object while the pointer stays on one dot, so nothing is drawn again.
        const show = (next: GpsPointRef | null) => setActive(current => current?.id === next?.id && current?.t === next?.t ? current : next);
        // A pin or card on top of the map is not the map.
        const onMap = (event: MapLayerMouseEvent) => event.originalEvent.target === map.getCanvas();
        const move = (event: MapLayerMouseEvent) => { if (canHover()) show(onMap(event) ? gpsPointAt(map, event.point, MOUSE_REACH) : null); };
        const leave = () => { if (canHover()) show(null); };
        const tap = (event: MapLayerMouseEvent) => {
            if (canHover()) return;
            const onVan = latestVans.current.some(position => {
                const van = map.project(position);
                return Math.hypot(van.x - event.point.x, van.y - event.point.y) <= VAN_REACH;
            });
            const hit = onMap(event) && !onVan ? gpsPointAt(map, event.point, TAP_REACH) : null;
            // Tapping the same dot again closes its card.
            setActive(current => hit && (current?.id !== hit.id || current.t !== hit.t) ? hit : null);
        };
        map.on('mousemove', move);
        map.on('mouseout', leave);
        map.on('click', tap);
        return () => {
            map.off('mousemove', move);
            map.off('mouseout', leave);
            map.off('click', tap);
        };
    }, [map]);

    // Looked up again on every draw, so the card goes when its dot does.
    const dot = active && !overVan ? points.find(({ properties }) => properties.id === active.id && properties.t === active.t) : undefined;
    const fix = dot && devices.find(device => device.id === dot.properties.id)?.points.find(point => point.timestamp === dot.properties.t);
    const color = dot && RAW_GPS_COLORS[dot.properties.offset];
    const circle = fix?.accuracy != null && color ? accuracyCircle(fix.position, fix.accuracy, color) : null;
    const place = map && fix ? cardPlace(map, fix.position) : null;
    return <>
        <AccuracyOverlay id="gps-point-accuracy" features={circle ? [circle] : []} />
        <Source id="gps-point-ring" type="geojson" data={{ type: 'FeatureCollection', features: dot ? [dot] : [] }}>
            <Layer id="gps-point-ring" type="circle" paint={{
                'circle-color': dark ? '#ffffff' : '#17212b',
                // A few pixels more than the dot itself (RawGpsOverlay).
                'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 5, 15, 9, 18, 12]
            }} />
        </Source>
        {dot && fix && place && <Marker key={place.below ? 'below' : 'above'} longitude={fix.position[0]} latitude={fix.position[1]} anchor={place.below ? 'top' : 'bottom'} offset={[place.shift, place.below ? 18 : -18]} style={{ zIndex: 5, pointerEvents: 'none' }}>
            <div className={cn('map-callout', place.below && 'map-callout-below')} style={{ '--arrow-shift': `${-place.shift}px` } as CSSProperties} role="status">
                <p className="truncate text-sm font-bold">{dot.properties.id}</p>
                <p className="text-xs tabular-nums text-dimmed">{exactWhen(fix.timestamp)}</p>
                <FixStats point={fix} />
                <p className="mt-1 flex items-center gap-1.5 text-xs">
                    <span aria-hidden="true" className="mx-0.5 size-2.5 flex-none rounded-full" style={{ background: color }} />
                    {dot.properties.metres === undefined ? <span className="first-letter:uppercase">{RAW_GPS_LABELS.off}</span> : `${Math.round(dot.properties.metres)} m from the route`}
                </p>
            </div>
        </Marker>}
    </>;
}
