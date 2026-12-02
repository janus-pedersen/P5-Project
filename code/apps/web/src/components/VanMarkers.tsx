import { memo, useEffect, useRef } from 'react';
import { useMap } from 'react-map-gl/maplibre';
import { MapLibreOverlay } from '@deck.gl/maplibre';
import { ScenegraphLayer } from '@deck.gl/mesh-layers';
import { AmbientLight, DirectionalLight, LightingEffect } from '@deck.gl/core';

export interface Van {
    id: string;
    position: [number, number];
    heading: number;
}

interface Props { vans: Van[]; onHover: (id: string | null) => void; onSelect: (id: string) => void }

export const VanMarkers = memo(function VanMarkers({ vans, onHover, onSelect }: Props) {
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
        const update = () => {
            // Scenegraph pixel limits apply per model unit (one metre here).
            // Never cap below the projected physical size, even at high zoom.
            const pixelsPerMetre = vans.reduce((max, van) => {
                const latitude = (Math.min(85, Math.abs(van.position[1])) * Math.PI) / 180;
                return Math.max(
                    max,
                    (512 * 2 ** map.getZoom()) / (40075016.686 * Math.cos(latitude))
                );
            }, 0);
            overlay.current?.setProps({
                layers: [
                    new ScenegraphLayer<Van>({
                        id: 'vans',
                        data: vans,
                        scenegraph: '/models/delivery.glb',
                        getPosition: d => d.position,
                        getOrientation: d => [0, 180 - d.heading, 90],
                        sizeMinPixels: 6,
                        sizeMaxPixels: Math.max(10, pixelsPerMetre),
                        pickable: true,
                        onHover: info => onHover(info.object?.id ?? null),
                        onClick: info => { if (info.object) onSelect(info.object.id); },
                        _lighting: 'pbr'
                    })
                ]
            });
        };
        update();
        map.on('zoom', update);
        return () => {
            map.off('zoom', update);
        };
    }, [map, vans, onHover, onSelect]);
    return null;
}, (previous, next) => previous.onHover === next.onHover && previous.onSelect === next.onSelect && previous.vans.length === next.vans.length && previous.vans.every((van, index) => {
    const other = next.vans[index];
    return van.id === other.id && van.heading === other.heading && van.position[0] === other.position[0] && van.position[1] === other.position[1];
}));
