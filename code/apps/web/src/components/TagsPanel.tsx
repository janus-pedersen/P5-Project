import { useState } from 'react';
import { ActionIcon, Alert, Badge, Button, Drawer, Group, ScrollArea, Table, Text, TextInput, Tooltip } from '@mantine/core';
import { MapPin, Plus, Search } from 'lucide-react';
import type { Tool } from '../lib/tools';
import { useSelection } from '../selection/SelectionContext';

import { SelectableRow } from './SelectableRow';

interface Props { opened: boolean; onClose: () => void; tools: Tool[]; sessionTags: string[]; onCreate: () => void }

export function TagsPanel({ opened, onClose, tools, sessionTags, onCreate }: Props) {
    const [query, setQuery] = useState('');
    const { selection, setSelection } = useSelection();
    const epcs = [...new Set([...tools.flatMap(tool => tool.epc ? [tool.epc] : []), ...sessionTags])].sort();
    const search = query.trim().toLowerCase();
    const filtered = epcs.filter(epc => epc.toLowerCase().includes(search) || tools.some(tool => tool.epc === epc && tool.name.toLowerCase().includes(search)));
    return <Drawer opened={opened} onClose={onClose} position="right" size="xl" title={<Text fw={700} size="lg">RFID tags</Text>}>
        <Group justify="flex-end" mb="md"><Button size="xs" leftSection={<Plus size={15} />} onClick={onCreate}>Register tag</Button></Group>
        <Text size="sm" c="dimmed" mb="md">Search known tags and their associated tools.</Text>
        <TextInput aria-label="Search tags" placeholder="Search EPC or tool name" leftSection={<Search size={16} />} value={query} onChange={event => setQuery(event.currentTarget.value)} mb="md" />
        <Alert color="yellow" mb="md">The server does not yet list all tags. Unassigned tags cannot be identified reliably; this shows tags linked to loaded tools and tags registered in this session.</Alert>
        <ScrollArea><Table verticalSpacing="sm" highlightOnHover miw={560}><Table.Thead><Table.Tr><Table.Th>EPC</Table.Th><Table.Th>Tool</Table.Th><Table.Th /></Table.Tr></Table.Thead>
            <Table.Tbody>{filtered.map(epc => {
                const linked = tools.filter(tool => tool.epc === epc);
                const selected = selection?.kind === 'tag' && selection.id === epc;
                const select = () => setSelection({ kind: 'tag', id: epc });
                return <SelectableRow key={epc} selected={selected} onSelect={select}><Table.Td><Text size="sm">{epc}</Text></Table.Td><Table.Td>{linked.length ? linked.map(tool => tool.name).join(', ') : <Badge color="gray" variant="light">Assignment unknown</Badge>}</Table.Td><Table.Td onClick={event => event.stopPropagation()}><Tooltip label={selected ? 'Clear selection' : 'Select tag'}><ActionIcon variant={selected ? 'filled' : 'subtle'} aria-label={`${selected ? 'Clear selection of' : 'Select'} tag ${epc}`} aria-pressed={selected} onClick={() => setSelection(selected ? null : { kind: 'tag', id: epc })}><MapPin size={17} /></ActionIcon></Tooltip></Table.Td></SelectableRow>;
            })}</Table.Tbody></Table></ScrollArea>
        {!filtered.length && <Text c="dimmed" size="sm" mt="md">{epcs.length ? 'No matching tags found.' : 'No known tags yet.'}</Text>}
    </Drawer>;
}
