type Coordinate = [number, number];

interface Feature<G, P> { type: 'Feature'; properties: P; geometry: G }
type LineFeature<P> = Feature<{ type: 'MultiLineString'; coordinates: Coordinate[][] }, P>;
type PointFeature<P> = Feature<{ type: 'Point'; coordinates: Coordinate }, P>;
export interface RouteInput {
    id: string; color: string; past: Coordinate[][]; future: Coordinate[][];
    /** When each trip in `past` set off, which names it on the map. */
    trips?: number[];
}
/** A trip clicked on the map: the van, and when the trip set off. */
export interface TripRef { id: string; trip: number }
/** Which van and trip a line is, so a click can pick it. */
interface Properties { color: string; id: string; trip?: number }
interface Options { selectedId?: string | null; showEarlier?: boolean; highlight?: TripRef | null }

/** `color` blended `amount` of the way towards `toward`; both as #rrggbb. */
export function mixColor(color: string, toward: string, amount: number): string {
    const channels = (hex: string) => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16));
    const from = channels(color), to = channels(toward);
    return `#${from.map((value, index) => Math.round(value + (to[index] - value) * amount).toString(16).padStart(2, '0')).join('')}`;
}

const line = <P>(properties: P, coordinates: Coordinate[][]): LineFeature<P> => ({ type: 'Feature', properties, geometry: { type: 'MultiLineString', coordinates } });

const visible = (routes: RouteInput[], { selectedId, showEarlier = false }: Options) => {
    const focused = routes.some(route => route.id === selectedId) ? selectedId : null;
    return { shown: (id: string) => !focused || id === focused, withEarlier: (id: string) => id === focused || showEarlier };
};

/** The highlighted trip, if it is drawn: a trip that is scrolled past, hidden with the earlier trips or another van's while one is picked highlights nothing. */
export function shownTrip(routes: RouteInput[], options: Options): TripRef | null {
    const { highlight } = options;
    if (!highlight) return null;
    const { shown, withEarlier } = visible(routes, options);
    const route = routes.find(route => route.id === highlight.id && shown(route.id));
    const index = route?.trips?.indexOf(highlight.trip) ?? -1;
    return route && index >= 0 && (index === route.past.length - 1 || withEarlier(route.id)) ? highlight : null;
}

/**
 * The route lines to draw. The map shows one trip per van: the one it is on, or last finished. Its earlier trips are left
 * out, so repeat drives on the same roads don't pile up, until you pick the van (or ask for every van's with
 * `showEarlier`): then they are drawn thinner, with a dot at each stop. A picked van is shown alone: the other vans keep their marker but lose their line.
 * Ahead of a van (when replaying) only the rest of its trip, or its next one, is drawn.
 * A `highlight`ed trip is drawn bold on top of the rest, which fade back.
 */
export function routeLines(routes: RouteInput[], options: Options & { dark: boolean }) {
    // Mixed towards the map rather than see-through, so lines over the same road don't stack into a darker smear.
    const background = options.dark ? '#17212b' : '#ffffff';
    const { shown, withEarlier } = visible(routes, options);
    const highlight = shownTrip(routes, options);
    const fade = (color: string) => highlight ? mixColor(color, background, 0.7) : color;
    /** Earlier trips: thin lines under the bold ones. */
    const quiet: LineFeature<Properties>[] = [];
    const latest: LineFeature<Properties>[] = [];
    const ahead: LineFeature<Properties>[] = [];
    /** The highlighted trip, over everything else. */
    const picked: LineFeature<Properties>[] = [];
    /** Where a drawn trip set off: the places the van stood still. */
    const stops: PointFeature<{ color: string }>[] = [];
    for (const { id, color, past, future, trips = [] } of routes) {
        if (!shown(id)) continue;
        past.forEach((coordinates, index) => {
            const last = index === past.length - 1;
            if (!last && !withEarlier(id)) return;
            const trip = trips[index];
            const isPicked = highlight?.id === id && highlight.trip === trip;
            if (isPicked) picked.push(line({ color, id, trip }, [coordinates]));
            else if (last) latest.push(line({ color: fade(color), id, trip }, [coordinates]));
            else quiet.push(line({ color: fade(mixColor(color, background, 0.3)), id, trip }, [coordinates]));
            stops.push({ type: 'Feature', properties: { color: isPicked ? color : fade(color) }, geometry: { type: 'Point', coordinates: coordinates[0] } });
        });
        if (future.length) ahead.push(line({ color: fade(color), id }, future.slice(0, 1)));
    }
    return { quiet, latest, ahead, picked, stops };
}
