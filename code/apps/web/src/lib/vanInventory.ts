import type { ToolEvent } from './tools';

export interface InventoryTool { id: string; deviceCn?: string | null }

export type VanToolStatus = 'onBoard' | 'missing' | 'extra' | 'unknown';

export interface VanToolRow<T extends InventoryTool> {
    tool: T;
    status: VanToolStatus;
    /** The latest report about the tool from any van at the selected time. */
    last?: ToolEvent;
}

/** The newest report about a tool at or before `time`, from any van. */
export function latestReport(events: ToolEvent[], time: number): ToolEvent | undefined {
    let latest: ToolEvent | undefined;
    for (const event of events) if (event.timestamp <= time && (!latest || event.timestamp > latest.timestamp)) latest = event;
    return latest;
}

/** A tool counts as in a van when the newest report about it, from any van, came from that van and was not a removal. */
export function isInVan(events: ToolEvent[], vanId: string, time: number): boolean {
    const latest = latestReport(events, time);
    return latest !== undefined && latest.deviceId === vanId && latest.kind !== 'REMOVED';
}

/**
 * Compare the tools that belong in a van with the tools its reader last reported inside it.
 * - onBoard: belongs in this van and is in it
 * - missing: belongs in this van but is not in it
 * - extra: is in this van but belongs in another van or in none
 * - unknown: belongs in this van but its reports could not be loaded
 */
export function vanInventory<T extends InventoryTool>(vanId: string, tools: T[], events: Record<string, ToolEvent[]>, failedIds: string[], time: number): VanToolRow<T>[] {
    const rows: VanToolRow<T>[] = [];
    for (const tool of tools) {
        const belongs = tool.deviceCn === vanId;
        if (failedIds.includes(tool.id)) {
            if (belongs) rows.push({ tool, status: 'unknown' });
            continue;
        }
        const history = events[tool.id] ?? [];
        const last = latestReport(history, time);
        const inside = isInVan(history, vanId, time);
        if (belongs) rows.push({ tool, status: inside ? 'onBoard' : 'missing', last });
        else if (inside) rows.push({ tool, status: 'extra', last });
    }
    return rows;
}
