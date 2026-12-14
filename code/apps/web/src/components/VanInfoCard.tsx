import { Gauge, MapPin, Truck } from 'lucide-react';
import type { GpsPoint } from '../lib/devices';
import { fullWhen, shortWhen } from '../lib/format';
import { Button, CloseButton, cn } from './ui';

/** The speed and accuracy of a GPS fix, or nothing when the receiver gave neither. */
export function FixStats({ point }: { point: GpsPoint }) {
    if (point.speed == null && point.accuracy == null) return null;
    return <div className="mt-1 flex flex-nowrap gap-3 text-xs">
        {point.speed != null && <span className="flex items-center gap-[3px]"><Gauge size={13} aria-hidden="true" />{Math.round(point.speed * 3.6)} km/h</span>}
        {point.accuracy != null && <span className="flex items-center gap-[3px]"><MapPin size={13} aria-hidden="true" />±{Math.round(point.accuracy)} m</span>}
    </div>;
}

/** With `onOpen`, the card belongs to a clicked van and has buttons; without, it is a hover hint. */
interface Props { id: string; point: GpsPoint; matched: boolean; onOpen?: () => void; onClose?: () => void }

export function VanInfoCard({ id, point, matched, onOpen, onClose }: Props) {
    return <div className={cn('map-callout', onOpen && 'pointer-events-auto')} role={onOpen ? 'dialog' : undefined} aria-label={onOpen ? id : undefined}>
        <div className="flex flex-nowrap items-center justify-between gap-1">
            <p className="truncate text-sm font-bold">{id}</p>
            {onClose && <CloseButton size="sm" onClick={onClose} className="-mr-1" />}
        </div>
        {/* The time of the position; how it was worked out is in the tooltip. */}
        <p className="text-xs text-dimmed" title={`${matched ? 'Road-matched position' : 'Last recorded position'} · ${fullWhen(point.timestamp)}`}>
            {shortWhen(point.timestamp)}
        </p>
        <FixStats point={point} />
        {onOpen && <Button size="tiny" variant="light" fullWidth className="mt-2" leftSection={<Truck size={13} />} onClick={onOpen}>Inventory</Button>}
    </div>;
}
