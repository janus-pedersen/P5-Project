import { useState } from 'react';
import { ActionIcon, Alert, Button, Group, ScrollArea, Table, Text, TextInput, Timeline, Tooltip } from '@mantine/core';
import { ArrowLeft, List, MapPin, Plus, Search, Wrench } from 'lucide-react';
import type { Device } from '../lib/devices';
import { toolReports, type Tool, type ToolEvent } from '../lib/tools';
import { useSelection } from '../selection/SelectionContext';

import { SelectableRow } from './SelectableRow';
import { PANEL_ICON_SIZE, SidePanel } from './SidePanel';
import { ToolIcon } from './ToolIcon';
import { ToolPosition, toolPlace } from './ToolPosition';

interface Props { opened: boolean; onClose: () => void; tools: Tool[]; events: Record<string, ToolEvent[]>; failedIds: string[]; devices: Device[]; time: number; loading: boolean; error: string; onShow: (id: string, position: [number, number]) => void; onEvent: (id: string, event: ToolEvent) => void; onCreateTool: () => void; onCreateTag: () => void }

export function ToolsPanel({ opened, onClose, tools, events, failedIds, devices, time, loading, error, onShow, onEvent, onCreateTool, onCreateTag }: Props) {
    const [query, setQuery] = useState('');
    const [detailId, setDetailId] = useState<string | null>(null);
    const { selection, setSelection } = useSelection();
    const tool = selection?.kind === 'tool' && selection.id === detailId ? tools.find(item => item.id === detailId) : undefined;
    const search = query.trim().toLowerCase();
    const filtered = tools.filter(tool => [tool.name, tool.description, tool.epc].some(value => value?.toLowerCase().includes(search)));
    const note = 'RFID readings are last reports and do not guarantee current inventory. Map locations may be estimated or old.';
    if (tool) {
        const history = events[tool.id] ?? [];
        const failed = failedIds.includes(tool.id);
        const spot = failed ? undefined : toolPlace(history, devices, time)?.spot;
        return <SidePanel opened={opened} onClose={onClose} tile icon={<ToolIcon name={tool.name} description={tool.description} size={PANEL_ICON_SIZE} />}
            title={tool.name} subtitle={tool.description || 'No description'} note={note}>
            <Group justify="space-between">
                <Button variant="subtle" size="xs" leftSection={<ArrowLeft size={14} />} onClick={() => setDetailId(null)}>All tools</Button>
                <Button leftSection={<MapPin size={15} />} disabled={!spot} onClick={() => { if (spot) { onClose(); onShow(tool.id, spot); } }}>Show on map</Button>
            </Group>
            <div>
                <Text size="sm">RFID tag: {tool.epc || 'No tag assigned'}</Text>
                <Text size="sm">Belongs in: {tool.deviceCn || 'No van'}</Text>
            </div>
            <div>
                <Text fw={600} size="sm">Last reports at selected time</Text>
                <Text size="sm" c="dimmed">{failed ? 'Reports unavailable.' : toolReports(history, time).map(report => `${report.deviceId} · ${report.kind === 'REMOVED' ? 'last reported removed' : 'last detected'} · ${new Date(report.timestamp).toLocaleString()}`).join(' / ') || 'No reports at this time.'}</Text>
            </div>
            <Text fw={600} size="sm">Location history</Text>
            {failed ? <Alert color="red">Could not load this tool’s history.</Alert> : history.length ?
                <Timeline active={history.length} bulletSize={18} lineWidth={2}>{history.map(event => <Timeline.Item key={event.id} title={`${event.kind === 'SEEN' ? 'Detected' : event.kind === 'ADDED' ? 'Added' : 'Removed'} · ${event.deviceId}`}>
                    <Text size="xs" c="dimmed">{new Date(event.timestamp).toLocaleString()}{event.timestamp > time ? ' · After selected time' : ''}</Text>
                    <Text size="xs" c="dimmed">{event.position ? `GPS: ${event.position[1].toFixed(5)}, ${event.position[0].toFixed(5)}` : 'No GPS location recorded'}</Text>
                    <Button size="compact-xs" variant="subtle" onClick={() => { onClose(); onEvent(tool.id, event); }}>{event.position ? 'View on map' : 'View at this time'}</Button>
                </Timeline.Item>)}</Timeline> : <Text size="sm" c="dimmed">{loading ? 'Loading history…' : 'No location events found.'}</Text>}
        </SidePanel>;
    }
    return <SidePanel opened={opened} onClose={onClose} icon={<Wrench size={20} />} title="Company tools"
        subtitle={loading ? 'Loading tools…' : `${tools.length} ${tools.length === 1 ? 'tool' : 'tools'} · last reported location at the selected time`} note={note}>
        <Group gap="xs" wrap="nowrap">
            <TextInput style={{ flex: 1 }} aria-label="Search company tools" placeholder="Search name or RFID tag" leftSection={<Search size={16} />} value={query} onChange={event => setQuery(event.currentTarget.value)} />
            <Button variant="light" onClick={onCreateTag}>Register tag</Button>
            <Button leftSection={<Plus size={15} />} onClick={onCreateTool}>Create tool</Button>
        </Group>
        {error && <Alert color="red">{error}</Alert>}
        {tools.length >= 100 && <Alert color="yellow">The server returns at most 100 tools. This list and search may be incomplete.</Alert>}
        <ScrollArea><Table verticalSpacing="sm" highlightOnHover miw={540}>
            <Table.Thead><Table.Tr><Table.Th>Tool</Table.Th><Table.Th>Position</Table.Th><Table.Th /></Table.Tr></Table.Thead>
            <Table.Tbody>{filtered.map(tool => {
                const history = events[tool.id] ?? [];
                const failed = failedIds.includes(tool.id);
                const selected = selection?.kind === 'tool' && selection.id === tool.id;
                const select = () => { setDetailId(null); setSelection({ kind: 'tool', id: tool.id }); };
                return <SelectableRow key={tool.id} selected={selected} onSelect={select}>
                    <Table.Td><Group gap="sm" wrap="nowrap"><ToolIcon name={tool.name} description={tool.description} size={44} />
                        <Tooltip label={tool.epc ? `RFID tag: ${tool.epc}` : 'No RFID tag'}><Text size="sm" fw={600} aria-description={tool.epc || 'No RFID tag'}>{tool.name}</Text></Tooltip></Group></Table.Td>
                    <Table.Td><ToolPosition events={history} devices={devices} time={time} loading={loading} failed={failed} name={tool.name} onShow={spot => { onClose(); onShow(tool.id, spot); }} /></Table.Td>
                    <Table.Td onClick={event => event.stopPropagation()}><Tooltip label="View details"><ActionIcon variant="subtle" aria-label={`View details for ${tool.name}`} onClick={() => { select(); setDetailId(tool.id); }}><List size={17} /></ActionIcon></Tooltip></Table.Td>
                </SelectableRow>;
            })}</Table.Tbody>
        </Table></ScrollArea>
        {!loading && !filtered.length && <Text size="sm" c="dimmed">No matching tools found.</Text>}
    </SidePanel>;
}
