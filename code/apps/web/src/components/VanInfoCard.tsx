import { Gauge, MapPin, Truck } from 'lucide-react';
import type { GpsPoint } from '../lib/devices';
import { Button, CloseButton, cn } from './ui';

/** With `onOpen`, the card belongs to a clicked van and has buttons; without, it is a hover hint. */
interface Props { id: string; point: GpsPoint; interpolated: boolean; matched: boolean; onOpen?: () => void; onClose?: () => void }

export function VanInfoCard({ id, point, interpolated, matched, onOpen, onClose }: Props) {
    const fixTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(point.timestamp);
    return <div className={cn('map-callout', onOpen && 'pointer-events-auto')} role={onOpen ? 'dialog' : undefined} aria-label={onOpen ? id : undefined}>
        <div className="flex flex-nowrap items-center justify-between gap-1">
            <p className="truncate text-sm font-bold">{id}</p>
            {onClose && <CloseButton size="sm" aria-label="Close" onClick={onClose} className="-mr-1" />}
        </div>
        <p className="text-xs text-dimmed">{interpolated ? 'Estimated position' : matched ? 'Road-matched position' : 'Last recorded position'}</p>
        <p className="text-xs text-dimmed">GPS fix · {fixTime}</p>
        {(point.speed != null || point.accuracy != null) && <div className="mt-1 flex flex-nowrap gap-3 text-xs">
            {point.speed != null && <span className="flex items-center gap-[3px]"><Gauge size={13} aria-hidden="true" />{Math.round(point.speed * 3.6)} km/h</span>}
            {point.accuracy != null && <span className="flex items-center gap-[3px]"><MapPin size={13} aria-hidden="true" />±{Math.round(point.accuracy)} m</span>}
        </div>}
        {onOpen && <Button size="compact" variant="light" fullWidth className="mt-2 h-6 gap-1 text-xs" leftSection={<Truck size={13} />} onClick={onOpen}>Open inventory</Button>}
    </div>;
}
