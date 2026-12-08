// Runtime imports carry .ts so the Node tests can load this file directly.
import type { Device } from './devices';
import { devicePositionAtTime } from './routePlayback.ts';
import type { ToolEvent } from './tools';
import { latestReport } from './vanInventory.ts';

export interface StatusTool { id: string; epc?: string | null; deviceCn?: string | null }

/**
 * Where a tool is compared with where it belongs.
 * - inPlace: its home van's reader last reported it inside
 * - wrongVan: another van's reader last reported it inside
 * - inVan: a van has it, but it has no home van
 * - lost: the last report was it being taken out of a van, and no van has seen it since
 * - neverSeen: it has a tag, but no van has ever read it
 * - noTag: it has no RFID tag, so it can't be tracked
 * - unknown: its readings could not be loaded
 */
export type ToolStatusKind = 'inPlace' | 'wrongVan' | 'inVan' | 'lost' | 'neverSeen' | 'noTag' | 'unknown';

export interface ToolStatus {
    kind: ToolStatusKind;
    /** The van that has the tool now (inPlace, wrongVan, inVan), or that it was taken out of (lost). */
    vanId?: string;
    /** The newest report about the tool. */
    last?: ToolEvent;
    /** For a lost tool: where it was taken out, from the reading's GPS or the van's route at that moment. */
    lostAt?: [number, number];
}

/** Statuses that need someone to act: the tool is not where it should be. */
export const NEEDS_ATTENTION: ToolStatusKind[] = ['lost', 'wrongVan'];

/** The status of a tool at `time` (default: now). Pass devices to place a lost tool whose reading had no GPS fix. */
export function toolStatus(tool: StatusTool, events: ToolEvent[] | undefined, failed: boolean, devices: Device[] = [], time = Infinity): ToolStatus {
    if (!tool.epc) return { kind: 'noTag' };
    if (failed) return { kind: 'unknown' };
    const last = latestReport(events ?? [], time);
    if (!last) return { kind: 'neverSeen' };
    if (last.kind === 'REMOVED') {
        const van = devices.find(device => device.id === last.deviceId);
        const lostAt = last.position ?? (van && devicePositionAtTime(van, last.timestamp));
        return { kind: 'lost', vanId: last.deviceId, last, lostAt };
    }
    if (!tool.deviceCn) return { kind: 'inVan', vanId: last.deviceId, last };
    return { kind: last.deviceId === tool.deviceCn ? 'inPlace' : 'wrongVan', vanId: last.deviceId, last };
}
