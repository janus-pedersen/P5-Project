import { Layer, Source } from 'react-map-gl/maplibre';
import type { AccuracyFeature } from '../lib/accuracyCircle';

export function AccuracyOverlay({ id, features }: { id: string; features: AccuracyFeature[] }) {
    return <Source id={id} type="geojson" data={{ type: 'FeatureCollection', features }}>
        <Layer id={`${id}-fill`} type="fill" paint={{ 'fill-color': ['get', 'color'], 'fill-opacity': 0.18 }} />
        <Layer id={`${id}-outline`} type="line" paint={{ 'line-color': ['get', 'color'], 'line-opacity': 0.65, 'line-width': 1.5 }} />
    </Source>;
}
