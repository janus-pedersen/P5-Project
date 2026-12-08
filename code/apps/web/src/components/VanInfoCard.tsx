import { Button, CloseButton, Group, Text } from '@mantine/core';
import { Gauge, MapPin, Truck } from 'lucide-react';
import type { GpsPoint } from '../lib/devices';

/** With `onOpen`, the card belongs to a clicked van and has buttons; without, it is a hover hint. */
interface Props { id: string; point: GpsPoint; interpolated: boolean; matched: boolean; onOpen?: () => void; onClose?: () => void }

export function VanInfoCard({ id, point, interpolated, matched, onOpen, onClose }: Props) {
    const fixTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(point.timestamp);
    return <div className={`map-callout van-info-card${onOpen ? ' map-callout-interactive' : ''}`} role={onOpen ? 'dialog' : undefined} aria-label={onOpen ? id : undefined}>
        <Group gap={4} wrap="nowrap" justify="space-between">
            <Text fw={700} size="sm" truncate>{id}</Text>
            {onClose && <CloseButton size="sm" aria-label="Close" onClick={onClose} />}
        </Group>
        <Text size="xs" c="dimmed">{interpolated ? 'Estimated position' : matched ? 'Road-matched position' : 'Last recorded position'}</Text>
        <Text size="xs" c="dimmed">GPS fix · {fixTime}</Text>
        {(point.speed != null || point.accuracy != null) && <Group gap="sm" mt={4} wrap="nowrap">
            {point.speed != null && <Group gap={3} wrap="nowrap"><Gauge size={13} /><Text size="xs">{Math.round(point.speed * 3.6)} km/h</Text></Group>}
            {point.accuracy != null && <Group gap={3} wrap="nowrap"><MapPin size={13} /><Text size="xs">±{Math.round(point.accuracy)} m</Text></Group>}
        </Group>}
        {onOpen && <Button size="compact-xs" variant="light" mt={8} fullWidth leftSection={<Truck size={13} />} onClick={onOpen}>Open inventory</Button>}
    </div>;
}
