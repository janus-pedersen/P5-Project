import { useEffect, useState } from 'react';
import { Map as MapIcon, Menu as MenuIcon, Radio, Tag, Truck, Wrench, X, type LucideIcon } from 'lucide-react';
import { useFleetData } from './data/FleetData';
import { usePhone } from './hooks/useMediaQuery';
import { NEEDS_ATTENTION, toolStatus } from './lib/toolStatus';
import { NavSlotContext } from './components/NavSlot';
import { Badge, cn, IconBox, IconButton } from './components/ui';
import { routeHref, useRoute, type Page } from './router';
import { FleetPage } from './pages/FleetPage';
import { MapPage } from './pages/MapPage';
import { TagsPage } from './pages/TagsPage';
import { ToolsPage } from './pages/ToolsPage';
import { VanPage } from './pages/VanPage';

interface NavItem { page: Page; label: string; icon: LucideIcon }
const NAV: NavItem[] = [
    { page: 'tools', label: 'Company tools', icon: Wrench },
    { page: 'fleet', label: 'Fleet', icon: Truck },
    { page: 'tags', label: 'RFID tags', icon: Tag },
    { page: 'map', label: 'Map', icon: MapIcon }
];

export function App() {
    const route = useRoute();
    const [menuOpen, setMenuOpen] = useState(false);
    // The top bar with the menu button is only for phones; on wider screens the menu is always shown.
    const phone = usePhone();
    const { catalog, fleet } = useFleetData();
    const [navSlot, setNavSlot] = useState<HTMLDivElement | null>(null);
    // A van's inventory is opened from Fleet, so Fleet stays highlighted there.
    const activePage: Page = route.page === 'van' ? 'fleet' : route.page;
    const attention = catalog.tools.filter(tool => NEEDS_ATTENTION.includes(toolStatus(tool, catalog.events[tool.id], catalog.failedIds.includes(tool.id)).kind)).length;
    const counts: Partial<Record<Page, { value: number; filled: boolean; label: string }>> = {
        tools: attention ? { value: attention, filled: true, label: `${attention} tools not where they belong` } : undefined,
        fleet: fleet.devices.length ? { value: fleet.devices.length, filled: false, label: `${fleet.devices.length} vans` } : undefined
    };
    const drawerOpen = phone && menuOpen;

    // Turning a phone sideways can make the screen wide enough for the fixed menu; don't leave the drawer state behind.
    useEffect(() => { if (!phone) setMenuOpen(false); }, [phone]);
    // While the drawer is open: Escape closes it and the page behind it doesn't scroll.
    useEffect(() => {
        if (!drawerOpen) return;
        const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenuOpen(false); };
        document.addEventListener('keydown', onKey);
        const overflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; };
    }, [drawerOpen]);

    return <>
        <header className="fixed inset-x-0 top-0 z-[110] flex h-14 items-center gap-3 border-b border-line bg-surface px-4 md:hidden">
            <IconButton size="lg" variant="subtle" onClick={() => setMenuOpen(open => !open)} aria-label="Open menu" aria-expanded={drawerOpen} aria-controls="app-menu"
                className="-ml-1.5 text-fg">
                {drawerOpen ? <X size={22} /> : <MenuIcon size={22} />}
            </IconButton>
            <Brand />
        </header>
        {/* Dims the page behind the drawer on phones; a tap on it closes the drawer. */}
        <div aria-hidden onClick={() => setMenuOpen(false)}
            className={cn('fixed inset-0 top-14 z-[90] bg-black/45 transition-opacity duration-200 motion-reduce:transition-none md:hidden', !drawerOpen && 'pointer-events-none opacity-0')} />
        <aside id="app-menu"
            className={cn(
                'fixed bottom-0 left-0 top-0 z-[100] flex w-[232px] flex-col border-r border-line bg-surface p-3',
                // On phones it is a drawer under the top bar that slides in from the left; `invisible` keeps its links out of the tab order while shut.
                'max-md:top-14 max-md:w-[min(280px,85vw)] max-md:shadow-xl max-md:transition-[translate,visibility] max-md:duration-200 max-md:motion-reduce:transition-none',
                !drawerOpen && 'max-md:invisible max-md:-translate-x-full max-md:shadow-none'
            )}>
            <div className="mb-4 px-1.5 pt-1 max-md:hidden"><Brand /></div>
            <nav aria-label="Pages" className="shrink-0">
                {NAV.map(({ page, label, icon: Icon }) => {
                    const count = counts[page];
                    const active = activePage === page;
                    return <a key={page} href={routeHref({ page } as never)} onClick={() => setMenuOpen(false)} aria-current={active ? 'page' : undefined}
                        className={cn('mb-0.5 flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium no-underline transition-colors',
                            active ? 'bg-primary-soft text-primary-text' : 'text-fg hover:bg-hover')}>
                        <Icon size={18} className="shrink-0" aria-hidden />
                        <span className="min-w-0 flex-1 truncate">{label}</span>
                        {count && <Badge size="sm" variant={count.filled ? 'filled' : 'light'} tone={count.filled ? 'red' : 'gray'} aria-label={count.label}>{count.value}</Badge>}
                    </a>;
                })}
            </nav>
            {/* Pages can fill the rest of the menu with their own controls, such as the map's missing tools. Hidden while empty. */}
            <div ref={setNavSlot} className="flex min-h-0 flex-1 flex-col overflow-hidden empty:hidden" />
        </aside>
        <NavSlotContext.Provider value={phone ? null : navSlot}>
        <main className={cn('bg-canvas max-md:pt-14 md:pl-[232px]', route.page === 'map' ? 'h-dvh' : 'min-h-dvh')}>
            {route.page === 'tools' && <ToolsPage />}
            {route.page === 'fleet' && <FleetPage />}
            {route.page === 'van' && <VanPage key={route.vanId} vanId={route.vanId} />}
            {route.page === 'tags' && <TagsPage />}
            {route.page === 'map' && <MapPage focus={route.focus} />}
        </main>
        </NavSlotContext.Provider>
    </>;
}

function Brand() {
    return <div className="flex items-center gap-2.5">
        <IconBox size={30} className="rounded-lg"><Radio size={17} /></IconBox>
        <span className="font-bold">RFID Fleet</span>
    </div>;
}
