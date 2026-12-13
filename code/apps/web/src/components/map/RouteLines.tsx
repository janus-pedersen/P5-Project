import { Layer, Source } from 'react-map-gl/maplibre';
import type { ExpressionSpecification } from 'maplibre-gl';
import { routeLines, type RouteInput, type TripRef } from '../../lib/routeLines';

const ROUND = { 'line-cap': 'round', 'line-join': 'round' } as const;
/** Thinner lines when zoomed out, where a whole region's roads share a few pixels. */
const width = (zoomedOut: number, street: number): ExpressionSpecification => ['interpolate', ['linear'], ['zoom'], 10, zoomedOut, 16, street];
/** Wide see-through copies of the trip lines, so a thin line is easy to hit with a click. */
export const TRIP_HIT_LAYERS = ['routes-quiet-hit', 'routes-latest-hit', 'routes-picked-hit'];
const HIT_PAINT = { 'line-color': '#000000', 'line-opacity': 0, 'line-width': 18 };

/** Where the vans drove: one bold trip per van, earlier trips thinner when asked for, and the way ahead dashed while replaying. A clicked trip stands out. */
export function RouteLines({ routes, selectedId, showEarlier, highlight, dark }: { routes: RouteInput[]; selectedId?: string | null; showEarlier: boolean; highlight?: TripRef | null; dark: boolean }) {
    const { quiet, latest, ahead, picked, stops } = routeLines(routes, { selectedId, showEarlier, highlight, dark });
    const background = dark ? '#17212b' : '#ffffff';
    // Always mounted, in this order, so the thin lines stay under the bold ones whatever loads first.
    return <>
        <Source id="routes-quiet" type="geojson" data={{ type: 'FeatureCollection', features: quiet }}>
            <Layer id="routes-quiet" type="line" layout={ROUND} paint={{ 'line-color': ['get', 'color'], 'line-width': width(2, 3.5) }} />
            <Layer id="routes-quiet-hit" type="line" layout={ROUND} paint={HIT_PAINT} />
        </Source>
        <Source id="routes-ahead" type="geojson" data={{ type: 'FeatureCollection', features: ahead }}>
            <Layer id="routes-ahead" type="line" layout={ROUND} paint={{ 'line-color': ['get', 'color'], 'line-width': width(2.5, 4), 'line-opacity': 0.7, 'line-dasharray': [2, 2] }} />
        </Source>
        <Source id="routes-latest" type="geojson" data={{ type: 'FeatureCollection', features: latest }}>
            {/* One outline under all bold lines, so two vans on the same road read as one clean line rather than a braid. */}
            <Layer id="routes-latest-casing" type="line" layout={ROUND} paint={{ 'line-color': background, 'line-width': width(5.5, 9), 'line-opacity': 0.9 }} />
            <Layer id="routes-latest" type="line" layout={ROUND} paint={{ 'line-color': ['get', 'color'], 'line-width': width(3.5, 5.5) }} />
            <Layer id="routes-latest-hit" type="line" layout={ROUND} paint={HIT_PAINT} />
        </Source>
        <Source id="routes-picked" type="geojson" data={{ type: 'FeatureCollection', features: picked }}>
            {/* A clicked trip: a little bolder than the current ones, with its own outline, over everything else. */}
            <Layer id="routes-picked-casing" type="line" layout={ROUND} paint={{ 'line-color': background, 'line-width': width(7, 11) }} />
            <Layer id="routes-picked" type="line" layout={ROUND} paint={{ 'line-color': ['get', 'color'], 'line-width': width(4.5, 7) }} />
            <Layer id="routes-picked-hit" type="line" layout={ROUND} paint={HIT_PAINT} />
        </Source>
        <Source id="routes-stops" type="geojson" data={{ type: 'FeatureCollection', features: stops }}>
            <Layer id="routes-stops" type="circle" minzoom={11} paint={{ 'circle-radius': width(3, 5), 'circle-color': background, 'circle-stroke-color': ['get', 'color'], 'circle-stroke-width': width(2, 2.5) }} />
        </Source>
    </>;
}
