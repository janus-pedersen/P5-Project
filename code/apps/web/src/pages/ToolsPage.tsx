import { useMemo, useState } from 'react';
import { Search, Tag } from 'lucide-react';
import { useNow } from '../components/fleet/vanInfo';
import { Page } from '../components/Page';
import { BelongsIn, LoadError, mapHref, plural, ShowOnMap, StatCard, StatRow, ToolGroup, ToolListLoading, ToolNameCell, ToolTable, ToolTd, ToolTh, ToolTr, WhereNow, whereNowText, WIDE } from '../components/ToolList';
import { ToolStatusBadge } from '../components/ToolStatusBadge';
import { Button, CloseButton, EmptyState, LinkButton, TextField } from '../components/ui';
import { useFleetData } from '../data/FleetData';
import { toolStatus, type ToolStatus, type ToolStatusKind } from '../lib/toolStatus';
import type { Tool } from '../lib/tools';
import { navigate } from '../router';

type Filter = 'lost' | 'wrongVan' | 'inPlace' | 'untracked';
const UNTRACKED: ToolStatusKind[] = ['noTag', 'neverSeen', 'unknown'];
const FILTER_KINDS: Record<Filter, ToolStatusKind[]> = { lost: ['lost'], wrongVan: ['wrongVan'], inPlace: ['inPlace'], untracked: UNTRACKED };
const FILTER_NAME: Record<Filter, string> = { lost: 'missing', wrongVan: 'in the wrong van', inPlace: 'in their van', untracked: 'not tracked' };
// The table's sections. Problems first, so someone opening the page sees what needs doing without scrolling.
const GROUPS: { label: string; kinds: ToolStatusKind[] }[] = [
    { label: 'Missing', kinds: ['lost'] },
    { label: 'Wrong van', kinds: ['wrongVan'] },
    { label: 'In their van', kinds: ['inPlace'] },
    { label: 'No home van', kinds: ['inVan'] },
    { label: 'Not tracked', kinds: UNTRACKED }
];

interface Row { tool: Tool; status: ToolStatus }

/** Company tools: every tool, where it is and whether it is in its own van. */
export function ToolsPage() {
    const { catalog, fleet } = useFleetData();
    const [query, setQuery] = useState('');
    const [filter, setFilter] = useState<Filter | null>(null);
    // Ticks so "12 min ago" stays true while the page is open.
    const now = useNow();
    const rows = useMemo<Row[]>(() => catalog.tools
        .map(tool => ({ tool, status: toolStatus(tool, catalog.events[tool.id], catalog.failedIds.includes(tool.id), fleet.devices) }))
        .sort((a, b) => a.tool.name.localeCompare(b.tool.name, undefined, { numeric: true })),
    [catalog.tools, catalog.events, catalog.failedIds, fleet.devices]);
    const count = (key: Filter) => rows.filter(row => FILTER_KINDS[key].includes(row.status.kind)).length;
    const search = query.trim().toLowerCase();
    const shown = rows.filter(({ tool, status }) => (!filter || FILTER_KINDS[filter].includes(status.kind))
        && (!search || [tool.name, tool.description, tool.epc, tool.deviceCn, status.vanId].some(value => value?.toLowerCase().includes(search))));
    const toggle = (key: Filter) => setFilter(current => current === key ? null : key);
    const firstLoad = catalog.loading && !catalog.tools.length;
    const stat = (key: Filter) => ({ value: count(key), loading: firstLoad, active: filter === key, onClick: () => toggle(key) });

    return <Page title="Company tools" subtitle="Where every tool is now, and whether it is in its own van." hideSubtitleOnPhone>
        {catalog.error && <LoadError message={catalog.error} onRetry={() => void catalog.refresh()} />}
        {/* Five cards in a row; narrower screens put "All tools" on a row of its own above the other four, phones one row of chips. */}
        <StatRow label="Filter tools by status" className="grid-cols-5 max-lg:grid-cols-4">
            <StatCard label="All tools" value={rows.length} loading={firstLoad} active={!filter} onClick={() => setFilter(null)}
                className="max-lg:col-span-4 max-lg:min-h-0 max-lg:flex-row max-lg:items-center" />
            <StatCard label="Missing" color="red" {...stat('lost')} />
            <StatCard label="Wrong van" color="orange" {...stat('wrongVan')} />
            <StatCard label="In their van" color="green" {...stat('inPlace')} />
            <StatCard label="Not tracked" quiet hint="No tag, never seen by a van, or its readings could not be loaded" {...stat('untracked')} />
        </StatRow>
        {(firstLoad || rows.length > 0) && <div className="flex flex-wrap items-center gap-3">
            <TextField className="max-w-[420px] flex-[1_1_260px] max-md:max-w-none" aria-label="Search tools" placeholder="Search by name, van or tag" leftSection={<Search size={16} />} value={query}
                onChange={event => setQuery(event.currentTarget.value)}
                rightSection={query && <CloseButton size="sm" aria-label="Clear search" onClick={() => setQuery('')} />} />
            {(filter || search) && <p className="text-sm text-dimmed">
                Showing {shown.length} of {plural(rows.length, 'tool')}{filter && <> · {FILTER_NAME[filter]} <LinkButton onClick={() => setFilter(null)}>Show all</LinkButton></>}
            </p>}
        </div>}
        {firstLoad ? <ToolListLoading />
            : !rows.length ? (catalog.error ? null : <EmptyState icon={<Tag size={22} />} title="No tools yet"
                action={<Button variant="light" leftSection={<Tag size={15} />} onClick={() => navigate({ page: 'tags' })}>Go to RFID tags</Button>}>
                Register a tag on the RFID tags page, then give it a tool name.
            </EmptyState>)
            : !shown.length ? <EmptyState icon={<Search size={22} />} title="No tools match"
                action={<Button variant="light" size="xs" onClick={() => { setQuery(''); setFilter(null); }}>Clear search and filter</Button>}>
                Try another search{filter ? ' or show all tools' : ''}.
            </EmptyState>
            : <ToolsTable rows={shown} now={now} />}
    </Page>;
}

function ToolsTable({ rows, now }: { rows: Row[]; now: number }) {
    return <ToolTable head={<>
        <ToolTh>Tool</ToolTh>
        <ToolTh>Status</ToolTh>
        <ToolTh>Where now</ToolTh>
        <ToolTh>Belongs in</ToolTh>
        <ToolTh className="w-px"><span className="visually-hidden">Map</span></ToolTh>
    </>}>
        {GROUPS.map(group => {
            const items = rows.filter(row => group.kinds.includes(row.status.kind));
            return items.length > 0 && <ToolGroup key={group.label} label={group.label} count={items.length} colSpan={5}>
                {items.map(row => <ToolRow key={row.tool.id} {...row} now={now} />)}
            </ToolGroup>;
        })}
    </ToolTable>;
}

function ToolRow({ tool, status, now }: Row & { now: number }) {
    return <ToolTr>
        <ToolNameCell tool={tool} status={status} meta={whereNowText(status, tool.deviceCn, now)} href={mapHref(tool, status)} />
        <ToolTd className={WIDE}><ToolStatusBadge status={status} pill /></ToolTd>
        <ToolTd className={WIDE}><WhereNow status={status} home={tool.deviceCn} now={now} /></ToolTd>
        <ToolTd className={WIDE}><BelongsIn van={tool.deviceCn} /></ToolTd>
        <ToolTd className="w-px text-right"><ShowOnMap tool={tool} status={status} /></ToolTd>
    </ToolTr>;
}
