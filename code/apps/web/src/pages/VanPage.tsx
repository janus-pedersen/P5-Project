import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { ArrowLeft, Ellipsis, MapPin, PackagePlus, Plus, Search, Trash2 } from 'lucide-react';
import { AddToolModal } from '../components/fleet/AddToolModal';
import { Firmware, HealthBadge, useNow, vanMotion } from '../components/fleet/vanInfo';
import { Page } from '../components/Page';
import { BelongsIn, LoadError, mapHref, plural, ShowOnMap, StatCard, StatRow, ToolListLoading, ToolNameCell, ToolTable, ToolTd, ToolTh, ToolTr, WhereNow, whereNowText, WIDE } from '../components/ToolList';
import { ToolStatusBadge } from '../components/ToolStatusBadge';
import { Alert, Badge, Button, CloseButton, EmptyState, IconButton, LinkButton, Menu, MenuItem, Modal, Spinner, TextField, TextLink, Tooltip } from '../components/ui';
import { useFleetData } from '../data/FleetData';
import { fullWhen, shortWhen } from '../lib/format';
import { toolStatus, type ToolStatus, type ToolStatusKind } from '../lib/toolStatus';
import { setToolVan, type Tool } from '../lib/tools';
import { navigate, routeHref } from '../router';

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
    const back = <TextLink href={routeHref({ page: 'fleet' })} className="mb-2 inline-flex items-center gap-1 text-sm"><ArrowLeft size={15} aria-hidden />Fleet</TextLink>;

    if (!device) {
        if (fleet.loading) return <Page back={back} title={vanId}><div className="flex justify-center py-8 text-primary-text"><Spinner size={36} label="Loading the van" /></div></Page>;
        return <Page back={back} title={vanId}>
            {fleet.error
                ? <LoadError title="Could not load the vans" message={fleet.error} onRetry={() => void fleet.refresh()} />
                : <Alert tone="gray" title="This van wasn’t found">
                    There’s no van called “{vanId}”. It may have been renamed or removed. <TextLink href={routeHref({ page: 'fleet' })}>Go back to the fleet</TextLink>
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
    // Hidden when there is nothing to show, unless it is the chosen filter.
    const showUntracked = count('untracked') > 0 || filter === 'untracked';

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

    // What a technician wants first: is the van working and where is it ("Online · Parked · GPS 15:45"); firmware last.
    const motion = vanMotion(lastPoint, now);
    const facts: ReactNode[] = [
        motion && <span className="text-fg">{motion}</span>,
        lastPoint && <Tooltip label={fullWhen(lastPoint.timestamp)}><span className="text-fg">GPS {shortWhen(lastPoint.timestamp, now)}</span></Tooltip>,
        <span>Firmware <Firmware device={device} /></span>
    ].filter(Boolean);
    const subtitle = <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-1">
        <HealthBadge device={device} now={now} />
        {facts.map((fact, index) => <Fragment key={index}>{index > 0 && <span aria-hidden>·</span>}{fact}</Fragment>)}
    </span>;
    // Page gives these a row of their own on phones and shares its width between them.
    const actions = <>
        {lastPoint && <Button href={routeHref({ page: 'map', focus: { kind: 'vehicle', id: vanId } })} variant="outline" leftSection={<MapPin size={16} />}>Show on map</Button>}
        <Button leftSection={<Plus size={16} />} onClick={() => setAdding(true)}>Add tool</Button>
    </>;

    return <Page back={back} title={vanId} subtitle={subtitle} actions={actions}>
        {error && <Alert tone="red" role="alert" onClose={() => setError('')}>{error}</Alert>}
        {catalog.error && <LoadError message={catalog.error} onRetry={() => void catalog.refresh()} />}

        {(firstLoad || belonging.length > 0) && <StatRow label="Filter this van’s tools by status" className={showUntracked ? 'grid-cols-4' : 'grid-cols-3'}>
            <StatCard label="All tools" value={belonging.length} loading={firstLoad} active={!filter} onClick={() => setFilter(null)} />
            <StatCard label="Missing" value={count('missing')} color="red" loading={firstLoad} active={filter === 'missing'} onClick={() => toggle('missing')}
                hint="Taken out of the van, or seen in another van" />
            <StatCard label="In the van" value={count('here')} color="green" loading={firstLoad} active={filter === 'here'} onClick={() => toggle('here')} />
            {showUntracked && <StatCard label="Not tracked" value={count('untracked')} loading={firstLoad} active={filter === 'untracked'} onClick={() => toggle('untracked')} quiet
                hint="No tag, never seen by a van, or its readings could not be loaded" />}
        </StatRow>}

        {(firstLoad || belonging.length + extras.length > 0) && <div className="flex flex-wrap items-center gap-3">
            <TextField className="max-w-[420px] flex-[1_1_260px] max-md:max-w-none" aria-label="Search this van’s tools" placeholder="Search by name or tag" leftSection={<Search size={16} />} value={query}
                onChange={event => setQuery(event.currentTarget.value)}
                rightSection={query && <CloseButton size="sm" aria-label="Clear search" onClick={() => setQuery('')} />} />
            {(filter || search) && <p className="text-sm text-dimmed">
                Showing {shown.length} of {plural(belonging.length, 'tool')}{filter && <> · {FILTER_NAME[filter]} <LinkButton onClick={() => setFilter(null)}>Show all</LinkButton></>}
            </p>}
        </div>}

        {firstLoad ? <ToolListLoading />
            : !belonging.length ? <EmptyState icon={<PackagePlus size={24} />} title="No tools on this van’s list yet"
                action={<Button leftSection={<Plus size={16} />} onClick={() => setAdding(true)}>Add tool</Button>}>
                Add the tools that should always be in {vanId}. Then you can see at a glance if one is missing.
            </EmptyState>
            : !shown.length ? <EmptyState icon={<Search size={22} />} title="No tools match"
                action={<Button variant="light" size="xs" onClick={() => { setQuery(''); setFilter(null); }}>Clear search and filter</Button>}>
                Try another search{filter ? ' or show all tools' : ''}.
            </EmptyState>
            : <ToolTable head={<>
                <ToolTh>Tool</ToolTh>
                <ToolTh>Status</ToolTh>
                <ToolTh>Where now</ToolTh>
                <ToolTh className="w-px"><span className="visually-hidden">Actions</span></ToolTh>
            </>}><tbody>{shown.map(({ tool, status }) => {
                const saving = savingId === tool.id;
                const map = mapHref(tool, status);
                return <ToolTr key={tool.id}>
                    <ToolNameCell tool={tool} status={status} meta={whereNowText(status, vanId, now, true)} href={map} />
                    <ToolTd className={WIDE}><ToolStatusBadge status={status} pill /></ToolTd>
                    <ToolTd className={WIDE}><WhereNow status={status} home={vanId} now={now} /></ToolTd>
                    <ToolTd className="w-px">
                        {/* One ⋯ menu for everything, so removing isn't a second "✕" next to a red status. Phones open
                            the map by tapping the row, so they leave out the pin to give the name room. */}
                        <div className="flex items-center justify-end gap-1">
                            <ShowOnMap tool={tool} status={status} className="max-md:hidden" />
                            <Menu trigger={<IconButton aria-label={`More for ${tool.name}`} loading={saving} disabled={savingId !== null && !saving}><Ellipsis size={17} /></IconButton>}>
                                {map && <MenuItem leftSection={<MapPin size={15} />} onClick={() => navigate({ page: 'map', focus: { kind: 'tool', id: tool.id } })}>Show on map</MenuItem>}
                                <MenuItem tone="red" leftSection={<Trash2 size={15} />} onClick={() => setRemoving(tool)}>Remove from this van…</MenuItem>
                            </Menu>
                        </div>
                    </ToolTd>
                </ToolTr>;
            })}</tbody></ToolTable>}

        {shownExtras.length > 0 && <section>
            <div className="mb-0.5 flex items-center gap-2">
                <span className="size-2 shrink-0 rounded-full bg-orange" aria-hidden />
                <h2 className="text-base font-semibold text-strong">In this van but belongs elsewhere</h2>
                <Badge size="sm" tone="gray">{shownExtras.length}</Badge>
            </div>
            <p className="mb-2 text-xs text-dimmed">The van’s reader sees these tools, but they aren’t on its list.</p>
            <ToolTable head={<>
                <ToolTh>Tool</ToolTh>
                <ToolTh>Status</ToolTh>
                <ToolTh>Belongs in</ToolTh>
                <ToolTh className="w-px"><span className="visually-hidden">Actions</span></ToolTh>
            </>}><tbody>{shownExtras.map(({ tool, status }) => <ToolTr key={tool.id}>
                <ToolNameCell tool={tool} status={status} meta={tool.deviceCn ? `Belongs in ${tool.deviceCn}` : 'Not on any van’s list'} />
                <ToolTd className={WIDE}><ToolStatusBadge status={status} pill /></ToolTd>
                <ToolTd className={WIDE}><BelongsIn van={tool.deviceCn} /></ToolTd>
                <ToolTd className="w-px text-right">
                    <Tooltip label={tool.deviceCn ? `Moves it off ${tool.deviceCn}’s list and onto this van’s` : 'Puts it on this van’s list'}>
                        <Button size="compact" variant="light" aria-label={`Add ${tool.name} to this van`} leftSection={<Plus size={14} />} loading={savingId === tool.id} disabled={savingId !== null && savingId !== tool.id}
                            onClick={() => void assign(tool.id, vanId)}>
                            {/* On phones the button says just "Add", so the tool name has room. */}
                            <span className="max-md:hidden">Add to this van</span><span className="hidden max-md:inline">Add</span>
                        </Button>
                    </Tooltip>
                </ToolTd>
            </ToolTr>)}</tbody></ToolTable>
        </section>}

        <AddToolModal opened={adding} onClose={() => setAdding(false)} vanId={vanId} tools={catalog.tools} onChanged={catalog.refresh} />

        <Modal opened={removing !== null} onClose={() => { if (!savingId) setRemoving(null); }} title="Remove from this van?" dismissible={!savingId}>
            <div className="flex flex-col gap-4 text-sm">
                <p>“{removing?.name}” will no longer belong in {vanId}, so it stops showing as missing here.</p>
                <p className="text-dimmed">The tool itself is kept, with its tag and history. You can add it to a van again at any time.</p>
                <div className="flex justify-end gap-2.5 max-md:*:flex-1">
                    <Button variant="outline" onClick={() => setRemoving(null)} disabled={savingId !== null}>Keep it</Button>
                    <Button tone="red" loading={savingId !== null} onClick={() => void confirmRemove()}>Remove from van</Button>
                </div>
            </div>
        </Modal>
    </Page>;
}
