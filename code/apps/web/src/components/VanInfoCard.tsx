import { Group, Text } from '@mantine/core';
import { Gauge, MapPin } from 'lucide-react';
import type { GpsPoint } from '../lib/devices';

interface Props { id: string; point: GpsPoint; interpolated: boolean; matched: boolean }

export function VanInfoCard({ id, point, interpolated, matched }: Props) {
    const fixTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(point.timestamp);
    return <div className="map-callout van-info-card">
        <Text fw={700} size="sm" truncate>{id}</Text>
        <Text size="xs" c="dimmed">{interpolated ? 'Estimated position' : matched ? 'Road-matched position' : 'Last recorded position'}</Text>
        <Text size="xs" c="dimmed">GPS fix · {fixTime}</Text>
        {(point.speed != null || point.accuracy != null) && <Group gap="sm" mt={4} wrap="nowrap">
            {point.speed != null && <Group gap={3} wrap="nowrap"><Gauge size={13} /><Text size="xs">{Math.round(point.speed * 3.6)} km/h</Text></Group>}
            {point.accuracy != null && <Group gap={3} wrap="nowrap"><MapPin size={13} /><Text size="xs">±{Math.round(point.accuracy)} m</Text></Group>}
        </Group>}
    </div>;
}
