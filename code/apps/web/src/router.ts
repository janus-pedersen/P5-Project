import { useEffect, useState } from 'react';

/** What the map should centre on when it opens. */
export interface MapFocus { kind: 'tool' | 'vehicle'; id: string }

export type Route =
    | { page: 'tools' }
    | { page: 'fleet' }
    | { page: 'van'; vanId: string; tab?: 'trips' }
    | { page: 'tags' }
    | { page: 'map'; focus?: MapFocus }
    /** One trip on the map. `time` is when it started, in milliseconds. */
    | { page: 'trip'; vanId: string; time: number };

export type Page = Route['page'];

/** Pages live in the address after `#`, so the back button and bookmarks work without a server. */
export function parseRoute(hash: string): Route {
    const [page, ...rest] = hash.replace(/^#\/?/, '').split('/').map(part => { try { return decodeURIComponent(part); } catch { return part; } });
    if (page === 'fleet' && rest[0]) return rest[1] === 'trips' ? { page: 'van', vanId: rest[0], tab: 'trips' } : { page: 'van', vanId: rest[0] };
    if (page === 'fleet' || page === 'tags') return { page };
    if (page === 'map') {
        if (rest[0] === 'van' && rest[1] && rest[2] === 'trip') return { page: 'trip', vanId: rest[1], time: Number(rest[3]) };
        if ((rest[0] === 'tool' || rest[0] === 'van') && rest[1]) return { page, focus: { kind: rest[0] === 'van' ? 'vehicle' : 'tool', id: rest[1] } };
        return { page };
    }
    return { page: 'tools' };
}

export function routeHref(route: Route): string {
    switch (route.page) {
        case 'van': return `#/fleet/${encodeURIComponent(route.vanId)}${route.tab ? `/${route.tab}` : ''}`;
        case 'trip': return `#/map/van/${encodeURIComponent(route.vanId)}/trip/${route.time}`;
        case 'map': return route.focus ? `#/map/${route.focus.kind === 'vehicle' ? 'van' : 'tool'}/${encodeURIComponent(route.focus.id)}` : '#/map';
        default: return `#/${route.page}`;
    }
}

/** With `replace`, the new page takes this page's place in the history, so the back button skips this one. */
export function navigate(route: Route, { replace = false } = {}) {
    if (replace) window.location.replace(routeHref(route));
    else window.location.hash = routeHref(route);
}

/** Leave a page for the one it belongs under: a step back when that is where you came from, so the history doesn't fill up. */
export function closeTo(route: Route) {
    // Older browsers have no `navigation`; there the page is always replaced.
    const { navigation } = window as { navigation?: Navigation };
    const previous = navigation?.entries()[(navigation.currentEntry?.index ?? 0) - 1];
    if (previous?.url?.endsWith(routeHref(route))) window.history.back();
    else navigate(route, { replace: true });
}

export function useRoute(): Route {
    const [route, setRoute] = useState(() => parseRoute(window.location.hash));
    useEffect(() => {
        const update = () => setRoute(parseRoute(window.location.hash));
        window.addEventListener('hashchange', update);
        return () => window.removeEventListener('hashchange', update);
    }, []);
    return route;
}
