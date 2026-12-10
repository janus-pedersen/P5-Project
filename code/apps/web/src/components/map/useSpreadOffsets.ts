import { useEffect, useState } from 'react';
import { useMap } from 'react-map-gl/maplibre';
import { spreadOffsets } from '../../lib/markerSpread';

/** Screen offsets that keep markers at (nearly) the same spot from covering each other; follows zoom, tilt and turn. */
export function useSpreadOffsets(positions: [number, number][], gap?: number): [number, number][] {
    const { current: map } = useMap();
    const key = JSON.stringify(positions);
    const [offsets, setOffsets] = useState<{ key: string; value: string }>({ key: '', value: '[]' });
    useEffect(() => {
        if (!map) return;
        const coordinates = JSON.parse(key) as [number, number][];
        let frame = 0;
        const update = () => {
            frame = 0;
            const value = JSON.stringify(spreadOffsets(coordinates.map(coordinate => map.project(coordinate)), gap));
            // Only re-render when a marker actually has to move; plain panning keeps the same offsets.
            setOffsets(current => current.key === key && current.value === value ? current : { key, value });
        };
        const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
        update();
        map.on('move', schedule);
        map.on('resize', schedule);
        return () => { map.off('move', schedule); map.off('resize', schedule); cancelAnimationFrame(frame); };
    }, [map, key, gap]);
    return offsets.key === key ? JSON.parse(offsets.value) : positions.map(() => [0, 0]);
}
