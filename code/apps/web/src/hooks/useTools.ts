import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchToolEvents, fetchTools, type Tool, type ToolEvent } from '../lib/tools';

export function useTools() {
    const [tools, setTools] = useState<Tool[]>([]);
    const [events, setEvents] = useState<Record<string, ToolEvent[]>>({});
    const [failedIds, setFailedIds] = useState<string[]>([]);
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
            const list = await fetchTools(request.signal);
            const results = await Promise.allSettled(list.map(tool => fetchToolEvents(tool, request.signal)));
            if (request.signal.aborted) return;
            const next: Record<string, ToolEvent[]> = {};
            const failed: string[] = [];
            results.forEach((result, index) => {
                if (result.status === 'fulfilled') next[list[index].id] = result.value;
                else failed.push(list[index].id);
            });
            setTools(list);
            setEvents(next);
            setFailedIds(failed);
            if (failed.length) setError(`Could not load history for ${failed.length} tool(s).`);
        } catch (e) {
            if (!request.signal.aborted) setError(`Could not load tools: ${e instanceof Error ? e.message : 'Unknown error'}`);
        } finally { if (!request.signal.aborted) setLoading(false); }
    }, []);
    useEffect(() => { void refresh(); return () => { controller.current?.abort(); }; }, [refresh]);
    return { tools, events, failedIds, loading, error, refresh };
}
