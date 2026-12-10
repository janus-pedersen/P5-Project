import { useEffect, useState } from 'react';
import { useMap } from 'react-map-gl/maplibre';
import { spreadOffsets, type ScreenPoint } from '../../lib/markerSpread';

/** Things the markers should not cover, such as vans, and the size of a marker standing up from its point (anchored at the bottom). */
export interface Avoid { positions: [number, number][]; width: number; height: number }

/**
 * Moves aside any marker that would stand on top of something to avoid: a pin drawn where a tool left a van usually
 * stands right on that van. The marker steps sideways (away from it, or to the right when level) far enough for the
 * thing under it to show beside the pin.
 */
function avoidOffsets(points: ScreenPoint[], offsets: [number, number][], obstacles: ScreenPoint[], { width, height }: Avoid): [number, number][] {
    return offsets.map(([dx, dy], index) => {
        let x = points[index].x + dx;
        const y = points[index].y + dy;
        for (const obstacle of obstacles) {
            // The marker covers from its point up to its height, half its width to each side; a few pixels around it count too.
            const covered = Math.abs(obstacle.x - x) < width / 2 + 4 && obstacle.y > y - height - 4 && obstacle.y < y + 6;
            if (covered) x = obstacle.x + (x >= obstacle.x ? 1 : -1) * (width / 2 + 8);
        }
        return [Math.round(x - points[index].x), dy];
    });
}

/** Screen offsets that keep markers at (nearly) the same spot from covering each other, or `avoid`; follows zoom, tilt and turn. */
export function useSpreadOffsets(positions: [number, number][], gap?: number, avoid?: Avoid): [number, number][] {
    const { current: map } = useMap();
    const markers = JSON.stringify(positions);
    const key = JSON.stringify([positions, avoid ?? null]);
    const [offsets, setOffsets] = useState<{ key: string; markers: string; value: string }>({ key: '', markers: '', value: '[]' });
    useEffect(() => {
        if (!map) return;
        const [coordinates, avoiding] = JSON.parse(key) as [[number, number][], Avoid | null];
        let frame = 0;
        const update = () => {
            frame = 0;
            const points = coordinates.map(coordinate => map.project(coordinate));
            let spread = spreadOffsets(points, gap);
            if (avoiding?.positions.length) spread = avoidOffsets(points, spread, avoiding.positions.map(position => map.project(position)), avoiding);
            const value = JSON.stringify(spread);
            // Only re-render when a marker actually has to move; plain panning keeps the same offsets.
            setOffsets(current => current.key === key && current.value === value ? current : { key, markers: JSON.stringify(coordinates), value });
        };
        const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
        update();
        map.on('move', schedule);
        map.on('resize', schedule);
        return () => { map.off('move', schedule); map.off('resize', schedule); cancelAnimationFrame(frame); };
    }, [map, key, gap]);
    // When only the things to avoid moved (vans driving during playback), keep the last offsets until the new ones are worked out, rather than flicker back to none.
    return offsets.key === key || offsets.markers === markers ? JSON.parse(offsets.value) : positions.map(() => [0, 0]);
}
