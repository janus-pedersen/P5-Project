import { useEffect, useState } from 'react';

/** What the map should centre on when it opens. */
export interface MapFocus { kind: 'tool' | 'vehicle'; id: string }

export type Route =
    | { page: 'tools' }
    | { page: 'fleet' }
    | { page: 'van'; vanId: string }
    | { page: 'tags' }
    | { page: 'map'; focus?: MapFocus };

export type Page = Route['page'];

/** Pages live in the address after `#`, so the back button and bookmarks work without a server. */
export function parseRoute(hash: string): Route {
    const [page, ...rest] = hash.replace(/^#\/?/, '').split('/').map(part => { try { return decodeURIComponent(part); } catch { return part; } });
    if (page === 'fleet' && rest[0]) return { page: 'van', vanId: rest[0] };
    if (page === 'fleet' || page === 'tags') return { page };
    if (page === 'map') {
        if ((rest[0] === 'tool' || rest[0] === 'van') && rest[1]) return { page, focus: { kind: rest[0] === 'van' ? 'vehicle' : 'tool', id: rest[1] } };
        return { page };
    }
    return { page: 'tools' };
}

export function routeHref(route: Route): string {
    switch (route.page) {
        case 'van': return `#/fleet/${encodeURIComponent(route.vanId)}`;
        case 'map': return route.focus ? `#/map/${route.focus.kind === 'vehicle' ? 'van' : 'tool'}/${encodeURIComponent(route.focus.id)}` : '#/map';
        default: return `#/${route.page}`;
    }
}

export function navigate(route: Route) {
    window.location.hash = routeHref(route);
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
