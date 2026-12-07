import { useEffect, useState } from 'react';
import type { StyleSpecification } from 'maplibre-gl';
import { enrichStyle } from '../lib/mapStyle';

const styleUrl = (dark: boolean) => `https://tiles.openfreemap.org/styles/${dark ? 'dark' : 'positron'}`;

/**
 * Loads the OpenFreeMap style and adds our extra detail to it. react-map-gl only applies
 * `transformStyle` to the first style, so switching theme would otherwise drop the changes.
 */
export function useMapStyle(dark: boolean): StyleSpecification | string | undefined {
    const [styles, setStyles] = useState<Partial<Record<'light' | 'dark', StyleSpecification | string>>>({});
    const key = dark ? 'dark' : 'light';
    useEffect(() => {
        if (styles[key]) return;
        const controller = new AbortController();
        fetch(styleUrl(dark), { signal: controller.signal })
            .then(response => {
                if (!response.ok) throw new Error(`Map style returned ${response.status}`);
                return response.json() as Promise<StyleSpecification>;
            })
            .then(style => setStyles(current => ({ ...current, [key]: enrichStyle(style, dark) })))
            .catch((error: unknown) => {
                if (controller.signal.aborted) return;
                console.warn('Could not add map detail, using the plain style', error);
                setStyles(current => ({ ...current, [key]: styleUrl(dark) }));
            });
        return () => controller.abort();
    }, [dark, key, styles]);
    // Keep showing the previous theme until the next one is ready instead of blanking the map.
    return styles[key] ?? styles[dark ? 'light' : 'dark'];
}
