import type { ReactNode } from 'react';
import { Marker } from 'react-map-gl/maplibre';
import { TriangleAlert, WifiOff, Wrench } from 'lucide-react';
import { stackOffsets } from '../../lib/markerSpread';
import { vanStateLabel, type VanState } from '../../lib/vanState';
import { cn } from '../ui';
import { useScreenOffsets } from './useSpreadOffsets';

const TAG_HEIGHT = 19;
/** From a van's spot down to its tag: clear of the model at its smallest, and of its real size once zoomed in on it (about 3 m to its edge). */
const TAG_DROP = 19;
const VAN_EDGE_METRES = 3.2;
const pixelsPerMetre = (zoom: number, latitude: number) => (512 * 2 ** zoom) / (40075016.686 * Math.cos(latitude * Math.PI / 180));

const PART = 'flex h-full flex-none items-center gap-[3px] px-[5px] text-[10.5px] font-bold';
// The theme's yellow leans orange, too close to the red end beside it.
const FAULT = 'bg-[#f5b301] text-black';
const ICONS = {
    missing: <Wrench size={10} strokeWidth={2.75} />,
    fault: <TriangleAlert size={11} strokeWidth={2.5} />,
    offline: <WifiOff size={11} strokeWidth={2.5} />
};

/** About how wide a tag is drawn, to tell which tags would cover each other. */
const tagWidth = (name: string, state: VanState) => Math.min(96, name.length * 6.5) + 14 + (state.offline || state.parked ? 14 : 0) + (state.missing ? 26 : 0) + (state.fault ? 22 : 0);

/** The little name plate under a van: plain when all is well, with a coloured end only when someone must act. */
function VanTag({ name, state }: { name: string; state: VanState }) {
    return <div role="img" aria-label={vanStateLabel(name, state)} className="flex items-center overflow-hidden rounded-[5px] border border-line bg-surface text-[11px] font-semibold leading-none shadow-[0_1px_3px_#0006]" style={{ height: TAG_HEIGHT }}>
        <span className={cn('max-w-24 truncate px-1.5 leading-normal', state.offline ? 'text-dimmed' : 'text-strong')}>{name}</span>
        {state.offline ? <span className={cn(PART, 'pl-0 text-dimmed')}>{ICONS.offline}</span> : state.parked && <span className={cn(PART, 'pl-0 text-dimmed')}>P</span>}
        {state.missing > 0 && <span className={cn(PART, 'bg-red text-white')}>{ICONS.missing}{state.missing}</span>}
        {state.fault && <span className={cn(PART, FAULT)}>{ICONS.fault}</span>}
    </div>;
}

interface Tagged { id: string; position: [number, number]; state: VanState }

/**
 * A name tag under every van. Clicks pass through to the map, so a tag never takes a click meant for the van.
 * Tags of vans parked side by side (the depot) are stacked under each other instead of covering one another.
 */
export function VanTags({ vans }: { vans: Tagged[] }) {
    const widths = vans.map(van => tagWidth(van.id, van.state));
    const offsets = useScreenOffsets(vans.map(van => van.position), (points, map) => {
        const drop = Math.max(TAG_DROP, VAN_EDGE_METRES * pixelsPerMetre(map.getZoom(), map.getCenter().lat) + 4);
        return stackOffsets(points.map((point, index) => ({ ...point, width: widths[index] })), TAG_HEIGHT).map(down => [0, Math.round(drop) + down]);
    }, widths.join());
    return <>{vans.map((van, index) => <Marker key={van.id} longitude={van.position[0]} latitude={van.position[1]} anchor="top" offset={offsets[index] ?? [0, TAG_DROP]} style={{ zIndex: 2, pointerEvents: 'none' }}>
        <VanTag name={van.id} state={van.state} />
    </Marker>)}</>;
}

/** What the ends of a van's tag mean; shown under the missing tools list. */
export function VanKey() {
    const item = (mark: ReactNode, markClass: string, label: string) => <span className="flex flex-nowrap items-center gap-1.5 text-xs text-dimmed">
        <span aria-hidden="true" className={cn('grid h-[17px] min-w-[17px] flex-none place-items-center rounded-[4px] px-[3px] text-[10.5px] font-bold', markClass)}>{mark}</span>{label}
    </span>;
    return <div className="grid w-full grid-cols-2 gap-x-3 gap-y-2">
        {item(ICONS.missing, 'bg-red text-white', 'Missing tool')}
        {item(ICONS.fault, FAULT, 'Sensor fault')}
        {item('P', 'border border-line', 'Parked')}
        {item(ICONS.offline, 'border border-line', 'Offline')}
    </div>;
}
