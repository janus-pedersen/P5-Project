import { useState } from 'react';
import { useReducedMotion } from '@mantine/hooks';
import { APPEAR_MS, usePresence } from '../hooks/usePresence';
import { Marker } from 'react-map-gl/maplibre';
import { ImageOff } from 'lucide-react';
import { accuracyCircle } from '../lib/accuracyCircle';
import type { ToolEvent } from '../lib/tools';
import { AccuracyOverlay } from './AccuracyOverlay';
import { useSpreadOffsets } from './map/useSpreadOffsets';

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
        const feature = accuracyCircle(event.position, event.accuracy, event.kind === 'REMOVED' ? '#e03131' : '#2c974f');
        return feature ? [feature] : [];
    });
    return <>
        <AccuracyOverlay id="tool-gps-accuracy" features={accuracy} />
        {shown.map(({ item: event, leaving }, index) => {
            const action = event.kind === 'REMOVED' ? 'Removed' : event.kind === 'ADDED' ? 'Added' : 'Detected';
            const tooltipId = `tool-event-${event.id}`;
            return <Marker key={event.id} longitude={event.position[0]} latitude={event.position[1]} anchor="center" offset={offsets[index]} style={{ zIndex: 4 }}>
                <div className={`tool-event-point ${leaving ? 'map-leave' : 'map-appear'}${openEvent === event.id && !leaving ? ' tool-event-point-open' : ''}`} onMouseEnter={() => setHoveredEvent(event.id)} onMouseLeave={() => setHoveredEvent(null)}>
                    <button type="button" className={`tool-event-dot tool-event-dot-${event.kind.toLowerCase()}`} aria-label={`${toolName ?? 'Tool'} ${action.toLowerCase()} · ${event.deviceId}`} aria-expanded={openEvent === event.id} aria-describedby={tooltipId} onFocus={() => setFocusedEvent(event.id)} onBlur={() => setFocusedEvent(null)} onClick={() => setOpenEvent(current => current === event.id ? null : event.id)} />
                    <div id={tooltipId} className="map-callout tool-event-marker" role="tooltip">
                        <span className="tool-event-image" aria-hidden="true"><ImageOff size={16} /></span>
                        <span className="tool-event-label"><span className="tool-event-name">{toolName ?? 'Tool'}</span><span className={`tool-event-action tool-event-action-${event.kind.toLowerCase()}`}>{action} · {event.deviceId}</span><span className="tool-event-time">{new Date(event.timestamp).toLocaleString()}{event.accuracy != null ? ` · GPS ±${Math.round(event.accuracy)} m` : ''}</span></span>
                    </div>
                </div>
            </Marker>;
        })}
    </>;
}
