import { Gauge, MapPin, Route, Truck } from 'lucide-react';
import type { GpsPoint } from '../lib/devices';
import { fullWhen, shortWhen } from '../lib/format';
import { routeHref } from '../router';
import { Button, CloseButton, cn } from './ui';

/** The speed and accuracy of a GPS fix, or nothing when the receiver gave neither. */
export function FixStats({ point }: { point: GpsPoint }) {
    if (point.speed == null && point.accuracy == null) return null;
    return <div className="mt-1 flex flex-nowrap gap-3 text-xs">
        {point.speed != null && <span className="flex items-center gap-[3px]"><Gauge size={13} aria-hidden="true" />{Math.round(point.speed * 3.6)} km/h</span>}
        {point.accuracy != null && <span className="flex items-center gap-[3px]"><MapPin size={13} aria-hidden="true" />±{Math.round(point.accuracy)} m</span>}
    </div>;
}

/** With `onClose`, the card belongs to a clicked van and has buttons; without, it is a hover hint. */
interface Props { id: string; point: GpsPoint; matched: boolean; onClose?: () => void }

export function VanInfoCard({ id, point, matched, onClose }: Props) {
    return <div className={cn('map-callout', onClose && 'pointer-events-auto')} role={onClose ? 'dialog' : undefined} aria-label={onClose ? id : undefined}>
        <div className="flex flex-nowrap items-center justify-between gap-1">
            <p className="truncate text-sm font-bold">{id}</p>
            {onClose && <CloseButton size="sm" onClick={onClose} className="-mr-1" />}
        </div>
        {/* The time of the position; how it was worked out is in the tooltip. */}
        <p className="text-xs text-dimmed" title={`${matched ? 'Road-matched position' : 'Last recorded position'} · ${fullWhen(point.timestamp)}`}>
            {shortWhen(point.timestamp)}
        </p>
        <FixStats point={point} />
        {onClose && <div className="mt-2 flex gap-1 *:flex-1">
            <Button size="tiny" variant="light" leftSection={<Truck size={13} />} href={routeHref({ page: 'van', vanId: id })}>Inventory</Button>
            <Button size="tiny" variant="light" leftSection={<Route size={13} />} href={routeHref({ page: 'van', vanId: id, tab: 'trips' })}>Trips</Button>
        </div>}
    </div>;
}
