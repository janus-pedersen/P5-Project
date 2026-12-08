import { useState } from 'react';
import { Marker } from 'react-map-gl/maplibre';
import { Button, CloseButton } from '@mantine/core';
import { useReducedMotion } from '@mantine/hooks';
import { APPEAR_MS, usePresence } from '../../hooks/usePresence';
import { History, Truck, Wrench } from 'lucide-react';
import { navigate } from '../../router';
import { fullWhen, shortWhen } from '../../lib/format';
import type { LostTool } from './lostTools';
import { useSpreadOffsets } from './useSpreadOffsets';

/** The red pin that marks where a tool was taken out of a van. Also drawn small in the legend. */
export function LostPin({ size = 30 }: { size?: number }) {
    return <span className="lost-pin" style={{ width: size, height: size * 1.25 }} aria-hidden="true">
        <svg viewBox="0 0 28 35" width="100%" height="100%"><path d="M14 34s12.5-11.6 12.5-20.5a12.5 12.5 0 0 0-25 0C1.5 22.4 14 34 14 34Z" /></svg>
        <Wrench size={size * 0.45} strokeWidth={2.5} />
    </span>;
}

/** `focusedId` is the tool whose history the map already shows, so its pin has no History button. */
interface Props { tools: LostTool[]; openId: string | null; onOpen: (id: string | null) => void; focusedId?: string }

export function LostToolMarkers({ tools, openId, onOpen, focusedId }: Props) {
    const [hovered, setHovered] = useState<string | null>(null);
    // Pins drop in when a tool goes missing (or the timeline reaches it) and fade out when it is found again.
    const shown = usePresence(tools, tool => tool.id, useReducedMotion() ? 0 : APPEAR_MS);
    // Pins are about 30 px wide, so pull apart any that would overlap.
    const offsets = useSpreadOffsets(shown.map(({ item }) => item.position), 32);
    return <>{shown.map(({ item: tool, leaving }, index) => {
        const open = openId === tool.id && !leaving;
        const calloutId = `lost-tool-${tool.id}`;
        return <Marker key={tool.id} longitude={tool.position[0]} latitude={tool.position[1]} anchor="bottom" offset={offsets[index]}
            style={{ zIndex: open ? 6 : hovered === tool.id ? 5 : 4 }}>
            <div className={`lost-tool ${leaving ? 'map-leave' : 'map-appear'}${open ? ' lost-tool-open' : ''}`} onMouseEnter={() => setHovered(tool.id)} onMouseLeave={() => setHovered(null)}>
                <button type="button" className="lost-tool-pin" aria-label={`${tool.name}, missing. Taken out of ${tool.vanId}, ${shortWhen(tool.at)}`}
                    aria-expanded={open} aria-controls={calloutId} onClick={() => onOpen(open ? null : tool.id)}>
                    <LostPin />
                </button>
                <div className="lost-tool-callout-wrap">
                    <div id={calloutId} className="map-callout lost-tool-callout" role="group" aria-label={`${tool.name}, missing`}>
                        <div className="lost-tool-callout-head">
                            <span className="lost-tool-name">{tool.name}</span>
                            {open && <CloseButton size="sm" aria-label="Close" onClick={() => onOpen(null)} />}
                        </div>
                        <span className="lost-tool-van">Taken out of {tool.vanId}</span>
                        <span className="lost-tool-time" title={fullWhen(tool.at)}>{shortWhen(tool.at)}</span>
                        <div className="lost-tool-actions">
                            <Button size="compact-xs" variant="light" leftSection={<Truck size={13} />} onClick={() => navigate({ page: 'van', vanId: tool.vanId })}>Van inventory</Button>
                            {focusedId !== tool.id && <Button size="compact-xs" variant="subtle" color="gray" leftSection={<History size={13} />}
                                onClick={() => navigate({ page: 'map', focus: { kind: 'tool', id: tool.id } })}>History</Button>}
                        </div>
                    </div>
                </div>
            </div>
        </Marker>;
    })}</>;
}
