import type { ReactNode, RefObject } from 'react';
import { AlertCircle, Crosshair, History, Map as MapIcon, Minus, Plus, RefreshCw, Satellite } from 'lucide-react';
import type { MapRef } from 'react-map-gl/maplibre';
import { MapCompass } from './MapCompass';
import { Card, IconButton, SegmentedControl, Tooltip, type Tone } from './ui';

interface ViewProps {
    loading: boolean; error: string; is3D: boolean; aerial: boolean; rawGps: boolean; onToggleAerial: () => void; onToggleRawGps: () => void; onRefresh: () => void; onToggleView: () => void;
    /** Left out when the map shows a single trip. */
    earlierTrips?: boolean; onToggleEarlierTrips?: () => void;
}
interface ZoomProps { onZoomIn: () => void; onZoomOut: () => void; map: RefObject<MapRef | null>; mapReady: boolean }

interface MapButtonProps {
    label: string;
    /** The tooltip, when it should say something else than `label`. */
    tip?: string;
    side?: 'top' | 'left';
    tone?: Tone; loading?: boolean; pressed?: boolean;
    onClick: () => void;
    children: ReactNode;
}

/** A large icon button with its label in a tooltip. */
function MapButton({ label, tip = label, side, tone, loading, pressed, onClick, children }: MapButtonProps) {
    return <Tooltip label={tip} side={side} className="max-w-60">
        <IconButton aria-label={label} aria-pressed={pressed} size="lg" tone={tone} loading={loading} onClick={onClick}>{children}</IconButton>
    </Tooltip>;
}

/** All map buttons in one floating bar; used on phones, where there is no menu to hold the view settings. On a phone the
    buttons are 44px with no gaps, so all of them (even with the error button) fit a 360px wide screen. */
export function MapToolbar({ loading, error, is3D, aerial, rawGps, earlierTrips, onToggleAerial, onToggleRawGps, onToggleEarlierTrips, onRefresh, onZoomIn, onZoomOut, onToggleView, map, mapReady }: ViewProps & ZoomProps) {
    return <Card as="nav" aria-label="Map tools" className="max-w-full overflow-x-auto p-1 shadow-md">
        <div className="flex w-max flex-nowrap items-center gap-0.5 max-md:gap-0">
            <MapButton label="Refresh data" loading={loading} onClick={onRefresh}><RefreshCw size={19} /></MapButton>
            {error && <MapButton label={`Data error: ${error}. Try again`} tip={error} tone="red" onClick={onRefresh}><AlertCircle size={19} /></MapButton>}
            <span aria-hidden="true" className="mx-[3px] h-6 w-px shrink-0 bg-line max-md:mx-0.5" />
            <MapButton label="Zoom in" onClick={onZoomIn}><Plus size={19} /></MapButton>
            <MapButton label="Zoom out" onClick={onZoomOut}><Minus size={19} /></MapButton>
            <MapCompass map={map} mapReady={mapReady} tooltipPosition="top" />
            <MapButton label={aerial ? 'Show street map' : 'Show aerial photo'} pressed={aerial} onClick={onToggleAerial}>{aerial ? <MapIcon size={19} /> : <Satellite size={19} />}</MapButton>
            <MapButton label={is3D ? 'Switch to 2D view' : 'Switch to 3D view'} onClick={onToggleView}><span className="text-xs font-bold">{is3D ? '2D' : '3D'}</span></MapButton>
            {onToggleEarlierTrips && <MapButton label={earlierTrips ? 'Hide earlier trips' : 'Show earlier trips'} pressed={earlierTrips} onClick={onToggleEarlierTrips}><History size={19} /></MapButton>}
            <MapButton label={rawGps ? 'Hide raw GPS points' : 'Show raw GPS points'} pressed={rawGps} onClick={onToggleRawGps}><Crosshair size={19} /></MapButton>
        </div>
    </Card>;
}

/** Small zoom and compass stack in the map's corner, for when the view settings live in the menu. */
export function MapZoomControls({ onZoomIn, onZoomOut, map, mapReady }: ZoomProps) {
    return <Card as="nav" aria-label="Zoom" className="flex flex-col p-0.5 shadow-md">
        <MapButton label="Zoom in" side="left" onClick={onZoomIn}><Plus size={18} /></MapButton>
        <MapButton label="Zoom out" side="left" onClick={onZoomOut}><Minus size={18} /></MapButton>
        <MapCompass map={map} mapReady={mapReady} tooltipPosition="left" />
    </Card>;
}

/** Street/aerial, 2D/3D and refresh, docked in the left menu under the missing tools. */
export function MapViewSettings({ loading, error, is3D, aerial, rawGps, earlierTrips, onToggleAerial, onToggleRawGps, onToggleEarlierTrips, onRefresh, onToggleView }: ViewProps) {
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
        {onToggleEarlierTrips && <label className="mt-2 flex cursor-pointer select-none items-center gap-2 px-0.5 text-xs text-dimmed hover:text-fg">
            <input type="checkbox" checked={earlierTrips} onChange={onToggleEarlierTrips} className="size-3.5 accent-primary" />
            Show earlier trips
        </label>}
        <label className="mt-1.5 flex cursor-pointer select-none items-center gap-2 px-0.5 text-xs text-dimmed hover:text-fg">
            <input type="checkbox" checked={rawGps} onChange={onToggleRawGps} className="size-3.5 accent-primary" />
            Show raw GPS points
        </label>
        {error && <p className="mt-1 line-clamp-2 text-xs text-red-text">{error}</p>}
    </section>;
}
