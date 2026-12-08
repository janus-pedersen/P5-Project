import { useMemo, useState, type CSSProperties } from 'react';
import { ActionIcon, Alert, Anchor, Button, CloseButton, Group, Paper, Skeleton, Stack, Table, Text, TextInput, Tooltip, UnstyledButton, type MantineColor } from '@mantine/core';
import { MapPin, Search, Tag } from 'lucide-react';
import { Page } from '../components/Page';
import { ToolIcon } from '../components/ToolIcon';
import { ToolStatusBadge } from '../components/ToolStatusBadge';
import { useFleetData } from '../data/FleetData';
import { fullWhen, shortWhen } from '../lib/format';
import { toolStatus, type ToolStatus, type ToolStatusKind } from '../lib/toolStatus';
import type { Tool } from '../lib/tools';
import { navigate, routeHref } from '../router';
import './ToolsPage.css';

type Filter = 'inPlace' | 'wrongVan' | 'lost' | 'untracked';
const FILTER_KINDS: Record<Filter, ToolStatusKind[]> = { inPlace: ['inPlace'], wrongVan: ['wrongVan'], lost: ['lost'], untracked: ['noTag', 'neverSeen', 'unknown'] };
const FILTER_NAME: Record<Filter, string> = { inPlace: 'in their van', wrongVan: 'in the wrong van', lost: 'missing', untracked: 'not tracked' };
// Problems first, so someone opening the page sees what needs doing without scrolling.
const RANK: Partial<Record<ToolStatusKind, number>> = { lost: 0, wrongVan: 1 };

interface Row { tool: Tool; status: ToolStatus }

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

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
        {firstLoad ? <LoadingList /> : !rows.length ? (catalog.error ? null : <Empty />) : !shown.length ? <Paper withBorder radius="md" p="xl">
            <Stack align="center" gap="xs">
                <Text fw={600}>No tools match</Text>
                <Text size="sm" c="dimmed" ta="center">Try another search{filter ? ' or show all tools' : ''}.</Text>
                <Button variant="light" size="xs" onClick={() => { setQuery(''); setFilter(null); }}>Clear search and filter</Button>
            </Stack>
        </Paper> : <ToolTable rows={shown} />}
    </Page>;
}

interface StatCardProps { label: string; value: number; color?: MantineColor; loading: boolean; active: boolean; onClick: () => void; quiet?: boolean; hint?: string; className?: string }

function StatCard({ label, value, color, loading, active, onClick, quiet, hint, className }: StatCardProps) {
    const card = <UnstyledButton className={['tools-stat', quiet && 'tools-stat-quiet', className].filter(Boolean).join(' ')} onClick={onClick} aria-pressed={active}
        style={color ? { '--stat-color': `var(--mantine-color-${color}-filled)`, '--stat-bg': `var(--mantine-color-${color}-light)` } as CSSProperties : undefined}>
        <Text size="xs" fw={600} className="tools-stat-label">{color && <span className="tools-stat-dot" aria-hidden />}{label}</Text>
        {loading ? <Skeleton height={28} width={36} mt={4} /> : <Text className="tools-stat-value">{value}</Text>}
    </UnstyledButton>;
    return hint ? <Tooltip label={hint} multiline maw={240}>{card}</Tooltip> : card;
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
    const onMap = status.kind === 'lost' ? !!status.lostAt : !!status.vanId;
    return <Table.Tr>
        <Table.Td>
            <Group gap="sm" wrap="nowrap">
                <ToolIcon name={tool.name} description={tool.description} size={28} />
                <div className="tools-name">
                    {/* Name and tag share one line so every row stays one line tall; the description shows on hover. */}
                    <div className="tools-name-line">
                        <Text size="sm" fw={600} truncate className="tools-name-text" title={tool.description || undefined}>{tool.name}</Text>
                        <Text size="xs" c="dimmed" component="span" className="tools-tag" title={tool.epc ? 'RFID tag code' : undefined}>
                            <Tag size={11} aria-hidden /> {tool.epc ? <span className="tools-mono">{tool.epc}</span> : 'No tag'}
                        </Text>
                    </div>
                    {/* On phones the two place columns are hidden, so the same facts go here. */}
                    <Text size="xs" className="tools-narrow-meta">Belongs in <BelongsIn van={tool.deviceCn} /> · Now: <WhereNow status={status} /></Text>
                </div>
            </Group>
        </Table.Td>
        <Table.Td className="tools-col-wide"><Text size="sm" component="div"><BelongsIn van={tool.deviceCn} /></Text></Table.Td>
        <Table.Td className="tools-col-wide"><Text size="sm" component="div"><WhereNow status={status} /></Text></Table.Td>
        <Table.Td><ToolStatusBadge status={status} /></Table.Td>
        <Table.Td className="tools-col-map">
            {onMap && <Tooltip label="Show on map">
                <ActionIcon variant="subtle" aria-label={`Show ${tool.name} on the map`} onClick={() => navigate({ page: 'map', focus: { kind: 'tool', id: tool.id } })}><MapPin size={17} /></ActionIcon>
            </Tooltip>}
        </Table.Td>
    </Table.Tr>;
}

function BelongsIn({ van }: { van?: string | null }) {
    if (!van) return <Text span inherit c="dimmed">No van</Text>;
    return <Anchor href={routeHref({ page: 'van', vanId: van })} inherit fw={500}>{van}</Anchor>;
}

function WhereNow({ status }: { status: ToolStatus }) {
    const when = status.last && <Tooltip label={fullWhen(status.last.timestamp)}><Text span inherit c="dimmed"> · {shortWhen(status.last.timestamp)}</Text></Tooltip>;
    switch (status.kind) {
        case 'inPlace': case 'inVan': return <>{status.vanId}{when}</>;
        case 'wrongVan': return <><Text span inherit c="orange" fw={500}>{status.vanId}</Text>{when}</>;
        case 'lost': return <><Text span inherit c="red" fw={500}>Taken out of {status.vanId}</Text>{when}</>;
        case 'neverSeen': return <Text span inherit c="dimmed">Not seen by any van yet</Text>;
        case 'noTag': return <Text span inherit c="dimmed">Can’t tell without a tag</Text>;
        case 'unknown': return <Text span inherit c="dimmed">Couldn’t load its readings</Text>;
    }
}

function LoadingList() {
    return <Paper withBorder radius="md" p="md" aria-busy aria-label="Loading tools">
        <Stack gap="md">{[0, 1, 2, 3, 4].map(index => <Group key={index} gap="sm" wrap="nowrap">
            <Skeleton height={38} width={38} radius="md" />
            <Stack gap={6} style={{ flex: 1 }}><Skeleton height={10} width="40%" /><Skeleton height={8} width="25%" /></Stack>
            <Skeleton height={20} width={80} radius="xl" />
        </Group>)}</Stack>
    </Paper>;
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
