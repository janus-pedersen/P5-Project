import { useState, type ReactNode } from 'react';
import { ActionIcon, Alert, Anchor, Badge, Button, Center, Group, Loader, Modal, Paper, Progress, Stack, Text, ThemeIcon, Tooltip, type MantineColor } from '@mantine/core';
import { ArrowLeft, CircleAlert, CircleCheck, MapPin, PackagePlus, Plus, Shuffle, X } from 'lucide-react';
import { AddToolModal } from '../components/fleet/AddToolModal';
import { Firmware, useNow } from '../components/fleet/vanInfo';
import { Page } from '../components/Page';
import { ToolIcon } from '../components/ToolIcon';
import { useFleetData } from '../data/FleetData';
import { fullWhen, shortWhen } from '../lib/format';
import { setToolVan, type Tool } from '../lib/tools';
import { vanInventory, type VanToolRow, type VanToolStatus } from '../lib/vanInventory';
import { routeHref } from '../router';
import './VanPage.css';

const LOOK: Record<VanToolStatus, { color: MantineColor; label: string }> = {
    onBoard: { color: 'green', label: 'In the van' },
    missing: { color: 'red', label: 'Missing' },
    unknown: { color: 'gray', label: 'Unknown' },
    extra: { color: 'blue', label: 'Extra' }
};
const ORDER: Record<VanToolStatus, number> = { missing: 0, unknown: 1, onBoard: 2, extra: 3 };
const byName = (a: Tool, b: Tool) => a.name.localeCompare(b.name, undefined, { numeric: true });

/** Where a tool that belongs in this van is, in a few words. */
function whereabouts({ tool, status, last }: VanToolRow<Tool>, vanId: string): string {
    if (status === 'unknown') return 'Couldn’t load its readings';
    if (status === 'onBoard') return last ? `In the van · seen ${shortWhen(last.timestamp)}` : 'In the van';
    if (status === 'extra') return tool.deviceCn ? `Belongs in ${tool.deviceCn}` : 'Doesn’t belong to any van';
    if (!tool.epc) return 'No tag, so no van can see it';
    if (!last) return 'No van has seen its tag yet';
    if (last.kind === 'REMOVED') return `${last.deviceId === vanId ? 'Taken out' : `Taken out of ${last.deviceId}`} · ${shortWhen(last.timestamp)}`;
    return `In ${last.deviceId} · ${shortWhen(last.timestamp)}`;
}

/** One van's inventory: the tools that belong in it and whether each is in it now. */
export function VanPage({ vanId }: { vanId: string }) {
    const { fleet, catalog } = useFleetData();
    const [adding, setAdding] = useState(false);
    const [removing, setRemoving] = useState<Tool | null>(null);
    const [savingId, setSavingId] = useState<string | null>(null);
    const [error, setError] = useState('');
    const now = useNow();
    const device = fleet.devices.find(item => item.id === vanId);
    const back = <Anchor href={routeHref({ page: 'fleet' })} size="sm" className="van-page-back"><ArrowLeft size={15} aria-hidden />Fleet</Anchor>;

    if (!device) {
        if (fleet.loading) return <Page back={back} title={vanId}><Center py="xl"><Loader /></Center></Page>;
        return <Page back={back} title={vanId}>
            {fleet.error
                ? <Alert color="red" title="Could not load the vans">
                    <Text size="sm" mb="xs">{fleet.error}</Text>
                    <Button size="xs" variant="white" color="red" onClick={() => void fleet.refresh()}>Try again</Button>
                </Alert>
                : <Alert color="gray" title="This van wasn’t found">
                    <Text size="sm">There’s no van called “{vanId}”. It may have been renamed or removed. <Anchor href={routeHref({ page: 'fleet' })} inherit>Go back to the fleet</Anchor></Text>
                </Alert>}
        </Page>;
    }

    const rows = vanInventory(vanId, catalog.tools, catalog.events, catalog.failedIds, Infinity);
    const belonging = rows.filter(row => row.status !== 'extra').sort((a, b) => ORDER[a.status] - ORDER[b.status] || byName(a.tool, b.tool));
    const extras = rows.filter(row => row.status === 'extra').sort((a, b) => byName(a.tool, b.tool));
    const present = belonging.filter(row => row.status === 'onBoard').length;
    const missing = belonging.filter(row => row.status === 'missing').length;
    const firstLoad = catalog.loading && !catalog.tools.length;
    const lastPoint = device.points.at(-1);

    async function assign(toolId: string, deviceCn: string | null): Promise<boolean> {
        setSavingId(toolId); setError('');
        try { await setToolVan(toolId, deviceCn); await catalog.refresh(); return true; }
        catch (e) { setError(e instanceof Error ? e.message : 'Could not update the van’s tool list.'); return false; }
        finally { setSavingId(null); }
    }

    async function confirmRemove() {
        if (!removing) return;
        await assign(removing.id, null);
        setRemoving(null);
    }

    const subtitle = <>Firmware <Firmware device={device} /> · {device.lastSeen
        ? <Tooltip label={fullWhen(device.lastSeen)}><Text span inherit>last heard from {shortWhen(device.lastSeen, now)}</Text></Tooltip>
        : 'never heard from'}</>;
    const actions = <>
        {lastPoint && <Button component="a" href={routeHref({ page: 'map', focus: { kind: 'vehicle', id: vanId } })} variant="default" leftSection={<MapPin size={16} />}>Show on map</Button>}
        <Button leftSection={<Plus size={16} />} onClick={() => setAdding(true)}>Add tool</Button>
    </>;

    function belongingRow(row: VanToolRow<Tool>) {
        const { tool, status, last } = row;
        const look = LOOK[status];
        const saving = savingId === tool.id;
        return <Group key={tool.id} className="van-page-row" gap="sm" wrap="nowrap" px="md" py="sm">
            <ToolIcon name={tool.name} description={tool.description} color={look.color} />
            <div className="van-page-row-text">
                <Text size="sm" fw={600} truncate>{tool.name}</Text>
                <Tooltip label={last ? fullWhen(last.timestamp) : ''} disabled={!last} position="bottom-start">
                    <Text size="xs" c={status === 'missing' ? 'red' : 'dimmed'} fw={status === 'missing' ? 500 : undefined} truncate>{whereabouts(row, vanId)}</Text>
                </Tooltip>
            </div>
            <Badge color={look.color} variant="light" visibleFrom="xs" style={{ flex: 'none' }}
                leftSection={status === 'onBoard' ? <CircleCheck size={12} /> : status === 'missing' ? <CircleAlert size={12} /> : undefined}>{look.label}</Badge>
            {status === 'missing' && last && <Tooltip label="Show where it was last seen">
                <ActionIcon component="a" href={routeHref({ page: 'map', focus: { kind: 'tool', id: tool.id } })} variant="subtle" aria-label={`Show where ${tool.name} was last seen`}><MapPin size={17} /></ActionIcon>
            </Tooltip>}
            <Tooltip label="Remove from this van’s list. The tool itself is kept.">
                <ActionIcon variant="subtle" color="gray" aria-label={`Remove ${tool.name} from ${vanId}’s list`} loading={saving} disabled={savingId !== null && !saving}
                    onClick={() => setRemoving(tool)}><X size={17} /></ActionIcon>
            </Tooltip>
        </Group>;
    }

    function extraRow(row: VanToolRow<Tool>) {
        const { tool } = row;
        return <Group key={tool.id} className="van-page-row" gap="sm" wrap="nowrap" px="md" py="sm">
            <ToolIcon name={tool.name} description={tool.description} color="blue" size={34} />
            <div className="van-page-row-text">
                <Text size="sm" fw={600} truncate>{tool.name}</Text>
                <Text size="xs" c="dimmed" truncate>{whereabouts(row, vanId)}</Text>
            </div>
            <Tooltip label={tool.deviceCn ? `Moves it off ${tool.deviceCn}’s list and onto this van’s` : 'Puts it on this van’s list'}>
                <Button size="compact-sm" variant="light" leftSection={<Plus size={14} />} loading={savingId === tool.id} disabled={savingId !== null && savingId !== tool.id}
                    onClick={() => void assign(tool.id, vanId)} style={{ flex: 'none' }}>Add to this van</Button>
            </Tooltip>
        </Group>;
    }

    return <Page back={back} title={vanId} subtitle={subtitle} actions={actions}>
        {error && <Alert color="red" withCloseButton onClose={() => setError('')}>{error}</Alert>}
        {catalog.error && <Alert color="yellow">{catalog.error}</Alert>}

        {firstLoad ? <Center py="xl"><Loader /></Center>
            : !belonging.length ? <Paper withBorder radius="md" p="xl" ta="center">
                <ThemeIcon variant="light" color="gray" size={48} radius="xl" mb="sm"><PackagePlus size={24} /></ThemeIcon>
                <Text fw={600}>No tools on this van’s list yet</Text>
                <Text size="sm" c="dimmed" mb="md">Add the tools that should always be in {vanId}. Then you can see at a glance if one is missing.</Text>
                <Button leftSection={<Plus size={16} />} onClick={() => setAdding(true)}>Add tool</Button>
            </Paper>
                : <>
                    <Paper withBorder radius="md" p="md">
                        <Group justify="space-between" gap="xs" mb={8} wrap="nowrap">
                            <Text fw={700} size="lg">{present} of {belonging.length} tools in the van</Text>
                            {missing > 0 ? <Badge color="red" variant="filled" size="lg" style={{ flex: 'none' }}>{missing} missing</Badge>
                                : present === belonging.length && <Badge color="green" variant="light" size="lg" leftSection={<CircleCheck size={14} />} style={{ flex: 'none' }}>All here</Badge>}
                        </Group>
                        <Progress value={(present / belonging.length) * 100} color={missing ? 'red' : 'green'} radius="xl" aria-label={`${present} of ${belonging.length} tools in the van`} />
                        <Text size="xs" c="dimmed" mt={8}>Live, from the van’s latest RFID readings.</Text>
                    </Paper>
                    <Section title="Tools that belong in this van" count={belonging.length}>{belonging.map(belongingRow)}</Section>
                </>}

        {extras.length > 0 && <Section title="In this van but belongs elsewhere" count={extras.length} icon={<Shuffle size={16} />}
            note="The van’s reader sees these tools, but they aren’t on its list.">{extras.map(extraRow)}</Section>}

        <AddToolModal opened={adding} onClose={() => setAdding(false)} vanId={vanId} tools={catalog.tools} onChanged={catalog.refresh} />

        <Modal opened={removing !== null} onClose={() => { if (!savingId) setRemoving(null); }} title={<Text fw={700}>Remove from this van?</Text>} centered
            closeOnClickOutside={!savingId} closeOnEscape={!savingId}>
            <Stack>
                <Text size="sm">“{removing?.name}” will no longer belong in {vanId}, so it stops showing as missing here.</Text>
                <Text size="sm" c="dimmed">The tool itself is kept, with its tag and history. You can add it to a van again at any time.</Text>
                <Group justify="flex-end" gap="xs">
                    <Button variant="default" onClick={() => setRemoving(null)} disabled={savingId !== null}>Keep it</Button>
                    <Button color="red" loading={savingId !== null} onClick={() => void confirmRemove()}>Remove from van</Button>
                </Group>
            </Stack>
        </Modal>
    </Page>;
}

function Section({ title, count, icon, note, children }: { title: string; count: number; icon?: ReactNode; note?: string; children: ReactNode }) {
    return <section>
        <Group gap={6} mb={note ? 2 : 8}>
            {icon && <ThemeIcon variant="transparent" color="blue" size="sm" aria-hidden>{icon}</ThemeIcon>}
            <Text component="h2" fw={600} size="sm" m={0}>{title}</Text>
            <Badge size="sm" variant="light" color="gray">{count}</Badge>
        </Group>
        {note && <Text size="xs" c="dimmed" mb={8}>{note}</Text>}
        <Paper withBorder radius="md" className="van-page-list">{children}</Paper>
    </section>;
}
