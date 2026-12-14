import { clockRange, kilometres, tripDuration } from '../../lib/format';
import type { VanTrip } from '../../lib/trips';
import { Skeleton } from '../ui';

/**
 * "Street A → Street B", or the time of the trip when the streets have no known names. While the names are being looked
 * up a grey bar of the same height holds their place. Both streets are cut short on a narrow screen, so each stays readable.
 */
export function TripTitle({ trip }: { trip: VanTrip }) {
    if (!trip.streets) return trip.naming ? <span className="flex h-5 items-center"><Skeleton className="h-3.5 w-52 max-w-full" /></span> : <>{clockRange(trip.startTime, trip.endTime)}</>;
    const [from, to] = trip.streets;
    if (from === to) return <span className="block truncate">{from}</span>;
    return <span className="flex gap-1.5" title={`${from} → ${to}`}>
        <span className="truncate">{from}</span><span aria-label="to">→</span><span className="truncate">{to}</span>
    </span>;
}

/** "09:15–09:26 · 3.4 km · 11 min", without the time when the title is already showing it. */
export function tripFacts(trip: VanTrip): string {
    const facts = [kilometres(trip.metres), tripDuration(trip.startTime, trip.endTime)];
    if (trip.streets || trip.naming) facts.unshift(clockRange(trip.startTime, trip.endTime));
    return facts.join(' · ');
}
