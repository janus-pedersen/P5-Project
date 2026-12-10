import { useMemo, useState } from 'react';
import { ActionIcon, Alert, Anchor, Badge, Button, Center, CloseButton, Group, Loader, Modal, Paper, Stack, Table, Text, TextInput, ThemeIcon, Tooltip } from '@mantine/core';
import { ArrowLeft, MapPin, PackagePlus, Plus, Search, X } from 'lucide-react';
import { AddToolModal } from '../components/fleet/AddToolModal';
import { Firmware, useNow } from '../components/fleet/vanInfo';
import { Page } from '../components/Page';
import { BelongsIn, plural, ShowOnMap, StatCard, ToolListLoading, ToolNameCell, WhereNow } from '../components/ToolList';
import { ToolStatusBadge } from '../components/ToolStatusBadge';
import { useFleetData } from '../data/FleetData';
import { fullWhen, shortWhen } from '../lib/format';
import { toolStatus, type ToolStatus, type ToolStatusKind } from '../lib/toolStatus';
import { setToolVan, type Tool } from '../lib/tools';
import { routeHref } from '../router';
import './VanPage.css';

// The same counts, statuses and table as the Company tools page, narrowed to the tools that belong in one van.
type Filter = 'here' | 'missing' | 'untracked';
const FILTER_KINDS: Record<Filter, ToolStatusKind[]> = { here: ['inPlace'], missing: ['lost', 'wrongVan'], untracked: ['noTag', 'neverSeen', 'unknown'] };
const FILTER_NAME: Record<Filter, string> = { here: 'in the van', missing: 'missing', untracked: 'not tracked' };
// Problems first, as on the Company tools page.
const RANK: Partial<Record<ToolStatusKind, number>> = { lost: 0, wrongVan: 1 };

interface Row { tool: Tool; status: ToolStatus }

/** One van's inventory: the tools that belong in it and whether each is in it now. */
export function VanPage({ vanId }: { vanId: string }) {
    const { fleet, catalog } = useFleetData();
    const [adding, setAdding] = useState(false);
    const [removing, setRemoving] = useState<Tool | null>(null);
    const [savingId, setSavingId] = useState<string | null>(null);
    const [error, setError] = useState('');
    const [query, setQuery] = useState('');
    const [filter, setFilter] = useState<Filter | null>(null);
    const now = useNow();
    const rows = useMemo<Row[]>(() => catalog.tools
        .map(tool => ({ tool, status: toolStatus(tool, catalog.events[tool.id], catalog.failedIds.includes(tool.id), fleet.devices) }))
        .sort((a, b) => (RANK[a.status.kind] ?? 2) - (RANK[b.status.kind] ?? 2) || a.tool.name.localeCompare(b.tool.name, undefined, { numeric: true })),
    [catalog.tools, catalog.events, catalog.failedIds, fleet.devices]);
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

    const belonging = rows.filter(row => row.tool.deviceCn === vanId);
    // Tools this van's reader has inside that are on another van's list, or on none.
    const extras = rows.filter(({ tool, status }) => tool.deviceCn !== vanId && (status.kind === 'wrongVan' || status.kind === 'inVan') && status.vanId === vanId);
    const count = (key: Filter) => belonging.filter(row => FILTER_KINDS[key].includes(row.status.kind)).length;
    const search = query.trim().toLowerCase();
    const matches = ({ tool }: Row) => !search || [tool.name, tool.description, tool.epc].some(value => value?.toLowerCase().includes(search));
    const shown = belonging.filter(row => (!filter || FILTER_KINDS[filter].includes(row.status.kind)) && matches(row));
    const shownExtras = filter ? [] : extras.filter(matches);
    const toggle = (key: Filter) => setFilter(current => current === key ? null : key);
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

    return <Page back={back} title={vanId} subtitle={subtitle} actions={actions}>
        {error && <Alert color="red" withCloseButton onClose={() => setError('')}>{error}</Alert>}
        {catalog.error && <Alert color="red" title="Something went wrong">
            <Group justify="space-between" gap="xs">
                <Text size="sm">{catalog.error}</Text>
                <Button size="xs" variant="light" color="red" onClick={() => void catalog.refresh()}>Try again</Button>
            </Group>
        </Alert>}

        {(firstLoad || belonging.length > 0) && <div className="van-stats" role="group" aria-label="Filter this van’s tools by status">
            <StatCard label="All tools" value={belonging.length} loading={firstLoad} active={!filter} onClick={() => setFilter(null)} />
            <StatCard label="In the van" value={count('here')} color="green" loading={firstLoad} active={filter === 'here'} onClick={() => toggle('here')} />
            <StatCard label="Missing" value={count('missing')} color="red" loading={firstLoad} active={filter === 'missing'} onClick={() => toggle('missing')}
                hint="Taken out of the van, or seen in another van" />
            <StatCard label="Not tracked" value={count('untracked')} loading={firstLoad} active={filter === 'untracked'} onClick={() => toggle('untracked')} quiet
                hint="No tag, never seen by a van, or its readings could not be loaded" />
        </div>}

        {(firstLoad || belonging.length + extras.length > 0) && <Group gap="sm" wrap="wrap">
            <TextInput className="tools-search" aria-label="Search this van’s tools" placeholder="Search by name or tag" leftSection={<Search size={16} />} value={query}
                onChange={event => setQuery(event.currentTarget.value)}
                rightSection={query && <CloseButton size="sm" aria-label="Clear search" onClick={() => setQuery('')} />} />
            {(filter || search) && <Text size="sm" c="dimmed">
                Showing {shown.length} of {plural(belonging.length, 'tool')}{filter && <> · {FILTER_NAME[filter]} <Anchor component="button" size="sm" onClick={() => setFilter(null)}>Show all</Anchor></>}
            </Text>}
        </Group>}

        {firstLoad ? <ToolListLoading />
            : !belonging.length ? <Paper withBorder radius="md" p="xl" ta="center">
                <ThemeIcon variant="light" color="gray" size={48} radius="xl" mb="sm"><PackagePlus size={24} /></ThemeIcon>
                <Text fw={600}>No tools on this van’s list yet</Text>
                <Text size="sm" c="dimmed" mb="md">Add the tools that should always be in {vanId}. Then you can see at a glance if one is missing.</Text>
                <Button leftSection={<Plus size={16} />} onClick={() => setAdding(true)}>Add tool</Button>
            </Paper>
            : !shown.length ? <Paper withBorder radius="md" p="xl">
                <Stack align="center" gap="xs">
                    <Text fw={600}>No tools match</Text>
                    <Text size="sm" c="dimmed" ta="center">Try another search{filter ? ' or show all tools' : ''}.</Text>
                    <Button variant="light" size="xs" onClick={() => { setQuery(''); setFilter(null); }}>Clear search and filter</Button>
                </Stack>
            </Paper>
            : <Paper withBorder radius="md" className="tools-table-wrap">
                <Table verticalSpacing="sm" horizontalSpacing="md" highlightOnHover className="tools-table">
                    <Table.Thead><Table.Tr>
                        <Table.Th>Tool</Table.Th>
                        <Table.Th className="tools-col-wide">Where it is now</Table.Th>
                        <Table.Th>Status</Table.Th>
                        <Table.Th className="tools-col-actions"><span className="tools-visually-hidden">Actions</span></Table.Th>
                    </Table.Tr></Table.Thead>
                    <Table.Tbody>{shown.map(({ tool, status }) => {
                        const saving = savingId === tool.id;
                        return <Table.Tr key={tool.id}>
                            <Table.Td><ToolNameCell tool={tool} narrowMeta={<>Now: <WhereNow status={status} here={vanId} /></>} /></Table.Td>
                            <Table.Td className="tools-col-wide"><Text size="sm" component="div"><WhereNow status={status} here={vanId} /></Text></Table.Td>
                            <Table.Td><ToolStatusBadge status={status} /></Table.Td>
                            <Table.Td className="tools-col-actions">
                                <Group gap={4} wrap="nowrap" justify="flex-end">
                                    <ShowOnMap tool={tool} status={status} />
                                    <Tooltip label="Remove from this van’s list. The tool itself is kept.">
                                        <ActionIcon variant="subtle" color="gray" aria-label={`Remove ${tool.name} from ${vanId}’s list`} loading={saving} disabled={savingId !== null && !saving}
                                            onClick={() => setRemoving(tool)}><X size={17} /></ActionIcon>
                                    </Tooltip>
                                </Group>
                            </Table.Td>
                        </Table.Tr>;
                    })}</Table.Tbody>
                </Table>
            </Paper>}

        {shownExtras.length > 0 && <section>
            <Group gap={6} mb={2}>
                <Text component="h2" fw={600} size="sm" m={0}>In this van but belongs elsewhere</Text>
                <Badge size="sm" variant="light" color="gray">{shownExtras.length}</Badge>
            </Group>
            <Text size="xs" c="dimmed" mb={8}>The van’s reader sees these tools, but they aren’t on its list.</Text>
            <Paper withBorder radius="md" className="tools-table-wrap">
                <Table verticalSpacing="sm" horizontalSpacing="md" highlightOnHover className="tools-table">
                    <Table.Thead><Table.Tr>
                        <Table.Th>Tool</Table.Th>
                        <Table.Th className="tools-col-wide">Belongs in</Table.Th>
                        <Table.Th>Status</Table.Th>
                        <Table.Th className="tools-col-actions"><span className="tools-visually-hidden">Actions</span></Table.Th>
                    </Table.Tr></Table.Thead>
                    <Table.Tbody>{shownExtras.map(({ tool, status }) => <Table.Tr key={tool.id}>
                        <Table.Td><ToolNameCell tool={tool} narrowMeta={<>Belongs in <BelongsIn van={tool.deviceCn} /></>} /></Table.Td>
                        <Table.Td className="tools-col-wide"><Text size="sm" component="div"><BelongsIn van={tool.deviceCn} /></Text></Table.Td>
                        <Table.Td><ToolStatusBadge status={status} /></Table.Td>
                        <Table.Td className="tools-col-actions">
                            <Tooltip label={tool.deviceCn ? `Moves it off ${tool.deviceCn}’s list and onto this van’s` : 'Puts it on this van’s list'}>
                                <Button size="compact-sm" variant="light" aria-label={`Add ${tool.name} to this van`} leftSection={<Plus size={14} />} loading={savingId === tool.id} disabled={savingId !== null && savingId !== tool.id}
                                    onClick={() => void assign(tool.id, vanId)}><span className="van-add-long">Add to this van</span><span className="van-add-short">Add</span></Button>
                            </Tooltip>
                        </Table.Td>
                    </Table.Tr>)}</Table.Tbody>
                </Table>
            </Paper>
        </section>}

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
