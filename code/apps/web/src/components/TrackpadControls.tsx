import { useEffect } from 'react';
import { useMap } from 'react-map-gl/maplibre';

export function TrackpadControls() {
    const { current: map } = useMap();
    useEffect(() => {
        if (!map) return;
        const canvas = map.getCanvas();
        const onWheel = (event: WheelEvent) => {
            if (!event.shiftKey || event.ctrlKey || event.metaKey) return;
            event.preventDefault();
            event.stopImmediatePropagation();
            const factor = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? canvas.clientHeight : 1;
            map.jumpTo({
                bearing: map.getBearing() + event.deltaX * factor * 0.15,
                pitch: Math.max(0, Math.min(map.getMaxPitch(), map.getPitch() - event.deltaY * factor * 0.1))
            });
        };
        canvas.addEventListener('wheel', onWheel, { passive: false, capture: true });
        return () => canvas.removeEventListener('wheel', onWheel, true);
    }, [map]);
    return null;
}
