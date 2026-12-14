import { RFIDTagEventPacketSchema, RFIDTagSnapshotSchema } from '@rfidtool/contract';
import type { InferResponseType } from 'hono/client';
import { api, decodePayload } from './api';
import type { Device } from './devices';
import { devicePositionAtTime } from './routePlayback';

type ToolResponse = InferResponseType<typeof api.tool.$get, 200>;
export type Tool = ToolResponse[number];
export interface ToolEvent { id: string; deviceId: string; timestamp: number; kind: 'ADDED' | 'REMOVED' | 'SEEN'; position?: [number, number]; accuracy?: number }
const legacyTagEventSchema = RFIDTagEventPacketSchema.omit({ gps: true });

export async function fetchTools(signal?: AbortSignal): Promise<Tool[]> {
    const response = await api.tool.$get({ query: { q: '' } }, { init: { signal } });
    if (!response.ok) throw new Error(`Server returned ${response.status}`);
    return response.json();
}

export async function registerTag(epc: string): Promise<void> {
    const response = await api.tool.tag.$post({ json: { epc } });
    if (!response.ok) throw new Error(`Could not register tag (HTTP ${response.status}).`);
}

export async function createTool(name: string, description: string, epc: string | null, deviceCn: string | null = null): Promise<void> {
    const response = await api.tool.$post({ json: { name, description: description || null, epc, deviceCn } });
    if (!response.ok) throw new Error(`Could not create tool (HTTP ${response.status}). Check that the selected tag exists.`);
}

/** Put a tool on a van's list of tools that belong in it, or on no van's list with null. */
export async function setToolVan(toolId: string, deviceCn: string | null): Promise<void> {
    const response = await api.tool.van.$put({ json: { toolId, deviceCn } });
    if (!response.ok) throw new Error(`Could not update the van's tool list (HTTP ${response.status}).`);
}

/** Put a registered tag on a tool that has no tag yet. */
export async function linkTag(toolId: string, epc: string): Promise<void> {
    const response = await api.tool.link.$put({ json: { toolId, epc } });
    if (!response.ok) throw new Error(`Could not put the tag on the tool (HTTP ${response.status}).`);
}

type TagResponse = InferResponseType<typeof api.tool.tag.$get, 200>;
/** A registered RFID tag and the tool it is on, if any. */
export type Tag = TagResponse[number];

/** Every tag the server knows, including ones a van has read but nobody has named yet. */
export async function fetchTags(signal?: AbortSignal): Promise<Tag[]> {
    const response = await api.tool.tag.$get({}, { init: { signal } });
    if (!response.ok) throw new Error(`Server returned ${response.status}`);
    return response.json();
}

/** Remove a tag together with the tool it is on and its readings. */
export async function deleteTag(epc: string): Promise<void> {
    const response = await api.tool.tag[':epc'].$delete({ param: { epc } });
    if (!response.ok) throw new Error(`Could not remove the tag (HTTP ${response.status}).`);
}

/** Rename a tool, and optionally change its description. */
export async function updateTool(id: string, changes: { name?: string; description?: string | null }): Promise<void> {
    const response = await api.tool[':id'].$patch({ param: { id }, json: changes });
    if (!response.ok) throw new Error(`Could not save the tool (HTTP ${response.status}).`);
}

export async function fetchToolEvents(tool: Tool, signal?: AbortSignal): Promise<ToolEvent[]> {
    if (!tool.epc) return [];
    const response = await api.tool.packets.$get({ query: { toolId: tool.id } }, { init: { signal } });
    if (!response.ok) throw new Error(`Server returned ${response.status}`);
    return toolEventsFrom(await response.json(), tool.epc);
}

/** A packet as the server returns it. */
export interface PacketRow { id: string; deviceCn: string; payload: unknown }

/**
 * Tag packets from every van received after `after`, and the cursor to pass next time.
 * Without `after` it returns only the cursor to start from.
 */
export async function fetchTagPackets(after?: number, signal?: AbortSignal): Promise<{ cursor: number; packets: PacketRow[] }> {
    const response = await api.tool.events.$get({ query: after === undefined ? {} : { after: String(after) } }, { init: { signal } });
    if (!response.ok) throw new Error(`Server returned ${response.status}`);
    return response.json();
}

/** The events for the tag `epc` in the packets, newest first. */
export function toolEventsFrom(rows: PacketRow[], epc: string): ToolEvent[] {
    const events: ToolEvent[] = [];
    for (const row of rows) {
        const payload = decodePayload(row.payload);
        const event = RFIDTagEventPacketSchema.safeParse(payload);
        if (event.success && event.data.tag.epc === epc) {
            const gps = event.data.gps;
            events.push({ id: row.id, deviceId: row.deviceCn, timestamp: Date.parse(event.data.timestamp), kind: event.data.event,
                position: [gps.coordinates.longitude, gps.coordinates.latitude], accuracy: gps.accuracy });
            continue;
        }
        // Older tag events may predate the required GPS fix in the contract.
        const legacyEvent = legacyTagEventSchema.safeParse(payload);
        if (legacyEvent.success && legacyEvent.data.tag.epc === epc) {
            events.push({ id: row.id, deviceId: row.deviceCn, timestamp: Date.parse(legacyEvent.data.timestamp), kind: legacyEvent.data.event });
            continue;
        }
        const snapshot = RFIDTagSnapshotSchema.safeParse(payload);
        if (snapshot.success && snapshot.data.tags.some(tag => tag.epc === epc)) {
            events.push({ id: row.id, deviceId: row.deviceCn, timestamp: Date.parse(snapshot.data.timestamp), kind: 'SEEN' });
        }
    }
    return events.sort((a, b) => b.timestamp - a.timestamp);
}

/** Latest reports by device are evidence, not proof of current presence. */
function toolReports(events: ToolEvent[], time: number): ToolEvent[] {
    const byDevice = new Map<string, ToolEvent>();
    for (const event of events) if (event.timestamp <= time && !byDevice.has(event.deviceId)) byDevice.set(event.deviceId, event);
    return [...byDevice.values()];
}

/** Prefer a reported van's location, then a location attached to a past event. */
export function toolMapPosition(events: ToolEvent[], devices: Device[], time = Infinity): [number, number] | undefined {
    const reports = toolReports(events, time);
    for (const report of reports) {
        if (report.kind === 'REMOVED') continue;
        const van = devices.find(device => device.id === report.deviceId);
        const position = van && devicePositionAtTime(van, time);
        if (position) return position;
        if (report.position) return report.position;
    }
    return events.find(event => event.timestamp <= time && event.position)?.position;
}
