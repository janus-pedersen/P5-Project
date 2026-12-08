import { useEffect, useState } from 'react';
import { Badge, Stack, Text, Tooltip, type MantineColor } from '@mantine/core';
import type { Device, GpsPoint } from '../../lib/devices';
import { deviceHealth, OFFLINE_AFTER, shortVersion, type HealthLevel } from '../../lib/deviceHealth';

const HEALTH_COLORS: Record<HealthLevel, MantineColor> = { ok: 'green', warning: 'yellow', error: 'red', offline: 'gray', unknown: 'gray' };
/** About 7 km/h: a parked van's GPS wanders and can report small speeds. */
const DRIVING_SPEED = 2;

/** The current time, updated every half minute, so "Offline" and "Driving" don't go stale while the page stays open. */
export function useNow(interval = 30_000): number {
    const [now, setNow] = useState(Date.now);
    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), interval);
        return () => clearInterval(timer);
    }, [interval]);
    return now;
}

export function HealthBadge({ device, now }: { device: Device; now: number }) {
    const health = deviceHealth(device, now);
    return <Tooltip multiline w={260} label={<Stack gap={2}>{health.details.map(line => <Text key={line} size="xs">{line}</Text>)}</Stack>}>
        <Badge color={HEALTH_COLORS[health.level]} variant="light" style={{ cursor: 'default', flex: 'none' }}>{health.label}</Badge>
    </Tooltip>;
}

/** The short firmware version, with the full one in a tooltip. */
export function Firmware({ device }: { device: Device }) {
    const status = device.status;
    if (!status) return <Text span inherit c="dimmed">Unknown</Text>;
    const short = shortVersion(status.firmware);
    const sensors = status.sensors?.firmware;
    // Watchtower updates the two containers one at a time, so they differ for a moment.
    const label = sensors && sensors !== status.firmware ? `${status.firmware} (sensors ${sensors})` : status.firmware;
    return <Tooltip label={label} disabled={label === short}><Text span inherit ff="monospace">{short}</Text></Tooltip>;
}

/** "Driving · 42 km/h" or "Parked" from the newest GPS fix, or null when that can't be told. */
export function vanMotion(point: GpsPoint | undefined, now: number): string | null {
    if (!point) return null;
    const recent = now - point.timestamp < OFFLINE_AFTER;
    if (recent && point.speed != null && point.speed >= DRIVING_SPEED) return `Driving · ${Math.round(point.speed * 3.6)} km/h`;
    if (point.speed != null || !recent) return 'Parked';
    return null;
}
