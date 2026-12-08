import { ActionIcon, Divider, Paper, Group, SegmentedControl, Stack, Text, Tooltip } from '@mantine/core';
import { AlertCircle, Focus, Map as MapIcon, Minus, Plus, RefreshCw, Satellite } from 'lucide-react';

interface ViewProps { loading: boolean; error: string; is3D: boolean; aerial: boolean; onToggleAerial: () => void; onRefresh: () => void; onToggleView: () => void }
interface ZoomProps { hasVehicles: boolean; onFocusVehicles: () => void; onZoomIn: () => void; onZoomOut: () => void }

/** All map buttons in one floating bar; used on phones, where there is no menu to hold the view settings. */
export function MapToolbar({ loading, error, hasVehicles, is3D, aerial, onToggleAerial, onRefresh, onFocusVehicles, onZoomIn, onZoomOut, onToggleView }: ViewProps & ZoomProps) {
    return <Paper className="map-toolbar" component="nav" aria-label="Map tools" shadow="md" radius="md" p={4} withBorder>
        <Group gap={2} wrap="nowrap" className="map-toolbar-actions">
            <Tooltip label="Refresh data" position="top"><ActionIcon aria-label="Refresh data" variant="subtle" color="gray" size="lg" loading={loading} onClick={onRefresh}><RefreshCw size={19} /></ActionIcon></Tooltip>
            {error && <Tooltip label={error} position="top" multiline w={240}><ActionIcon aria-label={`Data error: ${error}. Try again`} variant="subtle" color="red" size="lg" onClick={onRefresh}><AlertCircle size={19} /></ActionIcon></Tooltip>}
            <Divider orientation="vertical" h={24} mx={3} />
            <Tooltip label="Show all vans" position="top"><ActionIcon aria-label="Show all vans" variant="subtle" color="gray" size="lg" disabled={!hasVehicles} onClick={onFocusVehicles}><Focus size={19} /></ActionIcon></Tooltip>
            <Divider orientation="vertical" h={24} mx={3} />
            <Tooltip label="Zoom in" position="top"><ActionIcon aria-label="Zoom in" variant="subtle" color="gray" size="lg" onClick={onZoomIn}><Plus size={19} /></ActionIcon></Tooltip>
            <Tooltip label="Zoom out" position="top"><ActionIcon aria-label="Zoom out" variant="subtle" color="gray" size="lg" onClick={onZoomOut}><Minus size={19} /></ActionIcon></Tooltip>
            <Tooltip label={aerial ? 'Show street map' : 'Show aerial photo'} position="top"><ActionIcon aria-label={aerial ? 'Show street map' : 'Show aerial photo'} aria-pressed={aerial} variant="subtle" color="gray" size="lg" onClick={onToggleAerial}>{aerial ? <MapIcon size={19} /> : <Satellite size={19} />}</ActionIcon></Tooltip>
            <Tooltip label={is3D ? 'Switch to 2D view' : 'Switch to 3D view'} position="top"><ActionIcon aria-label={is3D ? 'Switch to 2D view' : 'Switch to 3D view'} variant="subtle" color="gray" size="lg" onClick={onToggleView}><span style={{ fontSize: 12, fontWeight: 700 }}>{is3D ? '2D' : '3D'}</span></ActionIcon></Tooltip>
        </Group>
    </Paper>;
}

/** Small zoom stack in the map's corner, for when the view settings live in the menu. */
export function MapZoomControls({ hasVehicles, onFocusVehicles, onZoomIn, onZoomOut }: ZoomProps) {
    return <Paper className="map-zoom" component="nav" aria-label="Zoom" shadow="md" radius="md" p={2} withBorder>
        <Stack gap={0}>
            <Tooltip label="Zoom in" position="left"><ActionIcon aria-label="Zoom in" variant="subtle" color="gray" size="lg" onClick={onZoomIn}><Plus size={18} /></ActionIcon></Tooltip>
            <Tooltip label="Zoom out" position="left"><ActionIcon aria-label="Zoom out" variant="subtle" color="gray" size="lg" onClick={onZoomOut}><Minus size={18} /></ActionIcon></Tooltip>
            <Divider my={2} />
            <Tooltip label="Show all vans" position="left"><ActionIcon aria-label="Show all vans" variant="subtle" color="gray" size="lg" disabled={!hasVehicles} onClick={onFocusVehicles}><Focus size={18} /></ActionIcon></Tooltip>
        </Stack>
    </Paper>;
}

/** Street/aerial, 2D/3D and refresh, docked in the left menu under the missing tools. */
export function MapViewSettings({ loading, error, is3D, aerial, onToggleAerial, onRefresh, onToggleView }: ViewProps) {
    return <section className="map-view-settings" aria-label="Map view">
        <Group gap={6} wrap="nowrap">
            <SegmentedControl size="xs" style={{ flex: 1 }} aria-label="Map type" value={aerial ? 'aerial' : 'street'} onChange={value => { if ((value === 'aerial') !== aerial) onToggleAerial(); }}
                data={[{ value: 'street', label: 'Street' }, { value: 'aerial', label: 'Aerial' }]} />
            <SegmentedControl size="xs" aria-label="View" value={is3D ? '3d' : '2d'} onChange={value => { if ((value === '3d') !== is3D) onToggleView(); }}
                data={[{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }]} />
            <Tooltip label={error || 'Refresh data'} multiline maw={240}>
                <ActionIcon aria-label={error ? `Data error: ${error}. Try again` : 'Refresh data'} variant="subtle" color={error ? 'red' : 'gray'} loading={loading} onClick={onRefresh}>
                    {error ? <AlertCircle size={16} /> : <RefreshCw size={16} />}
                </ActionIcon>
            </Tooltip>
        </Group>
        {error && <Text size="xs" c="red" mt={4} lineClamp={2}>{error}</Text>}
    </section>;
}
