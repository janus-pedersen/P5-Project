import { distance } from './mapMatching.ts';

type Coordinate = [number, number];

interface Feature<G, P> { type: 'Feature'; properties: P; geometry: G }
type LineFeature<P> = Feature<{ type: 'MultiLineString'; coordinates: Coordinate[][] }, P>;
type PointFeature<P> = Feature<{ type: 'Point'; coordinates: Coordinate }, P>;
export interface RouteInput {
    id: string; past: Coordinate[][]; future: Coordinate[][];
    /** When each trip in `past` set off, which names it on the map. */
    trips?: number[];
    /** Driving right now, so it trails a short tail. */
    driving?: boolean;
}
/** A trip clicked on the map: the van, and when the trip set off. */
export interface TripRef { id: string; trip: number }
/** Which van and trip a line is, so a click can pick it. */
interface Properties { color: string; id: string; trip?: number }
interface Options { selectedId?: string | null; showAll?: boolean; highlight?: TripRef | null }

/**
 * Every van has the same colours on the map, so a colour never has to be matched to a van: a clear green for the van you
 * picked (its route, its tail, its accuracy circle), and one quiet green for every van's trips when all are shown.
 * `bright` is the dark map and the aerial photo.
 */
export const vanGreen = (bright: boolean) => bright ? '#43c266' : '#218443';
export const quietGreen = (bright: boolean) => bright ? '#74917f' : '#5f8a70';
/** What is drawn under and around the lines, which they fade towards. */
export const mapBackground = (dark: boolean) => dark ? '#17212b' : '#ffffff';
/** How much of the road just driven trails a driving van, in metres. */
export const TAIL_METRES = 1000;

/** `color` blended `amount` of the way towards `toward`; both as #rrggbb. */
export function mixColor(color: string, toward: string, amount: number): string {
    const channels = (hex: string) => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16));
    const from = channels(color), to = channels(toward);
    return `#${from.map((value, index) => Math.round(value + (to[index] - value) * amount).toString(16).padStart(2, '0')).join('')}`;
}

const line = <P>(properties: P, coordinates: Coordinate[][]): LineFeature<P> => ({ type: 'Feature', properties, geometry: { type: 'MultiLineString', coordinates } });

/** Whose trips are drawn: a picked van's alone, or with none picked every van's when all trips are asked for, else nobody's. */
const drawn = (routes: RouteInput[], { selectedId, showAll = false }: Options) => {
    const focused = routes.some(route => route.id === selectedId) ? selectedId : null;
    return { focused, shown: (id: string) => focused ? id === focused : showAll };
};

/** The highlighted trip, if it is drawn: a trip that is scrolled past, or of a van whose trips are not on the map, highlights nothing. */
export function shownTrip(routes: RouteInput[], options: Options): TripRef | null {
    const { highlight } = options;
    if (!highlight) return null;
    const route = routes.find(route => route.id === highlight.id && drawn(routes, options).shown(route.id));
    return route?.trips?.includes(highlight.trip) ? highlight : null;
}

/** The last `metres` of a path, ending where the path ends. */
export function pathEnd(path: Coordinate[], metres: number): Coordinate[] {
    const end: Coordinate[] = path.slice(-1);
    let left = metres;
    for (let index = path.length - 2; index >= 0 && left > 0; index--) {
        const from = end[0], to = path[index];
        const length = distance(from, to);
        if (!length) continue;
        const part = Math.min(1, left / length);
        end.unshift([from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part]);
        left -= length;
    }
    return end;
}

/**
 * The route lines to draw. At rest the map shows no routes at all: only a short tail behind each van that is driving.
 * Picking a van shows that van alone: the trip it is on (or last finished) bold, its earlier trips thinner with a dot at
 * each stop, and, when replaying, the rest of its trip (or its next one) ahead. With no van picked, `showAll` draws every
 * van's trips the same way in one quiet colour. A `highlight`ed trip is drawn bold on top of the rest, which fade back.
 */
export function routeLines(routes: RouteInput[], options: Options & { dark: boolean; bright?: boolean }) {
    const { dark, bright = dark } = options;
    // Mixed towards the map rather than see-through, so lines over the same road don't stack into a darker smear.
    const background = mapBackground(dark);
    const { focused, shown } = drawn(routes, options);
    const highlight = shownTrip(routes, options);
    const clear = vanGreen(bright);
    const color = focused ? clear : quietGreen(bright);
    const fade = (color: string) => highlight ? mixColor(color, background, 0.7) : color;
    /** Earlier trips: thin lines under the bold ones. */
    const quiet: LineFeature<Properties>[] = [];
    const latest: LineFeature<Properties>[] = [];
    const ahead: LineFeature<Properties>[] = [];
    /** The highlighted trip, over everything else. */
    const picked: LineFeature<Properties>[] = [];
    /** Where a drawn trip set off: the places the van stood still. */
    const stops: PointFeature<{ color: string }>[] = [];
    /** The road a driving van just drove, which fades out behind it. Not while a van is picked: that van has its whole route, the others nothing. */
    const tails: Feature<{ type: 'LineString'; coordinates: Coordinate[] }, { id: string }>[] = [];
    for (const { id, past, future, trips = [], driving } of routes) {
        const tail = !focused && driving ? pathEnd(past.at(-1) ?? [], TAIL_METRES) : [];
        if (tail.length > 1) tails.push({ type: 'Feature', properties: { id }, geometry: { type: 'LineString', coordinates: tail } });
        if (!shown(id)) continue;
        past.forEach((coordinates, index) => {
            const last = index === past.length - 1;
            const trip = trips[index];
            const isPicked = highlight?.id === id && highlight.trip === trip;
            if (isPicked) picked.push(line({ color: clear, id, trip }, [coordinates]));
            else if (last) latest.push(line({ color: fade(color), id, trip }, [coordinates]));
            else quiet.push(line({ color: fade(focused ? mixColor(color, background, 0.3) : color), id, trip }, [coordinates]));
            stops.push({ type: 'Feature', properties: { color: isPicked ? clear : fade(color) }, geometry: { type: 'Point', coordinates: coordinates[0] } });
        });
        if (future.length) ahead.push(line({ color: fade(color), id }, future.slice(0, 1)));
    }
    return { quiet, latest, ahead, picked, stops, tails, focused: !!focused };
}
