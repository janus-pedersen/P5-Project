import { useState } from 'react';
import { ActionIcon, Badge, Button, Group, ScrollArea, Table, Text, TextInput, Tooltip } from '@mantine/core';
import { MapPin, Plus, Search, Tag } from 'lucide-react';
import type { Tool, ToolEvent } from '../lib/tools';
import { latestReport } from '../lib/vanInventory';
import { useSelection } from '../selection/SelectionContext';

import { SelectableRow } from './SelectableRow';
import { SidePanel } from './SidePanel';

interface Props { opened: boolean; onClose: () => void; tools: Tool[]; events: Record<string, ToolEvent[]>; failedIds: string[]; time: number; loading: boolean; sessionTags: string[]; onCreate: () => void }

export function TagsPanel({ opened, onClose, tools, events, failedIds, time, loading, sessionTags, onCreate }: Props) {
    /** Which van last reported the tag inside it at the selected time, matching the van tool lists. */
    const possession = (linked: Tool[]) => {
        if (!linked.length) return <Text size="sm" c="dimmed">—</Text>;
        if (loading) return <Text size="sm" c="dimmed">Loading…</Text>;
        if (linked.some(tool => failedIds.includes(tool.id))) return <Text size="sm" c="dimmed">Unknown</Text>;
        const last = latestReport(linked.flatMap(tool => events[tool.id] ?? []), time);
        if (!last) return <Badge color="gray" variant="light">Never detected</Badge>;
        if (last.kind === 'REMOVED') return <><Badge color="yellow" variant="light">Not in a van</Badge><Text size="xs" c="dimmed">Removed from {last.deviceId} · {new Date(last.timestamp).toLocaleString()}</Text></>;
        return <><Text size="sm">{last.deviceId}</Text><Text size="xs" c="dimmed">Last detected · {new Date(last.timestamp).toLocaleString()}</Text></>;
    };
    const [query, setQuery] = useState('');
    const { selection, setSelection } = useSelection();
    const epcs = [...new Set([...tools.flatMap(tool => tool.epc ? [tool.epc] : []), ...sessionTags])].sort();
    const search = query.trim().toLowerCase();
    const filtered = epcs.filter(epc => epc.toLowerCase().includes(search) || tools.some(tool => tool.epc === epc && tool.name.toLowerCase().includes(search)));
    return <SidePanel opened={opened} onClose={onClose} icon={<Tag size={20} />} title="RFID tags"
        subtitle={`${epcs.length} known ${epcs.length === 1 ? 'tag' : 'tags'}`}
        note="The server does not yet list all tags. Unassigned tags cannot be identified reliably; this shows tags linked to loaded tools and tags registered in this session.">
        <Group gap="xs" wrap="nowrap">
            <TextInput style={{ flex: 1 }} aria-label="Search tags" placeholder="Search EPC or tool name" leftSection={<Search size={16} />} value={query} onChange={event => setQuery(event.currentTarget.value)} />
            <Button leftSection={<Plus size={15} />} onClick={onCreate}>Register tag</Button>
        </Group>
        <ScrollArea><Table verticalSpacing="sm" highlightOnHover miw={720}><Table.Thead><Table.Tr><Table.Th>EPC</Table.Th><Table.Th>Tool</Table.Th><Table.Th>In van</Table.Th><Table.Th /></Table.Tr></Table.Thead>
            <Table.Tbody>{filtered.map(epc => {
                const linked = tools.filter(tool => tool.epc === epc);
                const selected = selection?.kind === 'tag' && selection.id === epc;
                const select = () => setSelection({ kind: 'tag', id: epc });
                return <SelectableRow key={epc} selected={selected} onSelect={select}><Table.Td><Text size="sm">{epc}</Text></Table.Td><Table.Td>{linked.length ? linked.map(tool => tool.name).join(', ') : <Badge color="gray" variant="light">Assignment unknown</Badge>}</Table.Td><Table.Td>{possession(linked)}</Table.Td><Table.Td onClick={event => event.stopPropagation()}><Tooltip label={selected ? 'Clear selection' : 'Select tag'}><ActionIcon variant={selected ? 'filled' : 'subtle'} aria-label={`${selected ? 'Clear selection of' : 'Select'} tag ${epc}`} aria-pressed={selected} onClick={() => setSelection(selected ? null : { kind: 'tag', id: epc })}><MapPin size={17} /></ActionIcon></Tooltip></Table.Td></SelectableRow>;
            })}</Table.Tbody></Table></ScrollArea>
        {!filtered.length && <Text c="dimmed" size="sm">{epcs.length ? 'No matching tags found.' : 'No known tags yet.'}</Text>}
    </SidePanel>;
}
