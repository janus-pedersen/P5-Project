import { useMemo, useState } from 'react';
import { Tag } from 'lucide-react';
import { LoadError } from '../components/LoadError';
import { Page } from '../components/Page';
import { BelongsIn, LastSeen, mapHref, NoToolsMatch, ShowOnMap, StatCard, StatRow, ToolGroup, ToolListLoading, ToolNameCell, ToolSearchRow, ToolTable, ToolTd, ToolTh, ToolTr, whereNowText, WIDE } from '../components/ToolList';
import { ToolStatusBadge } from '../components/ToolStatusBadge';
import { Button, EmptyState } from '../components/ui';
import { useFleetData } from '../data/FleetData';
import { useNow } from '../hooks/useNow';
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

    return <Page title="Company tools">
        {catalog.error && <LoadError message={catalog.error} loading={catalog.loading} onRetry={() => void catalog.refresh()} />}
        {/* Five cards in a row; narrower screens put "All tools" on a row of its own above the other four, phones one row of chips. */}
        <StatRow label="Filter tools by status" className="grid-cols-5 max-lg:grid-cols-4">
            <StatCard label="All tools" value={rows.length} loading={firstLoad} active={!filter} onClick={() => setFilter(null)}
                className="max-lg:col-span-4 max-lg:min-h-0 max-lg:flex-row max-lg:items-center" />
            <StatCard label="Missing" color="red" {...stat('lost')} />
            <StatCard label="Wrong van" color="orange" {...stat('wrongVan')} />
            <StatCard label="In their van" color="green" {...stat('inPlace')} />
            <StatCard label="Not tracked" quiet hint="No tag, never seen by a van, or its readings could not be loaded" {...stat('untracked')} />
        </StatRow>
        {(firstLoad || rows.length > 0) && <ToolSearchRow label="Search tools" placeholder="Search tools" query={query} onQuery={setQuery}
            shown={shown.length} total={rows.length} filterName={filter ? FILTER_NAME[filter] : undefined} onClearFilter={() => setFilter(null)} />}
        {firstLoad ? <ToolListLoading />
            : !rows.length ? (catalog.error ? null : <EmptyState icon={<Tag size={22} />} title="No tools yet"
                action={<Button variant="light" leftSection={<Tag size={15} />} onClick={() => navigate({ page: 'tags' })}>Go to RFID tags</Button>}>
                Register a tag, then name its tool.
            </EmptyState>)
            : !shown.length ? <NoToolsMatch onClear={() => { setQuery(''); setFilter(null); }} />
            : <ToolsTable rows={shown} now={now} />}
    </Page>;
}

function ToolsTable({ rows, now }: { rows: Row[]; now: number }) {
    return <ToolTable head={<>
        <ToolTh>Tool</ToolTh>
        <ToolTh className="w-px">Status</ToolTh>
        <ToolTh>Last seen</ToolTh>
        <ToolTh>Belongs in</ToolTh>
        <ToolTh className="w-px"><span className="visually-hidden">Map</span></ToolTh>
    </>}>
        {GROUPS.map(group => {
            const items = rows.filter(row => group.kinds.includes(row.status.kind));
            // The heading names the status, so its rows show just the status icon; "Not tracked" covers several, so keeps the words.
            const compact = group.kinds.length === 1;
            return items.length > 0 && <ToolGroup key={group.label} label={group.label} count={items.length} colSpan={5}>
                {items.map(row => <ToolRow key={row.tool.id} {...row} now={now} compact={compact} />)}
            </ToolGroup>;
        })}
    </ToolTable>;
}

function ToolRow({ tool, status, now, compact }: Row & { now: number; compact: boolean }) {
    return <ToolTr>
        <ToolNameCell tool={tool} status={status} meta={whereNowText(status, tool.deviceCn, now)} href={mapHref(tool, status)} compact={compact} />
        <ToolTd className={WIDE}><ToolStatusBadge status={status} compact={compact} /></ToolTd>
        <ToolTd className={WIDE}><LastSeen status={status} home={tool.deviceCn} now={now} /></ToolTd>
        <ToolTd className={WIDE}><BelongsIn van={tool.deviceCn} /></ToolTd>
        <ToolTd className="w-px text-right"><ShowOnMap tool={tool} status={status} /></ToolTd>
    </ToolTr>;
}
