import { ActionIcon, Divider, Paper, Group, Tooltip } from '@mantine/core';
import { AlertCircle, Focus, Map as MapIcon, Minus, Plus, RefreshCw, Satellite, Tag, Truck, Wrench } from 'lucide-react';

interface Props { loading: boolean; error: string; hasVehicles: boolean; is3D: boolean; aerial: boolean; onToggleAerial: () => void; onTools: () => void; onFleet: () => void; onTags: () => void; onRefresh: () => void; onFocusVehicles: () => void; onZoomIn: () => void; onZoomOut: () => void; onToggleView: () => void }

export function MapToolbar({ loading, error, hasVehicles, is3D, aerial, onToggleAerial, onTools, onFleet, onTags, onRefresh, onFocusVehicles, onZoomIn, onZoomOut, onToggleView }: Props) {
    return <Paper className="map-toolbar" component="nav" aria-label="Map tools" shadow="md" radius="md" p={4} withBorder>
        <Group gap={2} wrap="nowrap" className="map-toolbar-actions">
            <Tooltip label="Company tools" position="top"><ActionIcon aria-label="Company tools" variant="subtle" color="gray" size="lg" onClick={onTools}><Wrench size={19} /></ActionIcon></Tooltip>
            <Tooltip label="Fleet" position="top"><ActionIcon aria-label="Fleet" variant="subtle" color="gray" size="lg" onClick={onFleet}><Truck size={19} /></ActionIcon></Tooltip>
            <Tooltip label="Tags" position="top"><ActionIcon aria-label="Tags" variant="subtle" color="gray" size="lg" onClick={onTags}><Tag size={19} /></ActionIcon></Tooltip>
            <Tooltip label="Refresh data" position="top"><ActionIcon aria-label="Refresh data" variant="subtle" color="gray" size="lg" loading={loading} onClick={onRefresh}><RefreshCw size={19} /></ActionIcon></Tooltip>
            {error && <Tooltip label={error} position="top" multiline w={240}><ActionIcon aria-label={`Data error: ${error}`} variant="subtle" color="gray" size="lg" onClick={onFleet}><AlertCircle size={19} /></ActionIcon></Tooltip>}
            <Divider orientation="vertical" h={24} mx={3} />
            <Tooltip label="Focus all vehicles" position="top"><ActionIcon aria-label="Focus all vehicles" variant="subtle" color="gray" size="lg" disabled={!hasVehicles} onClick={onFocusVehicles}><Focus size={19} /></ActionIcon></Tooltip>
            <Divider orientation="vertical" h={24} mx={3} />
            <Tooltip label="Zoom in" position="top"><ActionIcon aria-label="Zoom in" variant="subtle" color="gray" size="lg" onClick={onZoomIn}><Plus size={19} /></ActionIcon></Tooltip>
            <Tooltip label="Zoom out" position="top"><ActionIcon aria-label="Zoom out" variant="subtle" color="gray" size="lg" onClick={onZoomOut}><Minus size={19} /></ActionIcon></Tooltip>
            <Tooltip label={aerial ? 'Show street map' : 'Show aerial photo'} position="top"><ActionIcon aria-label={aerial ? 'Show street map' : 'Show aerial photo'} aria-pressed={aerial} variant="subtle" color="gray" size="lg" onClick={onToggleAerial}>{aerial ? <MapIcon size={19} /> : <Satellite size={19} />}</ActionIcon></Tooltip>
            <Tooltip label={is3D ? 'Switch to 2D view' : 'Switch to 3D view'} position="top"><ActionIcon aria-label={is3D ? 'Switch to 2D view' : 'Switch to 3D view'} variant="subtle" color="gray" size="lg" onClick={onToggleView}><span style={{ fontSize: 12, fontWeight: 700 }}>{is3D ? '2D' : '3D'}</span></ActionIcon></Tooltip>
        </Group>
    </Paper>;
}
