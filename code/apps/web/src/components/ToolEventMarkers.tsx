import { useState } from 'react';
import { useReducedMotion } from '../hooks/useMediaQuery';
import { APPEAR_MS, usePresence } from '../hooks/usePresence';
import { Marker } from 'react-map-gl/maplibre';
import { ImageOff } from 'lucide-react';
import { accuracyCircle } from '../lib/accuracyCircle';
import { fullWhen } from '../lib/format';
import type { ToolEvent } from '../lib/tools';
import { AccuracyOverlay } from './AccuracyOverlay';
import { useSpreadOffsets } from './map/useSpreadOffsets';
import { cn } from './ui';

interface Props { events: ToolEvent[]; time: number; toolName?: string }

export function ToolEventMarkers({ events, time, toolName }: Props) {
    const [openEvent, setOpenEvent] = useState<string | null>(null);
    const [hoveredEvent, setHoveredEvent] = useState<string | null>(null);
    const [focusedEvent, setFocusedEvent] = useState<string | null>(null);
    const visible = events.flatMap(event => event.position && event.timestamp <= time ? [{ ...event, position: event.position }] : []);
    // Dots pop in as the timeline reaches them and fade out when it moves back past them.
    const shown = usePresence(visible, event => event.id, useReducedMotion() ? 0 : APPEAR_MS);
    const offsets = useSpreadOffsets(shown.map(({ item }) => item.position));
    const accuracy = visible.flatMap(event => {
        if (!event.position || event.accuracy == null || ![hoveredEvent, focusedEvent, openEvent].includes(event.id)) return [];
        // MapLibre paints with plain colours, not CSS variables: the red and green of theme.css.
        const feature = accuracyCircle(event.position, event.accuracy, event.kind === 'REMOVED' ? '#e03131' : '#2c974f');
        return feature ? [feature] : [];
    });
    return <>
        <AccuracyOverlay id="tool-gps-accuracy" features={accuracy} />
        {shown.map(({ item: event, leaving }, index) => {
            const action = event.kind === 'REMOVED' ? 'Removed' : event.kind === 'ADDED' ? 'Added' : 'Detected';
            const tooltipId = `tool-event-${event.id}`;
            return <Marker key={event.id} longitude={event.position[0]} latitude={event.position[1]} anchor="center" offset={offsets[index]} style={{ zIndex: 4 }}>
                <div className={cn('tool-event-point relative grid place-items-center', leaving ? 'map-leave' : 'map-appear', openEvent === event.id && !leaving && 'tool-event-point-open')}
                    onMouseEnter={() => setHoveredEvent(event.id)} onMouseLeave={() => setHoveredEvent(null)}>
                    <button type="button" className={cn('block size-3.5 rounded-full border-2 border-white p-0 shadow-[0_1px_5px_#0008] focus-visible:outline-offset-3', event.kind === 'REMOVED' ? 'bg-red' : 'bg-primary')}
                        aria-label={`${toolName ?? 'Tool'} ${action.toLowerCase()} · ${event.deviceId}`} aria-expanded={openEvent === event.id} aria-describedby={tooltipId}
                        onFocus={() => setFocusedEvent(event.id)} onBlur={() => setFocusedEvent(null)} onClick={() => setOpenEvent(current => current === event.id ? null : event.id)} />
                    <div id={tooltipId} className="map-callout tool-event-marker flex items-center gap-2.5" role="tooltip">
                        <span className="grid size-[34px] flex-none place-items-center rounded bg-hover text-dimmed" aria-hidden="true"><ImageOff size={16} /></span>
                        <span className="flex min-w-0 flex-1 flex-col items-start gap-[3px]">
                            <span className="block max-w-full truncate text-xs font-semibold leading-tight">{toolName ?? 'Tool'}</span>
                            <span className={cn('text-[11px] font-semibold leading-[1.2]', event.kind === 'REMOVED' ? 'text-red-text' : event.kind === 'ADDED' ? 'text-green-text' : 'text-dimmed')}>{action} · {event.deviceId}</span>
                            <span className="text-[10px] leading-[1.2] text-dimmed">{fullWhen(event.timestamp)}{event.accuracy != null ? ` · GPS ±${Math.round(event.accuracy)} m` : ''}</span>
                        </span>
                    </div>
                </div>
            </Marker>;
        })}
    </>;
}
