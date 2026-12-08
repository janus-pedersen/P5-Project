import { useState } from 'react';
import { Badge, Button, Group, Table, Text, TextInput } from '@mantine/core';
import { Plus, Search, Tag } from 'lucide-react';
import type { Tool } from '../lib/tools';
import { useSelection } from '../selection/SelectionContext';

import { SelectableRow } from './SelectableRow';
import { SidePanel } from './SidePanel';

interface Props { opened: boolean; onClose: () => void; tools: Tool[]; sessionTags: string[]; onCreate: () => void }

export function TagsPanel({ opened, onClose, tools, sessionTags, onCreate }: Props) {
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
        <Table verticalSpacing="sm" highlightOnHover><Table.Thead><Table.Tr><Table.Th>EPC</Table.Th><Table.Th>Tool</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>{filtered.map(epc => {
                const linked = tools.filter(tool => tool.epc === epc);
                const selected = selection?.kind === 'tag' && selection.id === epc;
                const select = () => setSelection({ kind: 'tag', id: epc });
                return <SelectableRow key={epc} selected={selected} onSelect={select}><Table.Td><Text size="sm" style={{ wordBreak: 'break-all' }}>{epc}</Text></Table.Td><Table.Td>{linked.length ? linked.map(tool => tool.name).join(', ') : <Badge color="gray" variant="light">Assignment unknown</Badge>}</Table.Td></SelectableRow>;
            })}</Table.Tbody></Table>
        {!filtered.length && <Text c="dimmed" size="sm">{epcs.length ? 'No matching tags found.' : 'No known tags yet.'}</Text>}
    </SidePanel>;
}
