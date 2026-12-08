import { useState } from 'react';
import { Alert, Badge, Button, Drawer, Group, ScrollArea, Stack, Table, Text, TextInput, Tooltip } from '@mantine/core';
import { MapPin, Search, Wrench } from 'lucide-react';
import type { Device } from '../lib/devices';
import { deviceHealth, shortVersion, type HealthLevel } from '../lib/deviceHealth';
import { useSelection } from '../selection/SelectionContext';

import { SelectableRow } from './SelectableRow';

const HEALTH_COLORS: Record<HealthLevel, string> = { ok: 'green', warning: 'yellow', error: 'red', offline: 'gray', unknown: 'gray' };

function Firmware({ device }: { device: Device }) {
    const status = device.status;
    if (!status) return <Text size="sm" c="dimmed">Unknown</Text>;
    const sensors = status.sensors?.firmware;
    return <Tooltip label={status.firmware} disabled={status.firmware === shortVersion(status.firmware)}>
        <div>
            <Text size="sm" ff="monospace">{shortVersion(status.firmware)}</Text>
            {/* Watchtower updates the two containers one at a time, so they differ for a moment */}
            {sensors && sensors !== status.firmware && <Text size="xs" c="dimmed" ff="monospace">sensors {shortVersion(sensors)}</Text>}
        </div>
    </Tooltip>;
}

function Health({ device }: { device: Device }) {
    const health = deviceHealth(device);
    return <Tooltip multiline w={260} label={<Stack gap={2}>{health.details.map(line => <Text key={line} size="xs">{line}</Text>)}</Stack>}>
        <Badge color={HEALTH_COLORS[health.level]} variant="light">{health.label}</Badge>
    </Tooltip>;
}

interface Props { opened: boolean; onClose: () => void; devices: Device[]; loading: boolean; error: string; onShow: (id: string) => void; onTools: (id: string) => void }

export function FleetPanel({ opened, onClose, devices, loading, error, onShow, onTools }: Props) {
    const [query, setQuery] = useState('');
    const { selection, setSelection } = useSelection();
    const filtered = devices.filter(device => device.id.toLowerCase().includes(query.trim().toLowerCase()));
    return <Drawer opened={opened} onClose={onClose} position="right" size="xl" title={<Text fw={700} size="lg">Fleet</Text>}>
        <Text size="sm" c="dimmed" mb="md">Search vehicles and see their last GPS fix at the selected time. Firmware and health are always the latest.</Text>
        <TextInput aria-label="Search vehicles" placeholder="Search vehicles" leftSection={<Search size={16} />} value={query} onChange={event => setQuery(event.currentTarget.value)} mb="md" />
        {error && <Alert color="red" mb="md">{error}</Alert>}
        <ScrollArea><Table verticalSpacing="sm" highlightOnHover miw={640}>
            <Table.Thead><Table.Tr><Table.Th>Vehicle</Table.Th><Table.Th>Last GPS fix</Table.Th><Table.Th>Firmware</Table.Th><Table.Th>Health</Table.Th><Table.Th /></Table.Tr></Table.Thead>
            <Table.Tbody>{filtered.map(device => {
            const last = device.points.at(-1);
            const selected = selection?.kind === 'vehicle' && selection.id === device.id;
            const select = () => setSelection({ kind: 'vehicle', id: device.id });
            return <SelectableRow key={device.id} selected={selected} onSelect={select}><Table.Td><Text size="sm" fw={600}>{device.id}</Text></Table.Td>
                <Table.Td><Text size="sm" c={last ? undefined : 'dimmed'}>{last ? new Date(last.timestamp).toLocaleString() : 'No GPS fix'}</Text>{device.matchError ? <Text size="xs" c="dimmed">{device.matchError}</Text> : device.matching && <Text size="xs" c="dimmed">Matching roads…</Text>}</Table.Td>
                <Table.Td><Firmware device={device} /></Table.Td><Table.Td><Health device={device} /></Table.Td>
                <Table.Td onClick={event => event.stopPropagation()}><Group gap={4} wrap="nowrap"><Button size="xs" variant="subtle" leftSection={<Wrench size={14} />} onClick={() => onTools(device.id)}>Tools</Button><Button size="xs" variant="subtle" leftSection={<MapPin size={14} />} disabled={!last} onClick={() => { onClose(); onShow(device.id); }}>View on map</Button></Group></Table.Td></SelectableRow>;
        })}</Table.Tbody></Table></ScrollArea>
        {!loading && !filtered.length && <Text c="dimmed" size="sm" mt="md">No matching vehicles.</Text>}
        {loading && <Text c="dimmed" size="sm" mt="md">Loading vehicles…</Text>}
    </Drawer>;
}
