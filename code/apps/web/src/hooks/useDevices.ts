import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchDevice, fetchDeviceIds, type Device, type GpsPoint } from '../lib/devices';
import { DEFAULT_MATCHING_URL, matchRouteCached } from '../lib/mapMatching';
import { useAutoRefresh } from './useAutoRefresh';

const samePoints = (a: GpsPoint[], b: GpsPoint[]) => a.length === b.length && a.every((point, index) => {
    const other = b[index];
    return point.timestamp === other.timestamp && point.position[0] === other.position[0] && point.position[1] === other.position[1]
        && point.heading === other.heading && point.accuracy === other.accuracy && point.speed === other.speed;
});

export function useDevices() {
    const [devices, setDevices] = useState<Device[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const current = useRef<Device[]>([]);
    const controller = useRef<AbortController | null>(null);
    const matches = useRef(new Map<string, { points: GpsPoint[]; controller: AbortController }>());

    const update = useCallback((next: (devices: Device[]) => Device[]) => {
        current.current = next(current.current);
        setDevices(current.current);
    }, []);

    const startMatching = useCallback((device: Device) => {
        matches.current.get(device.id)?.controller.abort();
        const request = new AbortController();
        matches.current.set(device.id, { points: device.points, controller: request });
        const patch = (changes: Partial<Device>) => {
            if (request.signal.aborted) return;
            update(list => list.map(item => item.id === device.id && item.points === device.points ? { ...item, ...changes } : item));
        };
        const url = (import.meta.env.VITE_MATCHING_URL as string | undefined) || DEFAULT_MATCHING_URL;
        matchRouteCached(url, device.id, device.points, request.signal, () => patch({ matchError: 'Road matching is rate limited; retrying…' }))
            .then(matched => patch({ matched, matching: false, matchError: undefined }))
            .catch(() => patch({ matching: false, matchError: 'Road matching unavailable; showing recorded GPS points.' }));
    }, [update]);

    /** `background` keeps the current view: no loading state, unchanged vehicles keep their road match. */
    const load = useCallback(async (background: boolean) => {
        if (background && controller.current) return;
        controller.current?.abort();
        const request = new AbortController();
        controller.current = request;
        if (!background) { setLoading(true); setError(''); }
        try {
            const ids = await fetchDeviceIds(request.signal);
            const results = await Promise.allSettled(ids.map(id => fetchDevice(id, request.signal)));
            if (request.signal.aborted) return;
            const previous = new Map(current.current.map(device => [device.id, device]));
            const failed: string[] = [];
            const next = ids.flatMap((id, index) => {
                const result = results[index];
                const old = previous.get(id);
                if (result.status === 'rejected') {
                    failed.push(id);
                    // A temporary failure should not make a known vehicle disappear.
                    return background && old ? [old] : [];
                }
                const failedMatch = old && !old.matching && !old.matched && old.points.length >= 2;
                if (old && samePoints(old.points, result.value.points) && !(failedMatch && !background)) return [old];
                // Matches are indexed by point: keep the old one for the unchanged history while new fixes are matched.
                const grew = old?.matched && result.value.points.length > old.points.length && samePoints(old.points, result.value.points.slice(0, old.points.length));
                return [grew ? { ...result.value, matched: old.matched } : result.value];
            });
            for (const [id, match] of matches.current) {
                if (!next.some(device => device.id === id && device.points === match.points)) {
                    match.controller.abort();
                    matches.current.delete(id);
                }
            }
            update(() => next);
            for (const device of next) if (device.points.length >= 2 && !matches.current.has(device.id) && device.matched?.positions.length !== device.points.length) startMatching(device);
            setError(failed.length ? `Could not load GPS history for: ${failed.join(', ')}.` : '');
        } catch (e) {
            if (!request.signal.aborted) setError(`Could not discover devices: ${e instanceof Error ? e.message : 'Unknown error'}`);
        } finally {
            if (controller.current === request) controller.current = null;
            if (!request.signal.aborted) setLoading(false);
        }
    }, [startMatching, update]);

    const refresh = useCallback(() => load(false), [load]);
    const backgroundRefresh = useCallback(() => load(true), [load]);
    useAutoRefresh(backgroundRefresh);

    useEffect(() => {
        const running = matches.current;
        void refresh();
        return () => {
            controller.current?.abort();
            for (const match of running.values()) match.controller.abort();
            running.clear();
        };
    }, [refresh]);

    return { devices, loading, error, refresh };
}
