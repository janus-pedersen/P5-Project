import type { Device, GpsPoint } from '../../lib/devices';
import { deviceHealth, OFFLINE_AFTER, shortVersion, type Health, type HealthLevel } from '../../lib/deviceHealth';
import { Badge, cn, Tooltip, type Tone } from '../ui';

const HEALTH_COLORS: Record<HealthLevel, Tone> = { ok: 'green', warning: 'yellow', error: 'red', offline: 'gray', unknown: 'gray' };
/** About 7 km/h: a parked van's GPS wanders and can report small speeds. */
const DRIVING_SPEED = 2;

/** Online and working, or online with software too old to say: nothing for anyone to do. */
const isHealthy = (health: Health) => health.level === 'ok' || (health.level === 'unknown' && health.label === 'Online');

const healthDetails = (health: Health) => <div className="flex flex-col gap-0.5">{health.details.map(line => <div key={line}>{line}</div>)}</div>;

export function HealthBadge({ device, now }: { device: Device; now: number }) {
    const health = deviceHealth(device, now);
    return <Tooltip className="max-w-65" label={healthDetails(health)}>
        <Badge tone={HEALTH_COLORS[health.level]} className="cursor-default">{health.label}</Badge>
    </Tooltip>;
}

/**
 * A quiet green dot while the van is fine, and a badge only when something is wrong, so a list of healthy vans doesn't
 * repeat "Online" on every row. The details are in a tooltip; `focusable` lets the keyboard reach it.
 */
export function HealthMark({ device, now, focusable, className }: { device: Device; now: number; focusable?: boolean; className?: string }) {
    const health = deviceHealth(device, now);
    const mark = isHealthy(health)
        ? <span tabIndex={focusable ? 0 : undefined} aria-label={health.label === 'OK' ? 'Online, working' : 'Online'} role="img"
            className={cn('inline-flex size-4 shrink-0 cursor-default items-center justify-center rounded-full', className)}>
            <span className="size-2 rounded-full bg-green" />
        </span>
        : <Badge tone={HEALTH_COLORS[health.level]} tabIndex={focusable ? 0 : undefined}
            className={cn('cursor-default', className)}>{health.label}</Badge>;
    return <Tooltip className="max-w-65" label={healthDetails(health)}>{mark}</Tooltip>;
}

/** The short firmware version, with the full one in a tooltip. */
export function Firmware({ device }: { device: Device }) {
    const status = device.status;
    if (!status) return <span className="text-dimmed">Unknown</span>;
    const short = shortVersion(status.firmware);
    return <Tooltip label={status.firmware} disabled={status.firmware === short}><span className="font-mono">{short}</span></Tooltip>;
}

/** "Driving · 42 km/h" or "Parked" from the newest GPS fix, or null when that can't be told. */
export function vanMotion(point: GpsPoint | undefined, now: number): string | null {
    if (!point) return null;
    const recent = now - point.timestamp < OFFLINE_AFTER;
    if (recent && point.speed != null && point.speed >= DRIVING_SPEED) return `Driving · ${Math.round(point.speed * 3.6)} km/h`;
    if (point.speed != null || !recent) return 'Parked';
    return null;
}
