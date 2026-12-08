import { memo, useEffect, useRef } from 'react';
import { useMap, type MapLayerMouseEvent } from 'react-map-gl/maplibre';
import { MapLibreOverlay } from '@deck.gl/maplibre';
import { ScenegraphLayer } from '@deck.gl/mesh-layers';
import { AmbientLight, DirectionalLight, LightingEffect } from '@deck.gl/core';
import { presenceAmount, presenceProgress, type Presence } from '../hooks/usePresence';

export interface Van {
    id: string;
    position: [number, number];
    heading: number;
}

interface Props { vans: Presence<Van>[]; appearMs: number; onHover: (id: string | null) => void; onSelect: (van: Van) => void; onDoubleClick: (van: Van) => void }

// Grows a touch past full size before settling, so a van arriving reads as a small pop rather than a fade.
const easeOutBack = (t: number) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2;

export const VanMarkers = memo(function VanMarkers({ vans, appearMs, onHover, onSelect, onDoubleClick }: Props) {
    const { current: map } = useMap();
    const overlay = useRef<MapLibreOverlay | null>(null);
    useEffect(() => {
        if (!map) return;
        const control = new MapLibreOverlay({
            effects: [
                new LightingEffect({
                    ambient: new AmbientLight({ intensity: 2 }),
                    key: new DirectionalLight({ intensity: 1, direction: [-1, 3, -1] }),
                    fill: new DirectionalLight({ intensity: 0.9, direction: [1, -8, -2.5] })
                })
            ],
            layers: []
        });
        overlay.current = control;
        map.addControl(control);
        return () => {
            overlay.current = null;
            map.removeControl(control);
        };
    }, [map]);
    useEffect(() => {
        if (!map) return;
        let frame = 0;
        const update = () => {
            frame = 0;
            const now = performance.now();
            // While a van is appearing or leaving, redraw every frame until it has settled.
            if (vans.some(van => presenceProgress(van, now, appearMs) < 1)) frame = requestAnimationFrame(update);
            const scale = (van: Presence<Van>) => {
                const t = presenceProgress(van, now, appearMs);
                const size = van.leaving ? (1 - t) ** 2 : easeOutBack(t);
                return [size, size, size] as [number, number, number];
            };
            // Scenegraph pixel limits apply per model unit (one metre here).
            // Never cap below the projected physical size, even at high zoom.
            const pixelsPerMetre = vans.reduce((max, { item: van }) => {
                const latitude = (Math.min(85, Math.abs(van.position[1])) * Math.PI) / 180;
                return Math.max(
                    max,
                    (512 * 2 ** map.getZoom()) / (40075016.686 * Math.cos(latitude))
                );
            }, 0);
            overlay.current?.setProps({
                layers: [
                    new ScenegraphLayer<Presence<Van>>({
                        id: 'vans',
                        data: vans,
                        scenegraph: '/models/delivery.glb',
                        getPosition: d => d.item.position,
                        getOrientation: d => [0, 180 - d.item.heading, 90],
                        // Even at its smallest a van is drawn a few pixels wide, so it also fades in and out.
                        getScale: scale,
                        getColor: d => [255, 255, 255, Math.round(255 * presenceAmount(d, now, appearMs))],
                        updateTriggers: { getScale: now, getColor: now },
                        sizeMinPixels: 6,
                        sizeMaxPixels: Math.max(10, pixelsPerMetre),
                        pickable: true,
                        onHover: info => onHover(info.object && !info.object.leaving ? info.object.id : null),
                        onClick: info => { if (info.object && !info.object.leaving) onSelect(info.object.item); },
                        _lighting: 'pbr'
                    })
                ]
            });
        };
        update();
        map.on('zoom', update);
        return () => {
            map.off('zoom', update);
            cancelAnimationFrame(frame);
        };
    }, [map, vans, appearMs, onHover, onSelect]);
    // Double-clicking a van zooms in on it, instead of the map's usual zoom towards the pointer.
    useEffect(() => {
        if (!map) return;
        const handle = (event: MapLayerMouseEvent) => {
            const entry = overlay.current?.pickObject({ x: event.point.x, y: event.point.y, radius: 4 })?.object as Presence<Van> | undefined;
            if (!entry || entry.leaving) return;
            event.preventDefault();
            onDoubleClick(entry.item);
        };
        map.on('dblclick', handle);
        return () => {
            map.off('dblclick', handle);
        };
    }, [map, onDoubleClick]);
    return null;
}, (previous, next) => previous.onHover === next.onHover && previous.onSelect === next.onSelect && previous.onDoubleClick === next.onDoubleClick && previous.appearMs === next.appearMs && previous.vans.length === next.vans.length && previous.vans.every((entry, index) => {
    const other = next.vans[index];
    const [van, otherVan] = [entry.item, other.item];
    return entry.id === other.id && entry.leaving === other.leaving && entry.since === other.since && van.heading === otherVan.heading && van.position[0] === otherVan.position[0] && van.position[1] === otherVan.position[1];
}));
