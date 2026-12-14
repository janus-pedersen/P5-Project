import { useRef, useState } from 'react';
import type { MapRef } from 'react-map-gl/maplibre';
import { useFleetData } from '../data/FleetData';
import { boundsForPositions } from '../lib/mapBounds';
import { readStored, store } from '../lib/storage';
import { useColorScheme } from './useMediaQuery';

const AERIAL_KEY = 'map-aerial';
const RAW_GPS_KEY = 'map-raw-gps';

/** How far the map tilts in 3D. */
const TILT = 60;

export interface Padding { top: number; bottom: number; left: number; right: number }

/** The camera and view settings (street or aerial, 2D or 3D, raw GPS) shared by the map of the whole fleet and the map of one trip. */
export function useMapView() {
    const map = useRef<MapRef>(null);
    const dark = useColorScheme() === 'dark';
    const { fleet, catalog } = useFleetData();
    const [mapReady, setMapReady] = useState(false);
    // The map opens flat, framing the vans from straight above; it tilts when it flies to a van or tool, or when you pick 3D.
    const [is3D, setIs3D] = useState(false);
    // What you last picked with the 2D/3D switch, if anything. Picking 2D keeps the map flat when it flies somewhere too.
    const pickedView = useRef<'2d' | '3d' | null>(null);
    const [aerial, setAerial] = useState(() => readStored(AERIAL_KEY) === '1');
    const [rawGps, setRawGps] = useState(() => readStored(RAW_GPS_KEY) === '1');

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
    /** Frame these spots, keeping `padding` clear around them. `flat` looks straight down with north up, as the map opens; otherwise the current tilt and turn are kept. */
    const fitPositions = (positions: [number, number][], wanted: Padding, { flat = false, maxZoom = 16 } = {}) => {
        const bounds = boundsForPositions(positions);
        const current = map.current;
        if (!bounds || !current) return;
        const { clientWidth: width, clientHeight: height } = current.getContainer();
        const padding = { ...wanted };
        // MapLibre refuses to fit when the padding leaves no room, which happens on small phones.
        if (padding.top + padding.bottom > height - 80) padding.top = padding.bottom = 30;
        if (padding.left + padding.right > width - 80) padding.left = padding.right = 30;
        const bearing = flat ? 0 : current.getBearing();
        const camera = current.cameraForBounds(bounds, { padding, maxZoom, bearing });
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

    return {
        map, mapReady, rawGps, pickedView, flyToSpot, fitPositions,
        mapProps: { dark, aerial, rawGps, onPitchEnd: (pitch: number) => setIs3D(pitch > 1), onReady: () => setMapReady(true) },
        viewProps: {
            loading: fleet.loading || catalog.loading, error: [fleet.error, catalog.error].filter(Boolean).join(' '), is3D, aerial, rawGps,
            onRefresh: () => { void fleet.refresh(); void catalog.refresh(); },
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
            onToggleView: () => {
                const next = !is3D;
                setIs3D(next);
                pickedView.current = next ? '3d' : '2d';
                map.current?.easeTo({ pitch: next ? TILT : 0, duration: 500 });
            }
        },
        zoomProps: { onZoomIn: () => map.current?.zoomIn(), onZoomOut: () => map.current?.zoomOut(), map, mapReady }
    };
}
