import { AppShell, Badge, Burger, Group, NavLink, Text, ThemeIcon } from '@mantine/core';
import { useState } from 'react';
import { useDisclosure, useMediaQuery } from '@mantine/hooks';
import { Map as MapIcon, Radio, Tag, Truck, Wrench, type LucideIcon } from 'lucide-react';
import { useFleetData } from './data/FleetData';
import { NEEDS_ATTENTION, toolStatus } from './lib/toolStatus';
import { NavSlotContext } from './components/NavSlot';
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
    const [menuOpen, menu] = useDisclosure(false);
    // The top bar with the menu button is only for phones; on wider screens the menu is always shown.
    const phone = useMediaQuery('(max-width: 47.99em)', false, { getInitialValueInEffect: false });
    const { catalog, fleet } = useFleetData();
    const [navSlot, setNavSlot] = useState<HTMLDivElement | null>(null);
    // A van's inventory is opened from Fleet, so Fleet stays highlighted there.
    const activePage: Page = route.page === 'van' ? 'fleet' : route.page;
    const attention = catalog.tools.filter(tool => NEEDS_ATTENTION.includes(toolStatus(tool, catalog.events[tool.id], catalog.failedIds.includes(tool.id)).kind)).length;
    const counts: Partial<Record<Page, { value: number; color: string; label: string }>> = {
        tools: attention ? { value: attention, color: 'red', label: `${attention} tools not where they belong` } : undefined,
        fleet: fleet.devices.length ? { value: fleet.devices.length, color: 'gray', label: `${fleet.devices.length} vans` } : undefined
    };
    return <AppShell header={{ height: 56, collapsed: !phone }} navbar={{ width: 232, breakpoint: 'sm', collapsed: { mobile: !menuOpen } }} padding={0}
        classNames={{ header: 'app-header', navbar: 'app-navbar' }}>
        <AppShell.Header>
            <Group h="100%" px="md" gap="sm">
                <Burger opened={menuOpen} onClick={menu.toggle} size="sm" aria-label="Open menu" />
                <Brand />
            </Group>
        </AppShell.Header>
        <AppShell.Navbar p="sm">
            <AppShell.Section visibleFrom="sm" mb="md" px={6} pt={4}><Brand /></AppShell.Section>
            <AppShell.Section component="nav" aria-label="Pages">
                {NAV.map(({ page, label, icon: Icon }) => {
                    const count = counts[page];
                    return <NavLink key={page} href={routeHref({ page } as never)} label={label} active={activePage === page} onClick={menu.close}
                        leftSection={<Icon size={18} />} variant="light" className="app-nav-link" aria-current={activePage === page ? 'page' : undefined}
                        rightSection={count && <Badge size="sm" variant={count.color === 'red' ? 'filled' : 'light'} color={count.color} aria-label={count.label}>{count.value}</Badge>} />;
                })}
            </AppShell.Section>
            {/* Pages can fill the rest of the menu with their own controls, such as the map's missing tools. */}
            <AppShell.Section grow ref={setNavSlot} className="app-nav-slot" />
        </AppShell.Navbar>
        <NavSlotContext.Provider value={phone ? null : navSlot}>
        <AppShell.Main className={route.page === 'map' ? 'app-main app-main-map' : 'app-main'}>
            {route.page === 'tools' && <ToolsPage />}
            {route.page === 'fleet' && <FleetPage />}
            {route.page === 'van' && <VanPage key={route.vanId} vanId={route.vanId} />}
            {route.page === 'tags' && <TagsPage />}
            {route.page === 'map' && <MapPage focus={route.focus} />}
        </AppShell.Main>
        </NavSlotContext.Provider>
    </AppShell>;
}

function Brand() {
    return <Group gap="xs" wrap="nowrap">
        <ThemeIcon size={30} radius="md" aria-hidden><Radio size={17} /></ThemeIcon>
        <Text fw={700}>RFID Fleet</Text>
    </Group>;
}
