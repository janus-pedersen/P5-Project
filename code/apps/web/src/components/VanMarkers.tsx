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
    /** Not heard from for a while: drawn as a grey model. */
    offline?: boolean;
}

interface Props { vans: Presence<Van>[]; appearMs: number; onHover: (id: string | null) => void; onSelect: (van: Van) => void; onDoubleClick: (van: Van) => void }

// Grows a touch past full size before settling, so a van arriving reads as a small pop rather than a fade.
const easeOutBack = (t: number) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2;
// A second click this soon after clicking a van counts as double-clicking that van.
const DOUBLE_CLICK_MS = 500;
// deck.gl draws a globe map as a globe only up to this zoom, and flat (Web Mercator) above it (see GlobeView).
const GLOBE_MAX_ZOOM = 12;
// Every van is the same green model; an offline one is the same model with a grey box (its own texture, as tinting the green one looks muddy).
const MODEL = '/models/delivery.glb';
const OFFLINE_MODEL = '/models/delivery-offline.glb';

export const VanMarkers = memo(function VanMarkers({ vans, appearMs, onHover, onSelect, onDoubleClick }: Props) {
    const { current: map } = useMap();
    const overlay = useRef<MapLibreOverlay | null>(null);
    const latest = useRef(vans);
    latest.current = vans;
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
            const canvas = control.getCanvas();
            map.removeControl(control);
            // deck.gl leaves its drawing context open. A browser allows only about 16 and then closes the oldest, which is
            // the map itself, so without this the site went blank after opening the map that many times.
            canvas?.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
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
            // On the globe, deck.gl lays a model's east/north axes onto the surface pointing west/south,
            // turning it half way round, so zoomed out the van faced backwards. Turn it back.
            const globe = map.getMap().getProjection()?.type === 'globe' && map.getZoom() <= GLOBE_MAX_ZOOM;
            const turn = globe ? 180 : 0;
            const layer = (id: string, scenegraph: string, data: Presence<Van>[]) => new ScenegraphLayer<Presence<Van>>({
                id,
                data,
                scenegraph,
                getPosition: d => d.item.position,
                getOrientation: d => [0, 180 + turn - d.item.heading, 90],
                // Even at its smallest a van is drawn a few pixels wide, so it also fades in and out.
                getScale: scale,
                getColor: d => [255, 255, 255, Math.round(255 * presenceAmount(d, now, appearMs))],
                updateTriggers: { getScale: now, getColor: now, getOrientation: turn },
                sizeMinPixels: 6,
                sizeMaxPixels: Math.max(10, pixelsPerMetre),
                pickable: true,
                _lighting: 'pbr'
            });
            const offline = vans.filter(van => van.item.offline);
            overlay.current?.setProps({
                // The grey model is only fetched once a van is offline.
                layers: [layer('vans', MODEL, vans.filter(van => !van.item.offline)), ...(offline.length ? [layer('vans-offline', OFFLINE_MODEL, offline)] : [])],
                // On the overlay rather than each layer, so moving straight from one model to the other can't clear the hover just set.
                onHover: info => { const van = info.object as Presence<Van> | undefined; onHover(van && !van.leaving ? van.id : null); }
            });
        };
        update();
        map.on('zoom', update);
        return () => {
            map.off('zoom', update);
            cancelAnimationFrame(frame);
        };
    }, [map, vans, appearMs, onHover]);
    // Clicking a van selects it; double-clicking (or double-tapping) zooms in on it.
    // The first click starts gliding the van to the middle, so the second one may land where the van was:
    // it still counts, and the map's own zoom towards the pointer is held off meanwhile.
    useEffect(() => {
        if (!map) return;
        const instance = map.getMap();
        let last: { id: string; at: number } | null = null;
        let timer = 0;
        const handle = (event: MapLayerMouseEvent) => {
            const entry = overlay.current?.pickObject({ x: event.point.x, y: event.point.y, radius: 4 })?.object as Presence<Van> | undefined;
            const hit = entry && !entry.leaving ? entry.item : null;
            const now = performance.now();
            if (last && now - last.at < DOUBLE_CLICK_MS && (!hit || hit.id === last.id)) {
                const id = last.id;
                last = null;
                const van = latest.current.find(item => item.id === id && !item.leaving)?.item;
                if (van) onDoubleClick(van);
                return;
            }
            last = hit ? { id: hit.id, at: now } : null;
            if (!hit) return;
            onSelect(hit);
            instance.doubleClickZoom.disable();
            clearTimeout(timer);
            timer = window.setTimeout(() => instance.doubleClickZoom.enable(), DOUBLE_CLICK_MS);
        };
        map.on('click', handle);
        return () => {
            map.off('click', handle);
            clearTimeout(timer);
            instance.doubleClickZoom.enable();
        };
    }, [map, onSelect, onDoubleClick]);
    return null;
}, (previous, next) => previous.onHover === next.onHover && previous.onSelect === next.onSelect && previous.onDoubleClick === next.onDoubleClick && previous.appearMs === next.appearMs && previous.vans.length === next.vans.length && previous.vans.every((entry, index) => {
    const other = next.vans[index];
    const [van, otherVan] = [entry.item, other.item];
    return entry.id === other.id && entry.leaving === other.leaving && entry.since === other.since && van.heading === otherVan.heading && van.offline === otherVan.offline && van.position[0] === otherVan.position[0] && van.position[1] === otherVan.position[1];
}));
