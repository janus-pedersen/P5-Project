import { useState } from 'react';
import { Cpu, MapPin, PackageOpen, Search, Truck, Wrench } from 'lucide-react';
import { Page } from '../components/Page';
import { Firmware, HealthBadge, useNow, vanMotion } from '../components/fleet/vanInfo';
import { Alert, Badge, Button, Card, cn, IconBox, Progress, Skeleton, TextField, Tooltip } from '../components/ui';
import { useFleetData } from '../data/FleetData';
import type { Device } from '../lib/devices';
import { fullWhen, shortWhen } from '../lib/format';
import { vanInventory } from '../lib/vanInventory';
import { routeHref } from '../router';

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
        {fleet.devices.length > 0 && <TextField className="max-w-[360px] max-md:max-w-none" aria-label="Search vans" placeholder="Search vans" leftSection={<Search size={16} />}
            value={query} onChange={event => setQuery(event.currentTarget.value)} />}
        {fleet.error && <Alert tone="red" title="Could not load the vans">
            <p className="mb-2.5">{fleet.error}</p>
            <Button size="xs" variant="outline" className="text-red-text" onClick={() => void fleet.refresh()}>Try again</Button>
        </Alert>}
        {catalog.error && <Alert tone="yellow">Tool counts may be off: {catalog.error}</Alert>}
        {fleet.loading && !fleet.devices.length
            ? <div className={GRID}>{[0, 1, 2].map(index => <Skeleton key={index} className="h-[230px] rounded-lg" />)}</div>
            : !fleet.devices.length
                ? !fleet.error && <Card className="flex flex-col items-center p-8 text-center">
                    <IconBox variant="light" tone="gray" size={48} round className="mb-3"><Truck size={24} /></IconBox>
                    <p className="font-semibold">No vans yet</p>
                    <p className="text-sm text-dimmed">A van shows up here once its RFID reader has connected to the server.</p>
                </Card>
                : !vans.length
                    ? <p className="text-sm text-dimmed">No van matches “{query.trim()}”.</p>
                    : <div className={GRID}>{vans.map(device =>
                        <VanCard key={device.id} device={device} now={now} count={counts.get(device.id)} countsLoading={catalog.loading && !catalog.tools.length} />)}</div>}
    </Page>;
}

// As many 300px-wide cards per row as fit, stretched to fill it; one full-width card on a phone.
const GRID = 'grid grid-cols-[repeat(auto-fill,minmax(min(300px,100%),1fr))] gap-4';

function VanCard({ device, now, count, countsLoading }: { device: Device; now: number; count?: ToolCount; countsLoading: boolean }) {
    const last = device.points.at(-1);
    const motion = vanMotion(last, now);
    const missing = count?.missing ?? 0;
    return <Card as="article" className={cn('flex flex-col gap-3.5 p-4', missing && 'border-l-4 border-l-red')} aria-label={device.id}>
        <div className="flex items-center gap-3">
            <IconBox variant="light" size={36} className="rounded-lg"><Truck size={20} /></IconBox>
            <h2 className="min-w-0 flex-1 text-base font-bold leading-tight [overflow-wrap:anywhere]">{device.id}</h2>
            <HealthBadge device={device} now={now} />
        </div>

        <div>
            {countsLoading ? <p className="text-sm text-dimmed">Counting tools…</p>
                : !count?.expected ? <p className="text-sm text-dimmed">No tools on its list yet</p>
                    : <>
                        <div className="mb-1.5 flex items-center justify-between gap-2.5">
                            <span className="text-sm font-semibold">{count.onBoard} of {count.expected} tools on board</span>
                            {missing > 0 && <Badge tone="red" variant="filled">{missing} missing</Badge>}
                        </div>
                        <Progress value={(count.onBoard / count.expected) * 100} tone={missing ? 'red' : 'green'}
                            aria-label={`${count.onBoard} of ${count.expected} tools on board`} />
                    </>}
        </div>

        {/* The icons sit on the first line of text, so they line up even when the text wraps. */}
        <div className="flex flex-col gap-1.5 text-sm">
            <div className="flex items-start gap-2">
                <MapPin size={16} className="mt-0.5 shrink-0 text-dimmed" aria-hidden />
                {last ? <span>
                    {motion && <><span className={cn('font-semibold', motion !== 'Parked' && 'text-blue-text')}>{motion}</span> · </>}
                    <Tooltip label={fullWhen(last.timestamp)}><span className="text-dimmed">GPS {shortWhen(last.timestamp, now)}</span></Tooltip>
                </span> : <span className="text-dimmed">No GPS yet</span>}
            </div>
            <div className="flex items-start gap-2">
                <Cpu size={16} className="mt-0.5 shrink-0 text-dimmed" aria-hidden />
                <span><span className="text-dimmed">Firmware </span><Firmware device={device} /></span>
            </div>
        </div>

        <div className="mt-auto flex gap-2.5">
            <Button href={routeHref({ page: 'van', vanId: device.id })} leftSection={missing ? <PackageOpen size={16} /> : <Wrench size={16} />} className="min-w-0 flex-1">
                Inventory
            </Button>
            {last && <Button href={routeHref({ page: 'map', focus: { kind: 'vehicle', id: device.id } })} variant="outline" leftSection={<MapPin size={16} />}>
                Show on map
            </Button>}
        </div>
    </Card>;
}
