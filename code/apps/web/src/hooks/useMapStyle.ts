import { useSyncExternalStore } from 'react';
import type { StyleSpecification } from 'maplibre-gl';
import { BASE_STYLE_URL, enrichStyle } from '../lib/mapStyle';

// The base style is kept from the last visit, so the map can draw its first frame without waiting for OpenFreeMap.
const CACHE_KEY = 'map-base-style';

function readCached(): StyleSpecification | undefined {
    try {
        const text = localStorage.getItem(CACHE_KEY);
        const style = text ? JSON.parse(text) as StyleSpecification : undefined;
        return style?.version === 8 && Array.isArray(style.layers) ? style : undefined;
    } catch { return undefined; }
}

let base: StyleSpecification | 'failed' | undefined = readCached();
const listeners = new Set<() => void>();
// One finished style per theme and photo setting. Keeping the same object means a map reopened from another page
// keeps its loaded style and tiles instead of starting over.
const enriched = new Map<string, StyleSpecification>();

function setBase(next: StyleSpecification | 'failed') {
    base = next;
    enriched.clear();
    for (const listener of listeners) listener();
}

// Fetched as soon as the app starts, whichever page opens first, so the style is ready by the time the map is.
// A fresh copy only replaces the one already on screen when there was none; otherwise it is saved for the next visit,
// so the map never redraws itself for an upstream change nobody would notice.
fetch(BASE_STYLE_URL)
    .then(response => {
        if (!response.ok) throw new Error(`Map style returned ${response.status}`);
        return response.text();
    })
    .then(text => {
        const style = JSON.parse(text) as StyleSpecification;
        try { localStorage.setItem(CACHE_KEY, text); } catch { /* Private windows can block storage; it just loads next time too. */ }
        if (base === undefined || base === 'failed') setBase(style);
    })
    .catch((error: unknown) => {
        if (base !== undefined) return;
        console.warn('Could not restyle the map, using the plain style', error);
        setBase('failed');
    });

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
};
const getBase = () => base;

/**
 * The OpenFreeMap base style turned into our light or dark map, with or without the aerial photo. We do this
 * ourselves because react-map-gl only applies `transformStyle` to the first style, so switching
 * theme would otherwise drop the changes.
 */
export function useMapStyle(dark: boolean, aerial: boolean): StyleSpecification | string | undefined {
    const current = useSyncExternalStore(subscribe, getBase);
    if (current === undefined) return undefined;
    if (current === 'failed') return BASE_STYLE_URL;
    const key = `${dark}-${aerial}`;
    let style = enriched.get(key);
    if (!style) enriched.set(key, style = enrichStyle(current, dark, aerial));
    return style;
}
