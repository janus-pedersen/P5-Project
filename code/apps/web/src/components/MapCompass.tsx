import { useEffect, useState, type RefObject } from 'react';
import type { MapRef } from 'react-map-gl/maplibre';
import { useReducedMotion } from '../hooks/useMediaQuery';
import { IconButton, Tooltip } from './ui';

interface Props { map: RefObject<MapRef | null>; mapReady: boolean; tooltipPosition: 'top' | 'bottom' | 'left' | 'right' }

/** A needle whose red tip always points north; clicking it turns the map back so north is up, keeping the tilt. */
export function MapCompass({ map, mapReady, tooltipPosition }: Props) {
    const reducedMotion = useReducedMotion();
    // Kept here, not in the map page, so turning the map only re-draws this button.
    const [bearing, setBearing] = useState(0);
    useEffect(() => {
        const current = map.current?.getMap();
        if (!mapReady || !current) return;
        const update = () => setBearing(current.getBearing());
        update();
        current.on('rotate', update);
        return () => { current.off('rotate', update); };
    }, [map, mapReady]);
    const label = Math.round(bearing) === 0 ? 'North is up' : 'Turn map so north is up';
    return <Tooltip label={label} side={tooltipPosition}>
        <IconButton aria-label={label} size="lg" onClick={() => map.current?.easeTo({ bearing: 0, duration: reducedMotion ? 0 : 500 })}>
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" style={{ transform: `rotate(${-bearing}deg)` }}>
                <path d="M10 1.5 14 10H6Z" fill="var(--color-red)" />
                <path d="M10 18.5 6 10h8Z" fill="currentColor" opacity="0.55" />
            </svg>
        </IconButton>
    </Tooltip>;
}
