import { useEffect, useState } from 'react';
import { Marker, useMap } from 'react-map-gl/maplibre';
import { ImageOff } from 'lucide-react';
import { accuracyCircle } from '../lib/accuracyCircle';
import type { ToolEvent } from '../lib/tools';
import { AccuracyOverlay } from './AccuracyOverlay';
import { spreadOffsets } from '../lib/markerSpread';

interface Props { events: ToolEvent[]; time: number; toolName?: string }

/** Screen offsets that keep dots at (nearly) the same spot from covering each other; follows zoom, tilt and turn. */
function useSpreadOffsets(positions: [number, number][]): [number, number][] {
    const { current: map } = useMap();
    const key = JSON.stringify(positions);
    const [offsets, setOffsets] = useState<{ key: string; value: string }>({ key: '', value: '[]' });
    useEffect(() => {
        if (!map) return;
        const coordinates: [number, number][] = JSON.parse(key);
        let frame = 0;
        const update = () => {
            frame = 0;
            const value = JSON.stringify(spreadOffsets(coordinates.map(coordinate => map.project(coordinate))));
            // Only re-render when a dot actually has to move; plain panning keeps the same offsets.
            setOffsets(current => current.key === key && current.value === value ? current : { key, value });
        };
        const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
        update();
        map.on('move', schedule);
        map.on('resize', schedule);
        return () => { map.off('move', schedule); map.off('resize', schedule); cancelAnimationFrame(frame); };
    }, [map, key]);
    return offsets.key === key ? JSON.parse(offsets.value) : positions.map(() => [0, 0]);
}

export function ToolEventMarkers({ events, time, toolName }: Props) {
    const [openEvent, setOpenEvent] = useState<string | null>(null);
    const [hoveredEvent, setHoveredEvent] = useState<string | null>(null);
    const [focusedEvent, setFocusedEvent] = useState<string | null>(null);
    const visible = events.flatMap(event => event.position && event.timestamp <= time ? [{ ...event, position: event.position }] : []);
    const offsets = useSpreadOffsets(visible.map(event => event.position));
    const accuracy = visible.flatMap(event => {
        if (!event.position || event.accuracy == null || ![hoveredEvent, focusedEvent, openEvent].includes(event.id)) return [];
        const feature = accuracyCircle(event.position, event.accuracy, event.kind === 'REMOVED' ? '#e03131' : '#2c974f');
        return feature ? [feature] : [];
    });
    return <>
        <AccuracyOverlay id="tool-gps-accuracy" features={accuracy} />
        {visible.map((event, index) => {
            const action = event.kind === 'REMOVED' ? 'Removed' : event.kind === 'ADDED' ? 'Added' : 'Detected';
            const tooltipId = `tool-event-${event.id}`;
            return <Marker key={event.id} longitude={event.position[0]} latitude={event.position[1]} anchor="center" offset={offsets[index]} style={{ zIndex: 4 }}>
                <div className={`tool-event-point${openEvent === event.id ? ' tool-event-point-open' : ''}`} onMouseEnter={() => setHoveredEvent(event.id)} onMouseLeave={() => setHoveredEvent(null)}>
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
