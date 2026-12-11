import { Layer, Source } from 'react-map-gl/maplibre';
import type { ExpressionSpecification } from 'maplibre-gl';
import type { Device } from '../../lib/devices';
import { RAW_GPS_COLORS, RAW_GPS_LABELS, rawGpsFeatures, type RawGpsOffset } from '../../lib/rawGps';
import { RAW_GPS_ARROW } from '../../lib/mapIcons';
import { Card, cn } from '../ui';

const OFFSETS = Object.keys(RAW_GPS_COLORS) as RawGpsOffset[];
const COLOR: ExpressionSpecification = ['match', ['get', 'offset'], 'near', RAW_GPS_COLORS.near, 'mid', RAW_GPS_COLORS.mid, 'far', RAW_GPS_COLORS.far, RAW_GPS_COLORS.off];

/** Every GPS fix where the receiver put it, pointing the way the van was going, coloured by how far it is from the road-matched route, with a line to where it was matched. */
export function RawGpsOverlay({ devices, time, dark }: { devices: Device[]; time: number; dark: boolean }) {
    const { points, lines } = rawGpsFeatures(devices, time);
    return <>
        <Source id="raw-gps-lines" type="geojson" data={{ type: 'FeatureCollection', features: lines }}>
            <Layer id="raw-gps-lines" type="line" paint={{ 'line-color': COLOR, 'line-width': 2, 'line-opacity': 0.9 }} layout={{ 'line-cap': 'round' }} />
        </Source>
        <Source id="raw-gps-points" type="geojson" data={{ type: 'FeatureCollection', features: points }}>
            {/* Fixes without a known direction are plain dots; the rest are dots with an arrowhead turned to the heading. */}
            <Layer id="raw-gps-points" type="circle" filter={['!', ['has', 'heading']]} paint={{
                'circle-color': COLOR,
                // Small dots when zoomed out, where thousands of fixes overlap; full size at street level.
                'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 2, 15, 4, 18, 6],
                'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 10, 0.5, 15, 1.5],
                'circle-stroke-color': dark ? '#17212b' : '#ffffff'
            }} />
            <Layer id="raw-gps-arrows" type="symbol" filter={['has', 'heading']} layout={{
                'icon-image': ['concat', RAW_GPS_ARROW, ['get', 'offset'], dark ? '-dark' : '-light'],
                'icon-rotate': ['get', 'heading'],
                'icon-rotation-alignment': 'map', 'icon-pitch-alignment': 'map',
                'icon-allow-overlap': true, 'icon-ignore-placement': true,
                'icon-size': ['interpolate', ['linear'], ['zoom'], 10, 0.45, 15, 0.9, 18, 1.3]
            }} />
        </Source>
    </>;
}

/** What the raw GPS dot colours mean. */
export function RawGpsKey({ className }: { className?: string }) {
    return <Card role="group" aria-label="Raw GPS key" className={cn('flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1.5 shadow-md', className)}>
        {OFFSETS.map(offset => <span key={offset} className="flex flex-nowrap items-center gap-1.5">
            <span aria-hidden="true" className="size-2.5 flex-none rounded-full ring-[1.5px] ring-surface" style={{ background: RAW_GPS_COLORS[offset] }} />
            <span className="whitespace-nowrap text-xs text-dimmed">{RAW_GPS_LABELS[offset]}</span>
        </span>)}
    </Card>;
}
