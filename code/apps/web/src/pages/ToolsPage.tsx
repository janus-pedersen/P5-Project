import { useMemo, useState } from 'react';
import { Alert, Anchor, Button, CloseButton, Group, Paper, Stack, Table, Text, TextInput } from '@mantine/core';
import { Search, Tag } from 'lucide-react';
import { Page } from '../components/Page';
import { BelongsIn, plural, ShowOnMap, StatCard, ToolListLoading, ToolNameCell, WhereNow } from '../components/ToolList';
import { ToolStatusBadge } from '../components/ToolStatusBadge';
import { useFleetData } from '../data/FleetData';
import { toolStatus, type ToolStatus, type ToolStatusKind } from '../lib/toolStatus';
import type { Tool } from '../lib/tools';
import { navigate } from '../router';
import './ToolsPage.css';

type Filter = 'inPlace' | 'wrongVan' | 'lost' | 'untracked';
const FILTER_KINDS: Record<Filter, ToolStatusKind[]> = { inPlace: ['inPlace'], wrongVan: ['wrongVan'], lost: ['lost'], untracked: ['noTag', 'neverSeen', 'unknown'] };
const FILTER_NAME: Record<Filter, string> = { inPlace: 'in their van', wrongVan: 'in the wrong van', lost: 'missing', untracked: 'not tracked' };
// Problems first, so someone opening the page sees what needs doing without scrolling.
const RANK: Partial<Record<ToolStatusKind, number>> = { lost: 0, wrongVan: 1 };

interface Row { tool: Tool; status: ToolStatus }

/** Company tools: every tool, where it is and whether it is in its own van. */
export function ToolsPage() {
    const { catalog, fleet } = useFleetData();
    const [query, setQuery] = useState('');
    const [filter, setFilter] = useState<Filter | null>(null);
    const rows = useMemo<Row[]>(() => catalog.tools
        .map(tool => ({ tool, status: toolStatus(tool, catalog.events[tool.id], catalog.failedIds.includes(tool.id), fleet.devices) }))
        .sort((a, b) => (RANK[a.status.kind] ?? 2) - (RANK[b.status.kind] ?? 2) || a.tool.name.localeCompare(b.tool.name)),
    [catalog.tools, catalog.events, catalog.failedIds, fleet.devices]);
    const count = (key: Filter) => rows.filter(row => FILTER_KINDS[key].includes(row.status.kind)).length;
    const search = query.trim().toLowerCase();
    const shown = rows.filter(({ tool, status }) => (!filter || FILTER_KINDS[filter].includes(status.kind))
        && (!search || [tool.name, tool.description, tool.epc, tool.deviceCn, status.vanId].some(value => value?.toLowerCase().includes(search))));
    const toggle = (key: Filter | null) => setFilter(current => current === key ? null : key);
    const firstLoad = catalog.loading && !catalog.tools.length;

    return <Page title="Company tools" subtitle="Every tool, where it is now, and whether it is in the van it belongs in.">
        {catalog.error && <Alert color="red" title="Something went wrong">
            <Group justify="space-between" gap="xs">
                <Text size="sm">{catalog.error}</Text>
                <Button size="xs" variant="light" color="red" onClick={() => void catalog.refresh()}>Try again</Button>
            </Group>
        </Alert>}
        <div className="tools-stats" role="group" aria-label="Filter tools by status">
            <StatCard label="All tools" value={rows.length} loading={firstLoad} active={!filter} onClick={() => setFilter(null)} className="tools-stat-total" />
            <StatCard label="In their van" value={count('inPlace')} color="green" loading={firstLoad} active={filter === 'inPlace'} onClick={() => toggle('inPlace')} />
            <StatCard label="Wrong van" value={count('wrongVan')} color="orange" loading={firstLoad} active={filter === 'wrongVan'} onClick={() => toggle('wrongVan')} />
            <StatCard label="Missing" value={count('lost')} color="red" loading={firstLoad} active={filter === 'lost'} onClick={() => toggle('lost')} />
            <StatCard label="Not tracked" value={count('untracked')} loading={firstLoad} active={filter === 'untracked'} onClick={() => toggle('untracked')} quiet
                hint="No tag, never seen by a van, or its readings could not be loaded" />
        </div>
        {(firstLoad || rows.length > 0) && <Group gap="sm" wrap="wrap">
            <TextInput className="tools-search" aria-label="Search tools" placeholder="Search by name, van or tag" leftSection={<Search size={16} />} value={query}
                onChange={event => setQuery(event.currentTarget.value)}
                rightSection={query && <CloseButton size="sm" aria-label="Clear search" onClick={() => setQuery('')} />} />
            {(filter || search) && <Text size="sm" c="dimmed">
                Showing {shown.length} of {plural(rows.length, 'tool')}{filter && <> · {FILTER_NAME[filter]} <Anchor component="button" size="sm" onClick={() => setFilter(null)}>Show all</Anchor></>}
            </Text>}
        </Group>}
        {firstLoad ? <ToolListLoading /> : !rows.length ? (catalog.error ? null : <Empty />) : !shown.length ? <Paper withBorder radius="md" p="xl">
            <Stack align="center" gap="xs">
                <Text fw={600}>No tools match</Text>
                <Text size="sm" c="dimmed" ta="center">Try another search{filter ? ' or show all tools' : ''}.</Text>
                <Button variant="light" size="xs" onClick={() => { setQuery(''); setFilter(null); }}>Clear search and filter</Button>
            </Stack>
        </Paper> : <ToolTable rows={shown} />}
    </Page>;
}

function ToolTable({ rows }: { rows: Row[] }) {
    return <Paper withBorder radius="md" className="tools-table-wrap">
        <Table verticalSpacing="sm" horizontalSpacing="md" highlightOnHover className="tools-table">
            <Table.Thead><Table.Tr>
                <Table.Th>Tool</Table.Th>
                <Table.Th className="tools-col-wide">Belongs in</Table.Th>
                <Table.Th className="tools-col-wide">Where it is now</Table.Th>
                <Table.Th>Status</Table.Th>
                <Table.Th className="tools-col-map"><span className="tools-visually-hidden">Map</span></Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>{rows.map(row => <ToolRow key={row.tool.id} {...row} />)}</Table.Tbody>
        </Table>
    </Paper>;
}

function ToolRow({ tool, status }: Row) {
    return <Table.Tr>
        <Table.Td><ToolNameCell tool={tool} narrowMeta={<>Belongs in <BelongsIn van={tool.deviceCn} /> · Now: <WhereNow status={status} /></>} /></Table.Td>
        <Table.Td className="tools-col-wide"><Text size="sm" component="div"><BelongsIn van={tool.deviceCn} /></Text></Table.Td>
        <Table.Td className="tools-col-wide"><Text size="sm" component="div"><WhereNow status={status} /></Text></Table.Td>
        <Table.Td><ToolStatusBadge status={status} /></Table.Td>
        <Table.Td className="tools-col-map"><ShowOnMap tool={tool} status={status} /></Table.Td>
    </Table.Tr>;
}

function Empty() {
    return <Paper withBorder radius="md" p="xl">
        <Stack align="center" gap="xs">
            <Text fw={600}>No tools yet</Text>
            <Text size="sm" c="dimmed" ta="center">Register a tag on the RFID tags page, then give it a tool name.</Text>
            <Button variant="light" leftSection={<Tag size={15} />} onClick={() => navigate({ page: 'tags' })}>Go to RFID tags</Button>
        </Stack>
    </Paper>;
}
