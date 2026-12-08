import type { Device } from '../../lib/devices';
import type { Tool, ToolEvent } from '../../lib/tools';
import { toolStatus } from '../../lib/toolStatus';

/** A tool taken out of a van and not seen in one since, with the spot where that happened and the reading that said so. */
export interface LostTool { id: string; name: string; vanId: string; at: number; position: [number, number]; eventId: string }

/** Missing tools at `time`, newest first. Tools taken out where nobody knows the spot can't be drawn, so they are left out. */
export function lostTools(tools: Tool[], events: Record<string, ToolEvent[]>, failedIds: string[], devices: Device[], time: number): LostTool[] {
    return tools.flatMap(tool => {
        const status = toolStatus(tool, events[tool.id], failedIds.includes(tool.id), devices, time);
        if (status.kind !== 'lost' || !status.lostAt || !status.vanId || !status.last) return [];
        return [{ id: tool.id, name: tool.name, vanId: status.vanId, at: status.last.timestamp, position: status.lostAt, eventId: status.last.id }];
    }).sort((a, b) => b.at - a.at);
}
