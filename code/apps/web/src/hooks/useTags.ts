import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchTags, type Tag } from '../lib/tools';
import { useAutoRefresh } from './useAutoRefresh';

/** first: show the loading state. quiet: after a change, replace any load in progress. background: polling, skipped while a load runs. */
type LoadMode = 'first' | 'quiet' | 'background';

/** Every tag the server knows. Polled, because vans register new tags by themselves. */
export function useTags() {
    const [tags, setTags] = useState<Tag[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const controller = useRef<AbortController | null>(null);
    const load = useCallback(async (mode: LoadMode) => {
        if (mode === 'background' && controller.current) return;
        controller.current?.abort();
        const request = new AbortController();
        controller.current = request;
        if (mode === 'first') { setLoading(true); setError(''); }
        try {
            const list = await fetchTags(request.signal);
            if (request.signal.aborted) return;
            // Keep the old list when nothing changed, so polling doesn't re-render the page.
            setTags(previous => JSON.stringify(previous) === JSON.stringify(list) ? previous : list);
            setError('');
        } catch (e) {
            if (!request.signal.aborted) setError(`Could not load the tags: ${e instanceof Error ? e.message : 'unknown error'}.`);
        } finally {
            if (controller.current === request) controller.current = null;
            if (!request.signal.aborted) setLoading(false);
        }
    }, []);
    const refresh = useCallback(() => load('first'), [load]);
    const refreshQuietly = useCallback(() => load('quiet'), [load]);
    const backgroundRefresh = useCallback(() => load('background'), [load]);
    useAutoRefresh(backgroundRefresh);
    useEffect(() => { void refresh(); return () => { controller.current?.abort(); }; }, [refresh]);
    return { tags, loading, error, refresh, refreshQuietly };
}
