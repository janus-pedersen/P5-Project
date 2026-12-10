import { useCallback, useSyncExternalStore } from 'react';

/** Whether a CSS media query matches now, updated when it changes. Read on the first render, so the page does not flicker. */
export function useMediaQuery(query: string): boolean {
    const subscribe = useCallback((onChange: () => void) => {
        const list = window.matchMedia(query);
        list.addEventListener('change', onChange);
        return () => list.removeEventListener('change', onChange);
    }, [query]);
    return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}

/** Phones: narrower than 768px, the same split as Tailwind's `md:` prefix. */
export const usePhone = () => useMediaQuery('(max-width: 47.99rem)');

/** True when the system asks for less motion. Animations should then be skipped. */
export const useReducedMotion = () => useMediaQuery('(prefers-reduced-motion: reduce)');

/** 'dark' or 'light', following the system setting. */
export function useColorScheme(): 'light' | 'dark' {
    return useMediaQuery('(prefers-color-scheme: dark)') ? 'dark' : 'light';
}
