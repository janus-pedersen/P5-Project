export interface ScreenPoint { x: number; y: number }

/**
 * Pixel offsets that pull apart markers drawn closer than `gap` pixels on screen, so each one stays clickable.
 * Markers that touch (directly or through a chain) form a group, which is laid out on a small ring around the
 * group's centre, in input order starting at the top. Lone markers keep a [0, 0] offset.
 */
export function spreadOffsets(points: ScreenPoint[], gap = 18): [number, number][] {
    const parent = points.map((_, index) => index);
    const find = (index: number): number => parent[index] === index ? index : (parent[index] = find(parent[index]));
    for (let a = 0; a < points.length; a++) {
        for (let b = a + 1; b < points.length; b++) {
            if (Math.hypot(points[a].x - points[b].x, points[a].y - points[b].y) < gap) parent[find(a)] = find(b);
        }
    }
    const groups = new Map<number, number[]>();
    points.forEach((_, index) => groups.set(find(index), [...(groups.get(find(index)) ?? []), index]));
    const offsets: [number, number][] = points.map(() => [0, 0]);
    for (const members of groups.values()) {
        if (members.length < 2) continue;
        const centreX = members.reduce((sum, index) => sum + points[index].x, 0) / members.length;
        const centreY = members.reduce((sum, index) => sum + points[index].y, 0) / members.length;
        // Neighbours on the ring sit exactly `gap` apart.
        const radius = gap / (2 * Math.sin(Math.PI / members.length));
        members.forEach((index, position) => {
            const angle = -Math.PI / 2 + (2 * Math.PI * position) / members.length;
            offsets[index] = [Math.round(centreX + radius * Math.cos(angle) - points[index].x), Math.round(centreY + radius * Math.sin(angle) - points[index].y)];
        });
    }
    return offsets;
}

/**
 * How far down to move each label (a box hanging centred under its point) so none covers another, as when several vans
 * are parked at the depot: taken from the top, a label that would cover one already placed drops to just under it.
 */
export function stackOffsets(labels: (ScreenPoint & { width: number })[], height: number, gap = 2): number[] {
    const placed: { x: number; y: number; width: number }[] = [];
    const offsets = labels.map(() => 0);
    const order = labels.map((_, index) => index).sort((a, b) => labels[a].y - labels[b].y || a - b);
    for (const index of order) {
        const { x, width } = labels[index];
        let y = labels[index].y;
        // Each move is downwards, past a label it met, so this ends.
        for (let hit; (hit = placed.find(other => Math.abs(other.x - x) < (other.width + width) / 2 + gap && Math.abs(other.y - y) < height + gap));) y = hit.y + height + gap;
        placed.push({ x, y, width });
        offsets[index] = Math.round(y - labels[index].y);
    }
    return offsets;
}
