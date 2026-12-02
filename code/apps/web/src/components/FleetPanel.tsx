import { useState } from 'react';
import { Alert, Badge, Button, Drawer, ScrollArea, Table, Text, TextInput } from '@mantine/core';
import { MapPin, Search } from 'lucide-react';
import type { Device } from '../lib/devices';
import { useSelection } from '../selection/SelectionContext';

import { SelectableRow } from './SelectableRow';

interface Props { opened: boolean; onClose: () => void; devices: Device[]; loading: boolean; error: string; onShow: (id: string) => void }

export function FleetPanel({ opened, onClose, devices, loading, error, onShow }: Props) {
    const [query, setQuery] = useState('');
    const { selection, setSelection } = useSelection();
    const filtered = devices.filter(device => device.id.toLowerCase().includes(query.trim().toLowerCase()));
    return <Drawer opened={opened} onClose={onClose} position="right" size="xl" title={<Text fw={700} size="lg">Fleet</Text>}>
        <Text size="sm" c="dimmed" mb="md">Search vehicles and see their last GPS fix at the selected time.</Text>
        <TextInput aria-label="Search vehicles" placeholder="Search vehicles" leftSection={<Search size={16} />} value={query} onChange={event => setQuery(event.currentTarget.value)} mb="md" />
        {error && <Alert color="red" mb="md">{error}</Alert>}
        <ScrollArea><Table verticalSpacing="sm" highlightOnHover miw={560}>
            <Table.Thead><Table.Tr><Table.Th>Vehicle</Table.Th><Table.Th>Last GPS fix</Table.Th><Table.Th>Firmware</Table.Th><Table.Th>Health</Table.Th><Table.Th /></Table.Tr></Table.Thead>
            <Table.Tbody>{filtered.map(device => {
            const last = device.points.at(-1);
            const selected = selection?.kind === 'vehicle' && selection.id === device.id;
            const select = () => setSelection({ kind: 'vehicle', id: device.id });
            return <SelectableRow key={device.id} selected={selected} onSelect={select}><Table.Td><Text size="sm" fw={600}>{device.id}</Text></Table.Td>
                <Table.Td><Text size="sm" c={last ? undefined : 'dimmed'}>{last ? new Date(last.timestamp).toLocaleString() : 'No GPS fix'}</Text>{device.matchError ? <Text size="xs" c="dimmed">{device.matchError}</Text> : device.matching && <Text size="xs" c="dimmed">Matching roads…</Text>}</Table.Td>
                <Table.Td><Badge color="gray" variant="light">Unavailable</Badge></Table.Td><Table.Td><Badge color="gray" variant="light">Unavailable</Badge></Table.Td>
                <Table.Td onClick={event => event.stopPropagation()}><Button size="xs" variant="subtle" leftSection={<MapPin size={14} />} disabled={!last} onClick={() => { onClose(); onShow(device.id); }}>View on map</Button></Table.Td></SelectableRow>;
        })}</Table.Tbody></Table></ScrollArea>
        {!loading && !filtered.length && <Text c="dimmed" size="sm" mt="md">No matching vehicles.</Text>}
        {loading && <Text c="dimmed" size="sm" mt="md">Loading vehicles…</Text>}
        <Text c="dimmed" size="xs" mt="md">Firmware and health data are not provided by the server yet.</Text>
    </Drawer>;
}
