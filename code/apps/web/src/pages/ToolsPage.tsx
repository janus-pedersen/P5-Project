import { useMemo, useState } from 'react';
import { Search, Tag } from 'lucide-react';
import { Page } from '../components/Page';
import { BelongsIn, plural, ShowOnMap, StatCard, ToolListLoading, ToolNameCell, ToolTable, ToolTd, ToolTh, ToolTr, WhereNow, WIDE } from '../components/ToolList';
import { ToolStatusBadge } from '../components/ToolStatusBadge';
import { Alert, Button, Card, CloseButton, LinkButton, TextField } from '../components/ui';
import { useFleetData } from '../data/FleetData';
import { toolStatus, type ToolStatus, type ToolStatusKind } from '../lib/toolStatus';
import type { Tool } from '../lib/tools';
import { navigate } from '../router';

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
        {catalog.error && <Alert tone="red" title="Something went wrong">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
                <span className="min-w-0">{catalog.error}</span>
                <Button size="xs" variant="outline" className="text-red-text" onClick={() => void catalog.refresh()}>Try again</Button>
            </div>
        </Alert>}
        {/* Five cards in a row; narrower screens put "All tools" on a row of its own above the other four, phones two per row. */}
        <div className="grid grid-cols-5 gap-3 max-lg:grid-cols-4 max-md:grid-cols-2 max-md:gap-2" role="group" aria-label="Filter tools by status">
            <StatCard label="All tools" value={rows.length} loading={firstLoad} active={!filter} onClick={() => setFilter(null)}
                className="max-lg:col-span-4 max-lg:min-h-0 max-lg:flex-row max-lg:items-center max-md:col-span-2 max-md:min-h-0" />
            <StatCard label="In their van" value={count('inPlace')} color="green" loading={firstLoad} active={filter === 'inPlace'} onClick={() => toggle('inPlace')} />
            <StatCard label="Wrong van" value={count('wrongVan')} color="orange" loading={firstLoad} active={filter === 'wrongVan'} onClick={() => toggle('wrongVan')} />
            <StatCard label="Missing" value={count('lost')} color="red" loading={firstLoad} active={filter === 'lost'} onClick={() => toggle('lost')} />
            <StatCard label="Not tracked" value={count('untracked')} loading={firstLoad} active={filter === 'untracked'} onClick={() => toggle('untracked')} quiet
                hint="No tag, never seen by a van, or its readings could not be loaded" />
        </div>
        {(firstLoad || rows.length > 0) && <div className="flex flex-wrap items-center gap-3">
            <TextField className="max-w-[420px] flex-[1_1_260px] max-md:max-w-none" aria-label="Search tools" placeholder="Search by name, van or tag" leftSection={<Search size={16} />} value={query}
                onChange={event => setQuery(event.currentTarget.value)}
                rightSection={query && <CloseButton size="sm" aria-label="Clear search" onClick={() => setQuery('')} />} />
            {(filter || search) && <p className="text-sm text-dimmed">
                Showing {shown.length} of {plural(rows.length, 'tool')}{filter && <> · {FILTER_NAME[filter]} <LinkButton onClick={() => setFilter(null)}>Show all</LinkButton></>}
            </p>}
        </div>}
        {firstLoad ? <ToolListLoading /> : !rows.length ? (catalog.error ? null : <Empty />) : !shown.length ? <Card className="flex flex-col items-center gap-2.5 p-8 text-center">
            <p className="font-semibold">No tools match</p>
            <p className="text-sm text-dimmed">Try another search{filter ? ' or show all tools' : ''}.</p>
            <Button variant="light" size="xs" onClick={() => { setQuery(''); setFilter(null); }}>Clear search and filter</Button>
        </Card> : <ToolsTable rows={shown} />}
    </Page>;
}

function ToolsTable({ rows }: { rows: Row[] }) {
    return <ToolTable head={<>
        <ToolTh>Tool</ToolTh>
        <ToolTh className={WIDE}>Belongs in</ToolTh>
        <ToolTh className={WIDE}>Where it is now</ToolTh>
        <ToolTh>Status</ToolTh>
        <ToolTh className="w-px"><span className="visually-hidden">Map</span></ToolTh>
    </>}>{rows.map(row => <ToolRow key={row.tool.id} {...row} />)}</ToolTable>;
}

function ToolRow({ tool, status }: Row) {
    return <ToolTr>
        <ToolTd><ToolNameCell tool={tool} narrowMeta={<>Belongs in <BelongsIn van={tool.deviceCn} /> · Now: <WhereNow status={status} /></>} /></ToolTd>
        <ToolTd className={WIDE}><BelongsIn van={tool.deviceCn} /></ToolTd>
        <ToolTd className={WIDE}><WhereNow status={status} /></ToolTd>
        <ToolTd><ToolStatusBadge status={status} /></ToolTd>
        <ToolTd className="w-px text-right"><ShowOnMap tool={tool} status={status} /></ToolTd>
    </ToolTr>;
}

function Empty() {
    return <Card className="flex flex-col items-center gap-2.5 p-8 text-center">
        <p className="font-semibold">No tools yet</p>
        <p className="text-sm text-dimmed">Register a tag on the RFID tags page, then give it a tool name.</p>
        <Button variant="light" leftSection={<Tag size={15} />} onClick={() => navigate({ page: 'tags' })}>Go to RFID tags</Button>
    </Card>;
}
