import { useEffect, useState } from 'react';
import { Marker, useMap } from 'react-map-gl/maplibre';
import { useAppearMs, usePresence } from '../../hooks/usePresence';
import { History, Truck, Wrench } from 'lucide-react';
import { navigate } from '../../router';
import { fullWhen, shortWhen } from '../../lib/format';
import { Button, CloseButton, cn } from '../ui';
import type { LostTool } from './lostTools';
import { useSpreadOffsets } from './useSpreadOffsets';

/** The red pin that marks where a tool was taken out of a van. Also drawn small in the legend. */
export function LostPin({ size = 30 }: { size?: number }) {
    return <span className="relative inline-block flex-none text-white drop-shadow-[0_1px_2px_#0007]" style={{ width: size, height: size * 1.25 }} aria-hidden="true">
        <svg viewBox="0 0 28 35" width="100%" height="100%" className="block"><path className="fill-red stroke-white stroke-2" d="M14 34s12.5-11.6 12.5-20.5a12.5 12.5 0 0 0-25 0C1.5 22.4 14 34 14 34Z" /></svg>
        <Wrench size={size * 0.45} strokeWidth={2.5} className="absolute left-1/2 top-[38.5%] -translate-x-1/2 -translate-y-1/2" />
    </span>;
}

// Zoomed out further than this (whole towns or the country), pins are drawn smaller so they don't bury the vans.
const SMALL_PIN_ZOOM = 9;

/** Whether the map is zoomed out past SMALL_PIN_ZOOM; only re-renders when that changes, not on every zoom step. */
function useZoomedOut() {
    const { current: map } = useMap();
    const [zoomedOut, setZoomedOut] = useState(() => !!map && map.getZoom() < SMALL_PIN_ZOOM);
    useEffect(() => {
        if (!map) return;
        const update = () => setZoomedOut(map.getZoom() < SMALL_PIN_ZOOM);
        update();
        map.on('zoom', update);
        return () => { map.off('zoom', update); };
    }, [map]);
    return zoomedOut;
}

/**
 * `focusedId` is the tool whose history the map already shows, so its pin has no History button. Pins stand exactly on
 * the spot the tool was taken out, even when a van is parked there, so they never point at the wrong place.
 */
interface Props { tools: LostTool[]; openId: string | null; onOpen: (id: string | null) => void; focusedId?: string }

export function LostToolMarkers({ tools, openId, onOpen, focusedId }: Props) {
    const [hovered, setHovered] = useState<string | null>(null);
    const size = useZoomedOut() ? 24 : 30;
    // Pins drop in when a tool goes missing (or the timeline reaches it) and fade out when it is found again.
    const shown = usePresence(tools, tool => tool.id, useAppearMs());
    // Only pins that would cover each other are pulled apart, so each stays clickable.
    const offsets = useSpreadOffsets(shown.map(({ item }) => item.position), size + 2);
    return <>{shown.map(({ item: tool, leaving }, index) => {
        const open = openId === tool.id && !leaving;
        const calloutId = `lost-tool-${tool.id}`;
        return <Marker key={tool.id} longitude={tool.position[0]} latitude={tool.position[1]} anchor="bottom" offset={offsets[index]}
            style={{ zIndex: open ? 6 : hovered === tool.id ? 5 : 4 }}>
            {/* Pins stand on their point, so they grow up from it. */}
            <div className={cn('lost-tool relative grid origin-bottom justify-items-center', leaving ? 'map-leave' : 'map-appear', open && 'lost-tool-open')} onMouseEnter={() => setHovered(tool.id)} onMouseLeave={() => setHovered(null)}>
                <button type="button" aria-label={`${tool.name}, missing. Taken out of ${tool.vanId}, ${shortWhen(tool.at)}`} aria-expanded={open} aria-controls={calloutId} onClick={() => onOpen(open ? null : tool.id)}
                    className={cn('block origin-bottom border-0 bg-transparent p-0 leading-[0] transition-transform duration-[120ms] hover:scale-115 focus-visible:rounded-full motion-reduce:transition-none', open && 'scale-115')}>
                    <LostPin size={size} />
                </button>
                <div className="lost-tool-callout-wrap">
                    <div id={calloutId} className="map-callout pointer-events-auto flex min-w-[190px] max-w-[250px] flex-col gap-0.5" role="group" aria-label={`${tool.name}, missing`}>
                        <div className="flex items-start justify-between gap-1">
                            <span className="text-[13px] font-semibold leading-[1.3] wrap-anywhere">{tool.name}</span>
                            {open && <CloseButton size="sm" onClick={() => onOpen(null)} className="-mr-1" />}
                        </div>
                        {/* The red pin already says it is missing: the van it was taken out of and when, as in the missing tools list. */}
                        <span className="text-xs leading-[1.3] text-dimmed" title={`Taken out of ${tool.vanId} · ${fullWhen(tool.at)}${tool.approximate ? ' · The reading had no position, so this is where the van was' : ''}`}>{tool.vanId} · {shortWhen(tool.at)}{tool.approximate && ' · about here'}</span>
                        <div className="mt-1.5 flex flex-wrap gap-1">
                            <Button size="tiny" variant="light" leftSection={<Truck size={13} />} onClick={() => navigate({ page: 'van', vanId: tool.vanId })}>Inventory</Button>
                            {focusedId !== tool.id && <Button size="tiny" variant="subtle" tone="gray" leftSection={<History size={13} />}
                                onClick={() => navigate({ page: 'map', focus: { kind: 'tool', id: tool.id } })}>History</Button>}
                        </div>
                    </div>
                </div>
            </div>
        </Marker>;
    })}</>;
}
