type Coordinate = [number, number];
type Bounds = [Coordinate, Coordinate];

/** Return undefined for an empty set so callers never fit invalid bounds. */
export function boundsForPositions(positions: Coordinate[]): Bounds | undefined {
    if (!positions.length) return undefined;
    const bounds: Bounds = [[180, 90], [-180, -90]];
    for (const [longitude, latitude] of positions) {
        bounds[0][0] = Math.min(bounds[0][0], longitude);
        bounds[0][1] = Math.min(bounds[0][1], latitude);
        bounds[1][0] = Math.max(bounds[1][0], longitude);
        bounds[1][1] = Math.max(bounds[1][1], latitude);
    }
    return bounds;
}
