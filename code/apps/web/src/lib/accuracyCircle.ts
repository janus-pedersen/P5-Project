export interface AccuracyFeature {
    type: 'Feature';
    properties: { color: string };
    geometry: { type: 'Polygon'; coordinates: [number, number][][] };
}

/** A ground-distance radius around a recorded GPS fix, in metres. */
export function accuracyCircle(position: [number, number], metres: number, color: string): AccuracyFeature | null {
    if (!Number.isFinite(metres) || metres <= 0 || metres >= Math.PI * 6371008.8 || !position.every(Number.isFinite) || Math.abs(position[1]) > 90) return null;
    const radians = Math.PI / 180;
    const longitude = position[0] * radians;
    const latitude = position[1] * radians;
    const distance = metres / 6371008.8;
    const ring: [number, number][] = [];
    for (let i = 0; i <= 64; i++) {
        const bearing = i * 2 * Math.PI / 64;
        const lat = Math.asin(Math.sin(latitude) * Math.cos(distance) + Math.cos(latitude) * Math.sin(distance) * Math.cos(bearing));
        const lon = longitude + Math.atan2(Math.sin(bearing) * Math.sin(distance) * Math.cos(latitude), Math.cos(distance) - Math.sin(latitude) * Math.sin(lat));
        ring.push([lon / radians, lat / radians]);
    }
    ring[ring.length - 1] = ring[0];
    return { type: 'Feature', properties: { color }, geometry: { type: 'Polygon', coordinates: [ring] } };
}
