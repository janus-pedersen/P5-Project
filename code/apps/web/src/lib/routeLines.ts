type Coordinate = [number, number];

interface LineFeature<P> { type: 'Feature'; properties: P; geometry: { type: 'MultiLineString'; coordinates: Coordinate[][] } }
export interface RouteInput { id: string; color: string; past: Coordinate[][]; future: Coordinate[][] }

/** `color` blended `amount` of the way towards `toward`; both as #rrggbb. */
export function mixColor(color: string, toward: string, amount: number): string {
    const channels = (hex: string) => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16));
    const from = channels(color), to = channels(toward);
    return `#${from.map((value, index) => Math.round(value + (to[index] - value) * amount).toString(16).padStart(2, '0')).join('')}`;
}

const line = <P>(properties: P, coordinates: Coordinate[][]): LineFeature<P> => ({ type: 'Feature', properties, geometry: { type: 'MultiLineString', coordinates } });

/**
 * The route lines to draw, split so the map stays readable with many trips on the same roads: each van's latest trip
 * bold in its colour, its earlier trips thin and pale beneath (in its own colour when the van is picked), and ahead of it
 * (when replaying) only the rest of the trip it is on, or the next one.
 */
export function routeLines(routes: RouteInput[], { selectedId, dark }: { selectedId?: string | null; dark: boolean }) {
    // Opaque rather than see-through, so trips driven over the same road don't stack into a darker smear.
    const background = dark ? '#17212b' : '#ffffff';
    const earlier: LineFeature<{ color: string; rank: number }>[] = [];
    const latest: LineFeature<{ color: string; rank: number }>[] = [];
    const ahead: LineFeature<{ color: string }>[] = [];
    for (const { id, color, past, future } of routes) {
        const selected = id === selectedId;
        if (past.length > 1) earlier.push(line({ color: selected ? color : mixColor(color, background, dark ? 0.55 : 0.6), rank: selected ? 1 : 0 }, past.slice(0, -1)));
        if (past.length) latest.push(line({ color, rank: selected ? 1 : 0 }, past.slice(-1)));
        if (future.length) ahead.push(line({ color }, future.slice(0, 1)));
    }
    return { earlier, latest, ahead };
}
