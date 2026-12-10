import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from './useMediaQuery';

/** How long things on the map take to appear or disappear, in milliseconds: 0 when the system asks for less motion. */
export const useAppearMs = () => useReducedMotion() ? 0 : 280;

export interface Presence<T> {
    id: string;
    item: T;
    /** Set while the item is still shown after it left the list, so it can animate out. */
    leaving: boolean;
    /** When the item last started appearing or leaving (performance.now()). */
    since: number;
}

/** 0 to 1 through an item's appear or leave animation; 1 once it has settled, or when motion is off. */
export function presenceProgress(entry: Presence<unknown>, now: number, duration: number): number {
    return duration <= 0 ? 1 : Math.min(1, Math.max(0, (now - entry.since) / duration));
}

/** How visible an item is right now: grows from 0 to 1 as it appears and shrinks back to 0 as it leaves. */
export function presenceAmount(entry: Presence<unknown>, now: number, duration: number): number {
    const t = presenceProgress(entry, now, duration);
    return entry.leaving ? 1 - t : t;
}

/**
 * Keeps track of which items just appeared and keeps removed ones around for `duration`, flagged as leaving, so the
 * map can animate them in and out instead of making them pop into and out of existence. Current items keep their
 * order and leaving ones come after them. With `duration` 0 (reduced motion) items come and go at once.
 */
export function usePresence<T>(items: T[], key: (item: T) => string, duration: number): Presence<T>[] {
    const entries = useRef(new Map<string, Presence<T>>());
    const [, setTick] = useState(0);
    const now = performance.now();
    const current = new Set<string>();
    const next = new Map<string, Presence<T>>();
    for (const item of items) {
        const id = key(item);
        current.add(id);
        const previous = entries.current.get(id);
        if (!previous || (previous.leaving && now - previous.since >= duration)) next.set(id, { id, item, leaving: false, since: now });
        else if (previous.leaving) {
            // Came back while fading out: grow back from how far it had faded.
            const shown = 1 - presenceProgress(previous, now, duration);
            next.set(id, { id, item, leaving: false, since: now - shown * duration });
        } else next.set(id, { ...previous, item });
    }
    for (const [id, previous] of entries.current) {
        if (current.has(id) || duration <= 0) continue;
        if (!previous.leaving) {
            // Fades out from wherever its appear animation had got to.
            const shown = presenceProgress(previous, now, duration);
            next.set(id, { ...previous, leaving: true, since: now - (1 - shown) * duration });
        } else if (now - previous.since < duration) next.set(id, previous);
    }
    entries.current = next;
    const hasLeaving = [...next.values()].some(entry => entry.leaving);
    // Render once more when the last leaving item has finished, so it is dropped.
    useEffect(() => {
        if (!hasLeaving) return;
        const timer = window.setTimeout(() => setTick(tick => tick + 1), duration + 20);
        return () => window.clearTimeout(timer);
    });
    return [...next.values()];
}
