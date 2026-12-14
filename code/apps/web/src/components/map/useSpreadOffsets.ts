import { useLayoutEffect, useRef, useState } from 'react';
import { useMap } from 'react-map-gl/maplibre';
import type { Map as MaplibreMap } from 'maplibre-gl';
import { spreadOffsets, type ScreenPoint } from '../../lib/markerSpread';

/**
 * Screen offsets for markers, worked out by `layout` from where they are on screen; follows zoom, tilt and turn.
 * `layoutKey` says when `layout` itself would answer differently (another gap, other label sizes).
 */
export function useScreenOffsets(positions: [number, number][], layout: (points: ScreenPoint[], map: MaplibreMap) => [number, number][], layoutKey = ''): [number, number][] {
    const { current: map } = useMap();
    const positionsKey = JSON.stringify(positions);
    const key = positionsKey + layoutKey;
    const [offsets, setOffsets] = useState<{ key: string; value: string }>({ key: '', value: '[]' });
    const latest = useRef(layout);
    latest.current = layout;
    // A layout effect, so markers that move (vans) get their new offsets before the frame is drawn, without a flicker.
    useLayoutEffect(() => {
        if (!map) return;
        const coordinates = JSON.parse(positionsKey) as [number, number][];
        let frame = 0;
        const update = () => {
            frame = 0;
            const value = JSON.stringify(latest.current(coordinates.map(coordinate => map.project(coordinate)), map.getMap()));
            // Only re-render when a marker actually has to move; plain panning keeps the same offsets.
            setOffsets(current => current.key === key && current.value === value ? current : { key, value });
        };
        const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
        update();
        map.on('move', schedule);
        map.on('resize', schedule);
        return () => { map.off('move', schedule); map.off('resize', schedule); cancelAnimationFrame(frame); };
    }, [map, positionsKey, key]);
    return offsets.key === key ? JSON.parse(offsets.value) : positions.map(() => [0, 0]);
}

/** Screen offsets that keep markers at (nearly) the same spot from covering each other. */
export function useSpreadOffsets(positions: [number, number][], gap?: number): [number, number][] {
    return useScreenOffsets(positions, points => spreadOffsets(points, gap), String(gap));
}
