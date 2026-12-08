import { Badge, Group, Text, Tooltip, UnstyledButton } from '@mantine/core';
import { Map as MapIcon, Truck } from 'lucide-react';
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
    const hint = <div><Text size="xs">{seen}</Text>{spot && <Text size="xs" c="dimmed">Click to show on map</Text>}</div>;
    return <Tooltip label={hint}>
        {spot
            ? <UnstyledButton className="tag-position" aria-label={`Show ${name} on map`} aria-description={seen} onClick={event => { event.stopPropagation(); onShow(spot); }}>{content}</UnstyledButton>
            : <div aria-description={seen}>{content}</div>}
    </Tooltip>;
}
