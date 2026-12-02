import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchDevice, fetchDeviceIds, type Device } from '../lib/devices';
import { DEFAULT_OSRM_URL, matchRouteCached } from '../lib/mapMatching';

export function useDevices() {
    const [devices, setDevices] = useState<Device[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const controller = useRef<AbortController | null>(null);

    const refresh = useCallback(async () => {
        controller.current?.abort();
        const request = new AbortController();
        controller.current = request;
        setLoading(true);
        setError('');
        try {
            const ids = await fetchDeviceIds(request.signal);
            const results = await Promise.allSettled(ids.map(id => fetchDevice(id, request.signal)));
            if (request.signal.aborted) return;
            const loaded = results.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
            const failed = ids.filter((_, index) => results[index].status === 'rejected');
            setDevices(loaded);
            if (failed.length) setError(`Could not load GPS history for: ${failed.join(', ')}.`);
            const url = (import.meta.env.VITE_OSRM_URL as string | undefined) || DEFAULT_OSRM_URL;
            for (const device of loaded) {
                if (device.points.length < 2) continue;
                void matchRouteCached(url, device.id, device.points, request.signal, () => {
                    if (request.signal.aborted) return;
                    setDevices(current => current.map(item => item.id === device.id && item.points === device.points ? { ...item, matchError: 'Road matching is rate limited; retrying…' } : item));
                }).then(matched => {
                    if (request.signal.aborted) return;
                    setDevices(current => current.map(item => item.id === device.id && item.points === device.points ? { ...item, matched, matching: false, matchError: undefined } : item));
                }).catch(() => {
                    if (request.signal.aborted) return;
                    setDevices(current => current.map(item => item.id === device.id && item.points === device.points ? { ...item, matching: false, matchError: 'Road matching unavailable; showing recorded GPS points.' } : item));
                });
            }
        } catch (e) {
            if (!request.signal.aborted) setError(`Could not discover devices: ${e instanceof Error ? e.message : 'Unknown error'}`);
        } finally {
            if (!request.signal.aborted) setLoading(false);
        }
    }, []);

    useEffect(() => {
        void refresh();
        return () => { controller.current?.abort(); };
    }, [refresh]);

    return { devices, loading, error, refresh };
}
