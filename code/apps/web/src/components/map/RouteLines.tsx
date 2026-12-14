import { Layer, Source } from 'react-map-gl/maplibre';
import type { ExpressionSpecification } from 'maplibre-gl';
import { mapBackground, routeLines, vanGreen, type RouteInput, type TripRef } from '../../lib/routeLines';

const ROUND = { 'line-cap': 'round', 'line-join': 'round' } as const;
/** Thinner lines when zoomed out, where a whole region's roads share a few pixels. */
const width = (zoomedOut: number, street: number): ExpressionSpecification => ['interpolate', ['linear'], ['zoom'], 10, zoomedOut, 16, street];
/** Wide see-through copies of the trip lines, so a thin line is easy to hit with a click. */
export const TRIP_HIT_LAYERS = ['routes-quiet-hit', 'routes-latest-hit', 'routes-picked-hit'];
const HIT_PAINT = { 'line-color': '#000000', 'line-opacity': 0, 'line-width': 18 };
/** `color` at `opacity`, as MapLibre wants it inside a gradient. */
const alpha = (color: string, opacity: number) => `rgba(${[1, 3, 5].map(at => parseInt(color.slice(at, at + 2), 16)).join(',')},${opacity})`;
/** Fades from nothing at the far end of a tail to `color` at the van. */
const fadeIn = (color: string, opacity: number): ExpressionSpecification => ['interpolate', ['linear'], ['line-progress'], 0, alpha(color, 0), 1, alpha(color, opacity)];

/**
 * Where the vans drove. At rest only a short fading tail behind each driving van; a picked van's whole route in clear green,
 * earlier trips thinner; every van's trips in one quiet green when asked for; the way ahead dashed while replaying.
 * A clicked trip stands out. On the aerial photo the lines take their brighter colours and the tail gets an outline.
 */
export function RouteLines({ routes, selectedId, showAll, highlight, dark, aerial }: { routes: RouteInput[]; selectedId?: string | null; showAll: boolean; highlight?: TripRef | null; dark: boolean; aerial: boolean }) {
    const bright = dark || aerial;
    const { quiet, latest, ahead, picked, stops, tails, focused } = routeLines(routes, { selectedId, showAll, highlight, dark, bright });
    const background = mapBackground(dark);
    // Always mounted, in this order, so the thin lines stay under the bold ones whatever loads first.
    return <>
        <Source id="routes-quiet" type="geojson" data={{ type: 'FeatureCollection', features: quiet }}>
            <Layer id="routes-quiet" type="line" layout={ROUND} paint={{ 'line-color': ['get', 'color'], 'line-width': width(2, 3.5) }} />
            <Layer id="routes-quiet-hit" type="line" layout={ROUND} paint={HIT_PAINT} />
        </Source>
        <Source id="routes-ahead" type="geojson" data={{ type: 'FeatureCollection', features: ahead }}>
            <Layer id="routes-ahead" type="line" layout={ROUND} paint={{ 'line-color': ['get', 'color'], 'line-width': width(2.5, 4), 'line-opacity': 0.7, 'line-dasharray': [2, 2] }} />
        </Source>
        {/* `lineMetrics` lets the line fade along its length. */}
        <Source id="routes-tails" type="geojson" lineMetrics data={{ type: 'FeatureCollection', features: tails }}>
            <Layer id="routes-tails-casing" type="line" layout={{ 'line-join': 'round' }} paint={{ 'line-width': 8, 'line-gradient': fadeIn(background, aerial ? 0.8 : 0) }} />
            <Layer id="routes-tails" type="line" layout={{ 'line-join': 'round' }} paint={{ 'line-width': 5, 'line-gradient': fadeIn(dark ? '#86be9a' : vanGreen(bright), 0.95) }} />
        </Source>
        <Source id="routes-latest" type="geojson" data={{ type: 'FeatureCollection', features: latest }}>
            {/* One outline under all bold lines, so two vans on the same road read as one clean line rather than a braid. With all vans' trips shown they are thinner, to stay quiet. */}
            <Layer id="routes-latest-casing" type="line" layout={ROUND} paint={{ 'line-color': background, 'line-width': focused ? width(5.5, 9) : width(4.5, 7), 'line-opacity': 0.9 }} />
            <Layer id="routes-latest" type="line" layout={ROUND} paint={{ 'line-color': ['get', 'color'], 'line-width': focused ? width(3.5, 5.5) : width(2.5, 4) }} />
            <Layer id="routes-latest-hit" type="line" layout={ROUND} paint={HIT_PAINT} />
        </Source>
        <Source id="routes-picked" type="geojson" data={{ type: 'FeatureCollection', features: picked }}>
            {/* A clicked trip: a little bolder than the current ones, with its own outline, over everything else. */}
            <Layer id="routes-picked-casing" type="line" layout={ROUND} paint={{ 'line-color': background, 'line-width': width(7, 11) }} />
            <Layer id="routes-picked" type="line" layout={ROUND} paint={{ 'line-color': ['get', 'color'], 'line-width': width(4.5, 7) }} />
            <Layer id="routes-picked-hit" type="line" layout={ROUND} paint={HIT_PAINT} />
        </Source>
        <Source id="routes-stops" type="geojson" data={{ type: 'FeatureCollection', features: stops }}>
            <Layer id="routes-stops" type="circle" minzoom={11} paint={{ 'circle-radius': focused ? width(3, 5) : width(2, 4), 'circle-color': background, 'circle-stroke-color': ['get', 'color'], 'circle-stroke-width': focused ? width(2, 2.5) : width(1.5, 2) }} />
        </Source>
    </>;
}
