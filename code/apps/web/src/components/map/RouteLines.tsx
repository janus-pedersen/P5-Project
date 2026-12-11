import { Layer, Source } from 'react-map-gl/maplibre';
import type { ExpressionSpecification } from 'maplibre-gl';
import { routeLines, type RouteInput } from '../../lib/routeLines';

const ROUND = { 'line-cap': 'round', 'line-join': 'round' } as const;
/** Thinner lines when zoomed out, where a whole region's roads share a few pixels. */
const width = (zoomedOut: number, street: number): ExpressionSpecification => ['interpolate', ['linear'], ['zoom'], 10, zoomedOut, 16, street];

/** Where the vans drove: the latest trip of each bold, earlier ones faint, and the way ahead dashed while replaying. */
export function RouteLines({ routes, selectedId, dark }: { routes: RouteInput[]; selectedId?: string | null; dark: boolean }) {
    const { earlier, latest, ahead } = routeLines(routes, { selectedId, dark });
    // Always mounted, in this order, so earlier trips stay under the latest ones whatever loads first.
    return <>
        <Source id="routes-earlier" type="geojson" data={{ type: 'FeatureCollection', features: earlier }}>
            <Layer id="routes-earlier" type="line" layout={{ ...ROUND, 'line-sort-key': ['get', 'rank'] }} paint={{ 'line-color': ['get', 'color'], 'line-width': width(1.5, 3) }} />
        </Source>
        <Source id="routes-ahead" type="geojson" data={{ type: 'FeatureCollection', features: ahead }}>
            <Layer id="routes-ahead" type="line" layout={ROUND} paint={{ 'line-color': ['get', 'color'], 'line-width': width(2.5, 4), 'line-opacity': 0.7, 'line-dasharray': [2, 2] }} />
        </Source>
        <Source id="routes-latest" type="geojson" data={{ type: 'FeatureCollection', features: latest }}>
            <Layer id="routes-latest-casing" type="line" layout={{ ...ROUND, 'line-sort-key': ['get', 'rank'] }} paint={{ 'line-color': dark ? '#17212b' : '#ffffff', 'line-width': width(5, 8), 'line-opacity': 0.9 }} />
            <Layer id="routes-latest" type="line" layout={{ ...ROUND, 'line-sort-key': ['get', 'rank'] }} paint={{ 'line-color': ['get', 'color'], 'line-width': width(3, 5) }} />
        </Source>
    </>;
}
