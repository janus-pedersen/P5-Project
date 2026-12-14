import { useMemo, useState } from 'react';
import { Map as MapIcon, Radio, Tag, Truck, Wrench, type LucideIcon } from 'lucide-react';
import { useFleetData } from './data/FleetData';
import { usePhone } from './hooks/useMediaQuery';
import { NEEDS_ATTENTION, toolStatus } from './lib/toolStatus';
import { vanInventory } from './lib/vanInventory';
import { NavSlotContext } from './components/NavSlot';
import { Badge, cn, IconBox } from './components/ui';
import { routeHref, useRoute, type Page } from './router';
import { FleetPage } from './pages/FleetPage';
import { MapPage } from './pages/MapPage';
import { TagsPage } from './pages/TagsPage';
import { ToolsPage } from './pages/ToolsPage';
import { TripPage } from './pages/TripPage';
import { VanPage } from './pages/VanPage';

/** `short` is the label in the phone's tab bar, where there is room for one word. */
interface NavItem { page: Page; label: string; short: string; icon: LucideIcon }
const NAV: NavItem[] = [
    { page: 'tools', label: 'Company tools', short: 'Tools', icon: Wrench },
    { page: 'fleet', label: 'Fleet', short: 'Fleet', icon: Truck },
    { page: 'tags', label: 'RFID tags', short: 'Tags', icon: Tag },
    { page: 'map', label: 'Map', short: 'Map', icon: MapIcon }
];

interface Count { value: number; label: string }

export function App() {
    const route = useRoute();
    // Phones get a top bar and a tab bar at the bottom; wider screens the menu on the left.
    const phone = usePhone();
    const { catalog, fleet } = useFleetData();
    const [navSlot, setNavSlot] = useState<HTMLDivElement | null>(null);
    // A van's page is opened from Fleet, so Fleet stays highlighted there; a trip is shown on the map.
    const activePage: Page = route.page === 'van' ? 'fleet' : route.page === 'trip' ? 'map' : route.page;
    const attention = catalog.tools.filter(tool => NEEDS_ATTENTION.includes(toolStatus(tool, catalog.events[tool.id], catalog.failedIds.includes(tool.id)).kind)).length;
    // Counted the same way as on the Fleet page. Only problems get a number, so a red badge always means "go look".
    const vansMissing = useMemo(() => fleet.devices.filter(device =>
        vanInventory(device.id, catalog.tools, catalog.events, catalog.failedIds, Infinity).some(row => row.status === 'missing')).length,
    [fleet.devices, catalog.tools, catalog.events, catalog.failedIds]);
    const counts: Partial<Record<Page, Count>> = {
        tools: attention ? { value: attention, label: `${attention} tools not where they belong` } : undefined,
        fleet: vansMissing ? { value: vansMissing, label: `${vansMissing} ${vansMissing === 1 ? 'van is' : 'vans are'} missing tools` } : undefined
    };

    return <>
        {/* Phones: just the name of the app on top. The van page's sticky table headers sit right under it (max-md:top-12). */}
        <header className="fixed inset-x-0 top-0 z-[110] flex h-12 items-center border-b border-line bg-surface px-4 md:hidden">
            <Brand />
        </header>
        <aside className="fixed bottom-0 left-0 top-0 z-[100] flex w-[232px] flex-col border-r border-line bg-surface p-3 max-md:hidden">
            <div className="mb-4 px-1.5 pt-1"><Brand /></div>
            <nav aria-label="Pages" className="shrink-0">
                {NAV.map(({ page, label, icon: Icon }) => {
                    const count = counts[page];
                    const active = activePage === page;
                    return <a key={page} href={routeHref({ page } as never)} aria-current={active ? 'page' : undefined}
                        className={cn('mb-0.5 flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium no-underline transition-colors',
                            active ? 'bg-primary-soft text-primary-text' : 'text-fg hover:bg-hover')}>
                        <Icon size={18} className="shrink-0" aria-hidden />
                        <span className="min-w-0 flex-1 truncate">{label}</span>
                        {count && <><Badge size="sm" variant="filled" tone="red" aria-hidden>{count.value}</Badge><span className="visually-hidden">, {count.label}</span></>}
                    </a>;
                })}
            </nav>
            {/* Pages can fill the rest of the menu with their own controls, such as the map's missing tools. Hidden while empty. */}
            <div ref={setNavSlot} className="flex min-h-0 flex-1 flex-col overflow-hidden empty:hidden" />
        </aside>
        <nav aria-label="Pages"
            className="fixed inset-x-0 bottom-0 z-[100] grid h-[calc(3.5rem+env(safe-area-inset-bottom))] grid-cols-4 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
            {NAV.map(({ page, short, icon: Icon }) => {
                const count = counts[page];
                const active = activePage === page;
                return <a key={page} href={routeHref({ page } as never)} aria-current={active ? 'page' : undefined}
                    className={cn('flex flex-col items-center justify-center gap-1 text-[11px] font-medium leading-none no-underline',
                        active ? 'text-primary-text' : 'text-dimmed')}>
                    <span className="relative flex">
                        <Icon size={22} strokeWidth={active ? 2.25 : 2} aria-hidden />
                        {/* The count sits on the icon's top right corner, like an app badge. */}
                        {count && <span aria-hidden
                            className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red px-1 text-[10px] font-bold tabular-nums text-white ring-2 ring-surface">
                            {count.value}
                        </span>}
                    </span>
                    <span>{short}</span>
                    {count && <span className="visually-hidden">, {count.label}</span>}
                </a>;
            })}
        </nav>
        <NavSlotContext.Provider value={phone ? null : navSlot}>
        {/* On phones the padding keeps content clear of the top bar and the tab bar. The map fills exactly the space between them,
            so its floating controls sit above the tab bar. */}
        <main className={cn('bg-canvas md:pl-[232px] max-md:pb-[calc(3.5rem+env(safe-area-inset-bottom))] max-md:pt-12', activePage === 'map' ? 'h-dvh' : 'min-h-dvh')}>
            {route.page === 'tools' && <ToolsPage />}
            {route.page === 'fleet' && <FleetPage />}
            {route.page === 'van' && <VanPage key={route.vanId} vanId={route.vanId} tab={route.tab} />}
            {route.page === 'tags' && <TagsPage />}
            {route.page === 'map' && <MapPage focus={route.focus} />}
            {route.page === 'trip' && <TripPage vanId={route.vanId} time={route.time} />}
        </main>
        </NavSlotContext.Provider>
    </>;
}

function Brand() {
    return <div className="flex items-center gap-2.5">
        <IconBox size={30}><Radio size={17} /></IconBox>
        <span className="font-bold text-strong">RFID Fleet</span>
    </div>;
}
