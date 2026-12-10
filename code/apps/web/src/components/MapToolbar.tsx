import type { RefObject } from 'react';
import { AlertCircle, Map as MapIcon, Minus, Plus, RefreshCw, Satellite } from 'lucide-react';
import type { MapRef } from 'react-map-gl/maplibre';
import { MapCompass } from './MapCompass';
import { Card, cn, IconButton, SegmentedControl, Tooltip } from './ui';

interface ViewProps { loading: boolean; error: string; is3D: boolean; aerial: boolean; onToggleAerial: () => void; onRefresh: () => void; onToggleView: () => void }
interface ZoomProps { onZoomIn: () => void; onZoomOut: () => void; map: RefObject<MapRef | null>; mapReady: boolean }

/** All map buttons in one floating bar; used on phones, where there is no menu to hold the view settings. On a phone the
    buttons are 44px with no gaps, so all of them (even with the error button) fit a 360px wide screen. */
export function MapToolbar({ loading, error, is3D, aerial, onToggleAerial, onRefresh, onZoomIn, onZoomOut, onToggleView, map, mapReady, className }: ViewProps & ZoomProps & { className?: string }) {
    return <Card as="nav" aria-label="Map tools" className={cn('max-w-full overflow-x-auto p-1 shadow-md', className)}>
        <div className="flex w-max flex-nowrap items-center gap-0.5 max-md:gap-0">
            <Tooltip label="Refresh data"><IconButton aria-label="Refresh data" size="lg" loading={loading} onClick={onRefresh}><RefreshCw size={19} /></IconButton></Tooltip>
            {error && <Tooltip label={error} className="max-w-60"><IconButton aria-label={`Data error: ${error}. Try again`} tone="red" size="lg" onClick={onRefresh}><AlertCircle size={19} /></IconButton></Tooltip>}
            <span aria-hidden="true" className="mx-[3px] h-6 w-px shrink-0 bg-line max-md:mx-0.5" />
            <Tooltip label="Zoom in"><IconButton aria-label="Zoom in" size="lg" onClick={onZoomIn}><Plus size={19} /></IconButton></Tooltip>
            <Tooltip label="Zoom out"><IconButton aria-label="Zoom out" size="lg" onClick={onZoomOut}><Minus size={19} /></IconButton></Tooltip>
            <MapCompass map={map} mapReady={mapReady} tooltipPosition="top" />
            <Tooltip label={aerial ? 'Show street map' : 'Show aerial photo'}><IconButton aria-label={aerial ? 'Show street map' : 'Show aerial photo'} aria-pressed={aerial} size="lg" onClick={onToggleAerial}>{aerial ? <MapIcon size={19} /> : <Satellite size={19} />}</IconButton></Tooltip>
            <Tooltip label={is3D ? 'Switch to 2D view' : 'Switch to 3D view'}><IconButton aria-label={is3D ? 'Switch to 2D view' : 'Switch to 3D view'} size="lg" onClick={onToggleView}><span className="text-xs font-bold">{is3D ? '2D' : '3D'}</span></IconButton></Tooltip>
        </div>
    </Card>;
}

/** Small zoom and compass stack in the map's corner, for when the view settings live in the menu. */
export function MapZoomControls({ onZoomIn, onZoomOut, map, mapReady }: ZoomProps) {
    return <Card as="nav" aria-label="Zoom" className="flex flex-col p-0.5 shadow-md">
        <Tooltip label="Zoom in" side="left"><IconButton aria-label="Zoom in" size="lg" onClick={onZoomIn}><Plus size={18} /></IconButton></Tooltip>
        <Tooltip label="Zoom out" side="left"><IconButton aria-label="Zoom out" size="lg" onClick={onZoomOut}><Minus size={18} /></IconButton></Tooltip>
        <MapCompass map={map} mapReady={mapReady} tooltipPosition="left" />
    </Card>;
}

/** Street/aerial, 2D/3D and refresh, docked in the left menu under the missing tools. */
export function MapViewSettings({ loading, error, is3D, aerial, onToggleAerial, onRefresh, onToggleView }: ViewProps) {
    return <section className="flex-none border-t border-line pb-0.5 pt-2.5" aria-label="Map view">
        <div className="flex flex-nowrap items-center gap-1.5">
            <SegmentedControl size="xs" className="flex-1" aria-label="Map type" value={aerial ? 'aerial' : 'street'} onChange={value => { if ((value === 'aerial') !== aerial) onToggleAerial(); }}
                data={[{ value: 'street', label: 'Street' }, { value: 'aerial', label: 'Aerial' }]} />
            <SegmentedControl size="xs" aria-label="View" value={is3D ? '3d' : '2d'} onChange={value => { if ((value === '3d') !== is3D) onToggleView(); }}
                data={[{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }]} />
            <Tooltip label={error || 'Refresh data'} className="max-w-60">
                <IconButton aria-label={error ? `Data error: ${error}. Try again` : 'Refresh data'} tone={error ? 'red' : 'gray'} loading={loading} onClick={onRefresh}>
                    {error ? <AlertCircle size={16} /> : <RefreshCw size={16} />}
                </IconButton>
            </Tooltip>
        </div>
        {error && <p className="mt-1 line-clamp-2 text-xs text-red-text">{error}</p>}
    </section>;
}
