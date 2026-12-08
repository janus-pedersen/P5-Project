import { useState } from 'react';
import { Alert, Badge, Button, Group, Paper, Progress, Skeleton, Text, TextInput, ThemeIcon, Tooltip } from '@mantine/core';
import { Cpu, MapPin, PackageOpen, Search, Truck, Wrench } from 'lucide-react';
import { Page } from '../components/Page';
import { Firmware, HealthBadge, useNow, vanMotion } from '../components/fleet/vanInfo';
import { useFleetData } from '../data/FleetData';
import type { Device } from '../lib/devices';
import { fullWhen, shortWhen } from '../lib/format';
import { vanInventory } from '../lib/vanInventory';
import { routeHref } from '../router';
import './FleetPage.css';

interface ToolCount { onBoard: number; missing: number; expected: number }
const byName = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });

/** Fleet: every van, where it is, its name and firmware, and a way into its inventory. */
export function FleetPage() {
    const { fleet, catalog } = useFleetData();
    const [query, setQuery] = useState('');
    const now = useNow();
    const counts = new Map<string, ToolCount>(fleet.devices.map(device => {
        const rows = vanInventory(device.id, catalog.tools, catalog.events, catalog.failedIds, Infinity);
        const onBoard = rows.filter(row => row.status === 'onBoard').length;
        const missing = rows.filter(row => row.status === 'missing').length;
        return [device.id, { onBoard, missing, expected: rows.filter(row => row.status !== 'extra').length }];
    }));
    const missingIn = (device: Device) => counts.get(device.id)?.missing ?? 0;
    // Vans with missing tools first, as those need someone to act.
    const vans = fleet.devices.filter(device => device.id.toLowerCase().includes(query.trim().toLowerCase()))
        .sort((a, b) => missingIn(b) - missingIn(a) || byName(a.id, b.id));
    const vansMissing = fleet.devices.filter(device => missingIn(device) > 0).length;
    const subtitle = fleet.loading && !fleet.devices.length ? 'Loading vans…'
        : `${fleet.devices.length} ${fleet.devices.length === 1 ? 'van' : 'vans'}${vansMissing ? ` · ${vansMissing} with missing tools` : ''}`;

    return <Page title="Fleet" subtitle={subtitle}>
        {fleet.devices.length > 0 && <TextInput className="fleet-search" aria-label="Search vans" placeholder="Search vans" leftSection={<Search size={16} />}
            value={query} onChange={event => setQuery(event.currentTarget.value)} />}
        {fleet.error && <Alert color="red" title="Could not load the vans">
            <Text size="sm" mb="xs">{fleet.error}</Text>
            <Button size="xs" variant="white" color="red" onClick={() => void fleet.refresh()}>Try again</Button>
        </Alert>}
        {catalog.error && <Alert color="yellow">Tool counts may be off: {catalog.error}</Alert>}
        {fleet.loading && !fleet.devices.length
            ? <div className="fleet-grid">{[0, 1, 2].map(index => <Skeleton key={index} height={230} radius="md" />)}</div>
            : !fleet.devices.length
                ? !fleet.error && <Paper withBorder radius="md" p="xl" ta="center">
                    <ThemeIcon variant="light" color="gray" size={48} radius="xl" mb="sm"><Truck size={24} /></ThemeIcon>
                    <Text fw={600}>No vans yet</Text>
                    <Text size="sm" c="dimmed">A van shows up here once its RFID reader has connected to the server.</Text>
                </Paper>
                : !vans.length
                    ? <Text c="dimmed" size="sm">No van matches “{query.trim()}”.</Text>
                    : <div className="fleet-grid">{vans.map(device =>
                        <VanCard key={device.id} device={device} now={now} count={counts.get(device.id)} countsLoading={catalog.loading && !catalog.tools.length} />)}</div>}
    </Page>;
}

function VanCard({ device, now, count, countsLoading }: { device: Device; now: number; count?: ToolCount; countsLoading: boolean }) {
    const last = device.points.at(-1);
    const motion = vanMotion(last, now);
    const missing = count?.missing ?? 0;
    return <Paper withBorder radius="md" p="md" component="article" className={missing ? 'fleet-card fleet-card-missing' : 'fleet-card'} aria-label={device.id}>
        <Group gap="sm" wrap="nowrap">
            <ThemeIcon variant="light" size={36} radius="md" aria-hidden><Truck size={20} /></ThemeIcon>
            <Text fw={700} size="md" lh={1.25} className="fleet-card-name">{device.id}</Text>
            <HealthBadge device={device} now={now} />
        </Group>

        <div>
            {countsLoading ? <Text size="sm" c="dimmed">Counting tools…</Text>
                : !count?.expected ? <Text size="sm" c="dimmed">No tools on its list yet</Text>
                    : <>
                        <Group justify="space-between" gap="xs" mb={6} wrap="nowrap">
                            <Text size="sm" fw={600}>{count.onBoard} of {count.expected} tools on board</Text>
                            {missing > 0 && <Badge color="red" variant="filled" style={{ flex: 'none' }}>{missing} missing</Badge>}
                        </Group>
                        <Progress value={(count.onBoard / count.expected) * 100} color={missing ? 'red' : 'green'} size="sm" radius="xl"
                            aria-label={`${count.onBoard} of ${count.expected} tools on board`} />
                    </>}
        </div>

        <div className="fleet-card-facts">
            <Group gap={8} wrap="nowrap" align="flex-start">
                <MapPin size={16} className="fleet-card-fact-icon" aria-hidden />
                {last ? <Text size="sm">
                    {motion && <><Text span inherit fw={600} c={motion === 'Parked' ? undefined : 'blue'}>{motion}</Text> · </>}
                    <Tooltip label={fullWhen(last.timestamp)}><Text span inherit c="dimmed">GPS {shortWhen(last.timestamp, now)}</Text></Tooltip>
                </Text> : <Text size="sm" c="dimmed">No GPS yet</Text>}
            </Group>
            <Group gap={8} wrap="nowrap">
                <Cpu size={16} className="fleet-card-fact-icon" aria-hidden />
                <Text size="sm"><Text span inherit c="dimmed">Firmware </Text><Firmware device={device} /></Text>
            </Group>
        </div>

        <Group gap="xs" className="fleet-card-actions" wrap="nowrap">
            <Button component="a" href={routeHref({ page: 'van', vanId: device.id })} leftSection={missing ? <PackageOpen size={16} /> : <Wrench size={16} />} className="fleet-card-inventory">
                Inventory
            </Button>
            {last && <Button component="a" href={routeHref({ page: 'map', focus: { kind: 'vehicle', id: device.id } })} variant="default" leftSection={<MapPin size={16} />}>
                Show on map
            </Button>}
        </Group>
    </Paper>;
}
