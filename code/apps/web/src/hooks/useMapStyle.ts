import { useEffect, useMemo, useState } from 'react';
import type { StyleSpecification } from 'maplibre-gl';
import { BASE_STYLE_URL, enrichStyle } from '../lib/mapStyle';

/**
 * Loads the OpenFreeMap base style once and turns it into our light or dark map, with or without
 * the aerial photo. We do this
 * ourselves because react-map-gl only applies `transformStyle` to the first style, so switching
 * theme would otherwise drop the changes.
 */
export function useMapStyle(dark: boolean, aerial: boolean): StyleSpecification | string | undefined {
    const [base, setBase] = useState<StyleSpecification | 'failed'>();
    useEffect(() => {
        const controller = new AbortController();
        fetch(BASE_STYLE_URL, { signal: controller.signal })
            .then(response => {
                if (!response.ok) throw new Error(`Map style returned ${response.status}`);
                return response.json() as Promise<StyleSpecification>;
            })
            .then(setBase)
            .catch((error: unknown) => {
                if (controller.signal.aborted) return;
                console.warn('Could not restyle the map, using the plain style', error);
                setBase('failed');
            });
        return () => controller.abort();
    }, []);
    return useMemo(() => base === 'failed' ? BASE_STYLE_URL : base && enrichStyle(base, dark, aerial), [base, dark, aerial]);
}
