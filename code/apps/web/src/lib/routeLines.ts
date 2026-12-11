type Coordinate = [number, number];

interface Feature<G, P> { type: 'Feature'; properties: P; geometry: G }
type LineFeature<P> = Feature<{ type: 'MultiLineString'; coordinates: Coordinate[][] }, P>;
type PointFeature<P> = Feature<{ type: 'Point'; coordinates: Coordinate }, P>;
export interface RouteInput { id: string; color: string; past: Coordinate[][]; future: Coordinate[][] }

/** `color` blended `amount` of the way towards `toward`; both as #rrggbb. */
export function mixColor(color: string, toward: string, amount: number): string {
    const channels = (hex: string) => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16));
    const from = channels(color), to = channels(toward);
    return `#${from.map((value, index) => Math.round(value + (to[index] - value) * amount).toString(16).padStart(2, '0')).join('')}`;
}

const line = <P>(properties: P, coordinates: Coordinate[][]): LineFeature<P> => ({ type: 'Feature', properties, geometry: { type: 'MultiLineString', coordinates } });

/**
 * The route lines to draw. The map shows one trip per van: the one it is on, or last finished. Its earlier trips are left
 * out, so repeat drives on the same roads don't pile up, until you pick the van (or ask for every van's with
 * `showEarlier`): then they are drawn thinner, with a dot at each stop. A picked van is shown alone: the other vans keep their marker but lose their line.
 * Ahead of a van (when replaying) only the rest of its trip, or its next one, is drawn.
 */
export function routeLines(routes: RouteInput[], { selectedId, showEarlier = false, dark }: { selectedId?: string | null; showEarlier?: boolean; dark: boolean }) {
    // Mixed towards the map rather than see-through, so lines over the same road don't stack into a darker smear.
    const background = dark ? '#17212b' : '#ffffff';
    const focused = routes.some(route => route.id === selectedId) ? selectedId : null;
    /** Earlier trips: thin lines under the bold ones. */
    const quiet: LineFeature<{ color: string }>[] = [];
    const latest: LineFeature<{ color: string }>[] = [];
    const ahead: LineFeature<{ color: string }>[] = [];
    /** Where a drawn trip set off: the places the van stood still. */
    const stops: PointFeature<{ color: string }>[] = [];
    for (const { id, color, past, future } of routes) {
        if (focused && id !== focused) continue;
        const withEarlier = id === focused || showEarlier;
        if (withEarlier && past.length > 1) quiet.push(line({ color: mixColor(color, background, 0.3) }, past.slice(0, -1)));
        if (past.length) latest.push(line({ color }, past.slice(-1)));
        if (future.length) ahead.push(line({ color }, future.slice(0, 1)));
        for (const trip of withEarlier ? past : past.slice(-1)) stops.push({ type: 'Feature', properties: { color }, geometry: { type: 'Point', coordinates: trip[0] } });
    }
    return { quiet, latest, ahead, stops };
}
