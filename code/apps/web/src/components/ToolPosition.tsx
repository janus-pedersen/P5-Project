import { Badge, Group, Text, Tooltip, UnstyledButton } from '@mantine/core';
import { Clock, LogOut, Map as MapIcon, MapPin, Truck } from 'lucide-react';
import type { Device } from '../lib/devices';
import { devicePositionAtTime } from '../lib/routePlayback';
import type { ToolEvent } from '../lib/tools';
import { latestReport } from '../lib/vanInventory';

/** Where a tool is at the selected time: in the van that last reported it inside, or where it was last taken out. */
export function toolPlace(events: ToolEvent[], devices: Device[], time: number) {
    const last = latestReport(events, time);
    if (!last) return undefined;
    const inVan = last.kind !== 'REMOVED';
    const van = inVan ? devices.find(device => device.id === last.deviceId) : undefined;
    const spot = (van && devicePositionAtTime(van, time)) ?? last.position;
    return { last, inVan, spot };
}

/** Time only for today, otherwise a short date and time. */
function shortTime(timestamp: number) {
    const date = new Date(timestamp);
    return date.toDateString() === new Date().toDateString()
        ? date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : date.toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
}

interface Props { events: ToolEvent[]; devices: Device[]; time: number; loading: boolean; failed: boolean; name: string; onShow: (position: [number, number]) => void }

export function ToolPosition({ events, devices, time, loading, failed, name, onShow }: Props) {
    if (loading) return <Text size="sm" c="dimmed">Loading…</Text>;
    if (failed) return <Text size="sm" c="dimmed">Unknown</Text>;
    const place = toolPlace(events, devices, time);
    if (!place) return <Badge color="gray" variant="light">Never detected</Badge>;
    const { last, inVan, spot } = place;
    const label = inVan ? last.deviceId : 'On the map';
    const seen = `${inVan ? 'Last seen' : `Taken out of ${last.deviceId}`} · ${new Date(last.timestamp).toLocaleString()}`;
    const content = <Group gap={6} wrap="nowrap">{inVan ? <Truck size={16} /> : <MapIcon size={16} />}<Text size="sm" c={spot ? undefined : 'dimmed'}>{label}</Text></Group>;
    const hint = <Group gap={10} wrap="nowrap">
        {!inVan && <Group gap={4} wrap="nowrap"><LogOut size={12} /><Text size="xs">{last.deviceId}</Text></Group>}
        <Group gap={4} wrap="nowrap"><Clock size={12} /><Text size="xs">{shortTime(last.timestamp)}</Text></Group>
        {spot && <MapPin size={12} opacity={0.6} aria-label="Click to show on map" />}
    </Group>;
    return <Tooltip label={hint}>
        {spot
            ? <UnstyledButton className="tag-position" aria-label={`Show ${name} on map`} aria-description={seen} onClick={event => { event.stopPropagation(); onShow(spot); }}>{content}</UnstyledButton>
            : <div aria-description={seen}>{content}</div>}
    </Tooltip>;
}
