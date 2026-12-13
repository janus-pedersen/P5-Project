import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchTagPackets, fetchToolEvents, fetchTools, toolEventsFrom, type Tool, type ToolEvent } from '../lib/tools';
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
    /** What the last load got: where the tag packets were read up to, and each tool's history and tag. */
    const loaded = useRef<{ cursor?: number; events: Record<string, ToolEvent[]>; epcs: Record<string, string | null> }>({ events: {}, epcs: {} });
    const load = useCallback(async (background: boolean) => {
        if (background && controller.current) return;
        controller.current?.abort();
        const request = new AbortController();
        controller.current = request;
        if (!background) { setLoading(true); setError(''); }
        try {
            const list = await fetchTools(request.signal);
            const previous = loaded.current;
            // A background refresh reads only the tag packets received since the last load and adds them to the
            // tools it already has, because reading every tool's history every refresh used up the database's
            // daily read allowance. A full load notes where it started, and the next refresh picks up from there.
            const incremental = background && previous.cursor !== undefined;
            const update = await fetchTagPackets(incremental ? previous.cursor : undefined, request.signal);
            const results = await Promise.allSettled(list.map(async tool => {
                const old = previous.events[tool.id];
                if (!incremental || !old || previous.epcs[tool.id] !== tool.epc) return fetchToolEvents(tool, request.signal);
                if (!tool.epc) return [];
                const added = toolEventsFrom(update.packets, tool.epc).filter(event => !old.some(known => known.id === event.id));
                return added.length ? [...added, ...old].sort((a, b) => b.timestamp - a.timestamp) : old;
            }));
            if (request.signal.aborted) return;
            const next: Record<string, ToolEvent[]> = {};
            const failed: string[] = [];
            results.forEach((result, index) => {
                if (result.status === 'fulfilled') next[list[index].id] = result.value;
                else failed.push(list[index].id);
            });
            // Tools whose history failed to load get a full load next time.
            loaded.current = {
                cursor: update.cursor,
                events: Object.fromEntries(list.flatMap(tool => next[tool.id] ? [[tool.id, next[tool.id]]] : [])),
                epcs: Object.fromEntries(list.map(tool => [tool.id, tool.epc]))
            };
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
