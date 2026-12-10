import { useState, type CSSProperties } from 'react';
import { ChevronRight, MapPin, Search, Truck } from 'lucide-react';
import { Page } from '../components/Page';
import { HealthMark, useNow, vanMotion } from '../components/fleet/vanInfo';
import { Alert, Badge, Button, Card, CloseButton, cn, EmptyState, IconBox, Progress, Skeleton, TextField, toneColor, toneSoftColor, Tooltip, type Tone } from '../components/ui';
import { useFleetData } from '../data/FleetData';
import { usePhone } from '../hooks/useMediaQuery';
import { deviceHealth } from '../lib/deviceHealth';
import type { Device } from '../lib/devices';
import { fullWhen, shortWhen } from '../lib/format';
import { vanInventory } from '../lib/vanInventory';
import { routeHref } from '../router';

interface ToolCount { onBoard: number; missing: number; expected: number }
type Filter = 'missing' | 'offline' | 'driving';
const FILTERS: { key: Filter; label: string; tone: Tone }[] = [
    { key: 'missing', label: 'With missing tools', tone: 'red' },
    { key: 'offline', label: 'Offline', tone: 'gray' },
    { key: 'driving', label: 'Driving', tone: 'blue' }
];
const byName = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });

/** Fleet: every van, whether its tools are on board, where it is, and a way into its inventory. */
export function FleetPage() {
    const { fleet, catalog } = useFleetData();
    const [query, setQuery] = useState('');
    const [filter, setFilter] = useState<Filter | null>(null);
    const now = useNow();
    const phone = usePhone();
    const counts = new Map<string, ToolCount>(fleet.devices.map(device => {
        const rows = vanInventory(device.id, catalog.tools, catalog.events, catalog.failedIds, Infinity);
        const onBoard = rows.filter(row => row.status === 'onBoard').length;
        const missing = rows.filter(row => row.status === 'missing').length;
        return [device.id, { onBoard, missing, expected: rows.filter(row => row.status !== 'extra').length }];
    }));
    const missingIn = (device: Device) => counts.get(device.id)?.missing ?? 0;
    const is: Record<Filter, (device: Device) => boolean> = {
        missing: device => missingIn(device) > 0,
        offline: device => deviceHealth(device, now).level === 'offline',
        driving: device => vanMotion(device.points.at(-1), now)?.startsWith('Driving') ?? false
    };
    const search = query.trim().toLowerCase();
    // Vans with missing tools first, as those need someone to act.
    const vans = fleet.devices.filter(device => device.id.toLowerCase().includes(search) && (!filter || is[filter](device)))
        .sort((a, b) => missingIn(b) - missingIn(a) || byName(a.id, b.id));
    const countsLoading = catalog.loading && !catalog.tools.length;
    const toggle = (key: Filter | null) => setFilter(current => current === key ? null : key);
    const clear = () => { setQuery(''); setFilter(null); };

    return <Page title="Fleet" subtitle="Every van, whether its tools are on board, and where it is." hideSubtitleOnPhone>
        {fleet.error && <Alert tone="red" title="Could not load the vans">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
                <span className="min-w-0">{fleet.error}</span>
                <Button size="xs" variant="outline" className="text-red-text" onClick={() => void fleet.refresh()} loading={fleet.loading}>Try again</Button>
            </div>
        </Alert>}
        {catalog.error && <Alert tone="yellow">Tool counts may be off: {catalog.error}</Alert>}
        {fleet.devices.length > 0 && <div className="flex flex-col gap-3">
            <TextField className="max-w-[420px] max-md:max-w-none" aria-label="Search vans" placeholder="Search vans" leftSection={<Search size={16} />}
                value={query} onChange={event => setQuery(event.currentTarget.value)}
                rightSection={query && <CloseButton size="sm" aria-label="Clear search" onClick={() => setQuery('')} />} />
            <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
                <FilterChip label="All vans" count={fleet.devices.length} active={!filter} onClick={() => setFilter(null)} />
                {FILTERS.map(({ key, label, tone }) => <FilterChip key={key} label={label} tone={tone} active={filter === key} onClick={() => toggle(key)}
                    count={key === 'missing' && countsLoading ? undefined : fleet.devices.filter(is[key]).length} />)}
            </div>
        </div>}
        {fleet.loading && !fleet.devices.length
            ? phone
                ? <Card className="divide-y divide-line">{[0, 1, 2].map(index => <div key={index} className="flex h-[72px] items-center gap-3 px-3"><Skeleton className="size-10 rounded-lg" /><Skeleton className="h-4 flex-1" /></div>)}</Card>
                : <div className={GRID}>{[0, 1, 2].map(index => <Skeleton key={index} className="h-[134px] rounded-lg" />)}</div>
            : !fleet.devices.length
                ? !fleet.error && <EmptyState icon={<Truck size={24} />} title="No vans yet">
                    A van shows up here once its RFID reader has connected to the server.
                </EmptyState>
                : !vans.length
                    ? <EmptyState icon={<Search size={24} />} title="No vans match" action={<Button variant="outline" onClick={clear}>Show all vans</Button>}>
                        <span className="[overflow-wrap:anywhere]">{search ? `No van matches “${query.trim()}”${filter ? ' with this filter' : ''}.` : 'No van fits this filter right now.'}</span>
                    </EmptyState>
                    : phone
                        ? <Card as="ul" className="divide-y divide-line overflow-hidden">{vans.map(device =>
                            <VanRow key={device.id} device={device} now={now} count={counts.get(device.id)} countsLoading={countsLoading} />)}</Card>
                        : <div className={GRID}>{vans.map(device =>
                            <VanCard key={device.id} device={device} now={now} count={counts.get(device.id)} countsLoading={countsLoading} />)}</div>}
    </Page>;
}

// As many 260px-wide cards per row as fit, stretched to fill it.
const GRID = 'grid grid-cols-[repeat(auto-fill,minmax(min(260px,100%),1fr))] gap-4';

/** A rounded toggle above the list: dot, label and count. Pressed shows only those vans. */
function FilterChip({ label, count, tone, active, onClick }: { label: string; count?: number; tone?: Tone; active: boolean; onClick: () => void }) {
    // --chip draws the dot and the pressed border; --chip-bg the pressed background.
    const vars = { '--chip': tone ? toneColor(tone) : 'var(--color-fg)', '--chip-bg': tone ? toneSoftColor(tone) : 'var(--color-hover)' } as CSSProperties;
    return <button type="button" aria-pressed={active} onClick={onClick} style={vars} className={cn(
        'inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-sm font-medium text-fg max-md:h-9',
        'transition-[border-color,background-color] duration-120 hover:border-(color:--chip) motion-reduce:transition-none',
        'aria-pressed:border-(color:--chip) aria-pressed:bg-(--chip-bg) aria-pressed:shadow-[inset_0_0_0_1px_var(--chip)]'
    )}>
        {tone && <span aria-hidden className="size-2 shrink-0 rounded-full bg-(--chip)" />}
        {label}
        {count !== undefined && <span className="tabular-nums text-dimmed">{count}</span>}
    </button>;
}

/** "Parked · 15:33" with the full date in a tooltip; driving in blue so a moving van stands out. */
function Whereabouts({ device, now }: { device: Device; now: number }) {
    const last = device.points.at(-1);
    if (!last) return <span>No GPS yet</span>;
    const motion = vanMotion(last, now);
    return <span>
        {motion && <><span className={cn(motion !== 'Parked' && 'font-medium text-blue-text')}>{motion}</span> · </>}
        <Tooltip label={`Last GPS fix ${fullWhen(last.timestamp)}`}><span>{shortWhen(last.timestamp, now)}</span></Tooltip>
    </span>;
}

const missingBadge = (missing: number) => <Badge tone="red" variant="filled">{missing} missing</Badge>;

/** Wide screens: the whole card opens the van's inventory, with "Show on map" as its own button in the corner. */
function VanCard({ device, now, count, countsLoading }: { device: Device; now: number; count?: ToolCount; countsLoading: boolean }) {
    const last = device.points.at(-1);
    const missing = count?.missing ?? 0;
    // The name is the link; its ::after stretches over the card so a click anywhere opens the inventory. The map button
    // and health tooltip sit above that layer (relative z-10), so the HTML has no link inside a link.
    return <Card as="article" aria-label={device.id} className={cn(
        'group relative flex min-h-[134px] flex-col gap-3 p-4 transition-[border-color,box-shadow] duration-120 motion-reduce:transition-none',
        'hover:border-primary/50 hover:shadow-sm has-[[data-card-link]:focus-visible]:outline-2 has-[[data-card-link]:focus-visible]:outline-offset-2 has-[[data-card-link]:focus-visible]:outline-primary'
    )}>
        <div className="flex items-center gap-3">
            <IconBox variant="light" tone="gray" size={36} className="rounded-lg"><Truck size={20} /></IconBox>
            <div className="flex min-w-0 flex-1 items-center gap-1.5">
                <h2 className="min-w-0 truncate text-base font-semibold leading-tight text-strong" title={device.id}>
                    <a href={routeHref({ page: 'van', vanId: device.id })} data-card-link className="no-underline outline-none after:absolute after:inset-0 after:rounded-[inherit]">{device.id}</a>
                </h2>
                <HealthMark device={device} now={now} focusable className="relative z-10" />
            </div>
            {last && <Tooltip label="Show on map">
                <a href={routeHref({ page: 'map', focus: { kind: 'vehicle', id: device.id } })} aria-label={`Show ${device.id} on map`}
                    className="relative z-10 -mr-1 -mt-1 inline-flex size-8 shrink-0 items-center justify-center self-start rounded-md border border-line bg-surface text-fg hover:bg-hover">
                    <MapPin size={16} />
                </a>
            </Tooltip>}
        </div>

        <div>
            {countsLoading ? <p className="text-sm text-dimmed">Counting tools…</p>
                : !count?.expected ? <p className="text-sm text-dimmed">No tools on its list yet</p>
                    : <>
                        <div className="mb-1.5 flex items-center justify-between gap-2.5">
                            <span className="text-sm">{count.onBoard} of {count.expected} tools on board</span>
                            {missing > 0 && missingBadge(missing)}
                        </div>
                        {/* Neutral on purpose: the badge already says something is missing, the bar just shows how full the van is. */}
                        <Progress value={(count.onBoard / count.expected) * 100} tone="green" className="bg-gray-soft"
                            aria-label={`${count.onBoard} of ${count.expected} tools on board`} />
                    </>}
        </div>

        <div className="mt-auto flex items-center justify-between gap-2 text-xs text-dimmed">
            <span className="min-w-0"><Whereabouts device={device} now={now} /></span>
            <span aria-hidden className="flex shrink-0 items-center gap-0.5 font-medium transition-colors group-hover:text-fg">Inventory <ChevronRight size={14} /></span>
        </div>
    </Card>;
}

/** Phones: one row per van, the whole row opens its inventory. */
function VanRow({ device, now, count, countsLoading }: { device: Device; now: number; count?: ToolCount; countsLoading: boolean }) {
    const missing = count?.missing ?? 0;
    const tools = countsLoading ? 'Counting tools…' : count?.expected ? `${count.onBoard} of ${count.expected} on board` : 'No tools listed';
    return <li>
        <a href={routeHref({ page: 'van', vanId: device.id })} className="flex min-h-[72px] items-center gap-3 px-3 py-2.5 no-underline active:bg-hover">
            <IconBox variant="light" tone="gray" size={40} className="rounded-lg"><Truck size={20} /></IconBox>
            <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-center gap-1.5">
                    <span className="min-w-0 truncate text-sm font-semibold text-strong">{device.id}</span>
                    <HealthMark device={device} now={now} />
                </div>
                <div className="mt-0.5 truncate text-xs text-dimmed">{tools} · <Whereabouts device={device} now={now} /></div>
            </div>
            {missing > 0 && missingBadge(missing)}
            <ChevronRight size={18} className="shrink-0 text-dimmed" aria-hidden />
        </a>
    </li>;
}
