import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchToolEvents, fetchTools, type Tool, type ToolEvent } from '../lib/tools';
import { useAutoRefresh } from './useAutoRefresh';

/** Keep the old value when nothing changed, so background updates don't re-render the map. */
const keepIfSame = <T,>(next: T) => (previous: T) => JSON.stringify(previous) === JSON.stringify(next) ? previous : next;

export function useTools() {
    const [tools, setTools] = useState<Tool[]>([]);
    const [events, setEvents] = useState<Record<string, ToolEvent[]>>({});
    const [failedIds, setFailedIds] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const controller = useRef<AbortController | null>(null);
    const load = useCallback(async (background: boolean) => {
        if (background && controller.current) return;
        controller.current?.abort();
        const request = new AbortController();
        controller.current = request;
        if (!background) { setLoading(true); setError(''); }
        try {
            const list = await fetchTools(request.signal);
            const results = await Promise.allSettled(list.map(tool => fetchToolEvents(tool, request.signal)));
            if (request.signal.aborted) return;
            const next: Record<string, ToolEvent[]> = {};
            const failed: string[] = [];
            results.forEach((result, index) => {
                if (result.status === 'fulfilled') next[list[index].id] = result.value;
                else failed.push(list[index].id);
            });
            setTools(keepIfSame(list));
            setEvents(keepIfSame(next));
            setFailedIds(keepIfSame(failed));
            setError(failed.length ? `Could not load history for ${failed.length} tool(s).` : '');
        } catch (e) {
            if (!request.signal.aborted) setError(`Could not load tools: ${e instanceof Error ? e.message : 'Unknown error'}`);
        } finally {
            if (controller.current === request) controller.current = null;
            if (!request.signal.aborted) setLoading(false);
        }
    }, []);
    const refresh = useCallback(() => load(false), [load]);
    const backgroundRefresh = useCallback(() => load(true), [load]);
    useAutoRefresh(backgroundRefresh);
    useEffect(() => { void refresh(); return () => { controller.current?.abort(); }; }, [refresh]);
    return { tools, events, failedIds, loading, error, refresh };
}
