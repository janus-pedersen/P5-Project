import { useMemo } from 'react';
import { ChevronRight, Route as RouteIcon } from 'lucide-react';
import type { Device, GpsPoint } from '../../lib/devices';
import { dayName, kilometres } from '../../lib/format';
import { boundsForPositions } from '../../lib/mapBounds';
import { toolsLeftBehind, vanTrips, type VanTrip } from '../../lib/trips';
import type { Tool, ToolEvent } from '../../lib/tools';
import { routeHref } from '../../router';
import { Badge, Card, EmptyState, Skeleton } from '../ui';
import { TripTitle, tripFacts } from './TripText';

/** More points than this can't be seen in a sketch this small. */
const SKETCH_POINTS = 60;

/** A tiny drawing of where the trip went, north up, with a dot where it ended. */
function TripSketch({ points, color }: { points: GpsPoint[]; color: string }) {
    const step = Math.ceil(points.length / SKETCH_POINTS);
    // A degree of longitude is shorter than one of latitude, and y points down in an SVG.
    const squeeze = Math.cos(points[0].position[1] * Math.PI / 180);
    const line = points.filter((_, index) => index % step === 0 || index === points.length - 1)
        .map(({ position: [longitude, latitude] }): [number, number] => [longitude * squeeze, -latitude]);
    const [[left, top], [right, bottom]] = boundsForPositions(line) ?? [[0, 0], [0, 0]];
    const scale = 32 / Math.max(right - left, bottom - top);
    // Fitted in a 46 by 46 box, with the drawing in the middle.
    const spots = line.map(([x, y]) => [23 + (x - (left + right) / 2) * scale, 23 + (y - (top + bottom) / 2) * scale]);
    const [endX, endY] = spots[spots.length - 1];
    return <svg viewBox="0 0 46 46" aria-hidden className="size-[46px] shrink-0 rounded-md bg-hover">
        <polyline points={spots.map(spot => spot.map(value => value.toFixed(1)).join(',')).join(' ')} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx={endX} cy={endY} r="3.5" fill={color} />
    </svg>;
}

interface Props {
    device: Device; color: string; now: number;
    tools: Tool[]; events: Record<string, ToolEvent[]>;
    /** The tools are still loading, so it isn't known yet which were left behind. */
    loading: boolean;
}

/** A van's trips, newest first, under a heading per day. A trip opens on the map. */
export function VanTrips({ device, color, now, tools, events, loading }: Props) {
    const trips = useMemo(() => vanTrips(device), [device]);
    const days = useMemo(() => {
        const days = new Map<string, { trip: VanTrip; left: Tool[] }[]>();
        for (const trip of [...trips].reverse()) {
            const day = new Date(trip.startTime).toDateString();
            days.set(day, [...days.get(day) ?? [], { trip, left: toolsLeftBehind(trips, trip, device.id, tools, events) }]);
        }
        return [...days.values()];
    }, [trips, device.id, tools, events]);

    if (loading) return <div role="status" aria-label="Loading trips" className="flex flex-col gap-2">
        <Skeleton className="h-6 w-40" /><Skeleton className="h-52 w-full" />
    </div>;
    if (!days.length) return <EmptyState icon={<RouteIcon size={24} />} title="No trips yet">Trips show up here once the van has driven somewhere.</EmptyState>;
    return <>{days.map(day => <section key={new Date(day[0].trip.startTime).toDateString()}>
        <div className="mb-2 flex items-baseline justify-between gap-3">
            <h2 className="text-base font-semibold text-strong">{dayName(day[0].trip.startTime, now)}</h2>
            <span className="text-sm tabular-nums text-dimmed">{day.length} {day.length === 1 ? 'trip' : 'trips'} · {kilometres(day.reduce((sum, { trip }) => sum + trip.metres, 0))}</span>
        </div>
        <Card as="ul" className="m-0 list-none divide-y divide-line overflow-hidden p-0">
            {day.map(({ trip, left }) => <li key={trip.startTime}>
                <a href={routeHref({ page: 'trip', vanId: device.id, time: trip.startTime })}
                    className="flex items-center gap-3 px-3 py-2.5 text-fg no-underline hover:bg-hover focus-visible:-outline-offset-2">
                    <TripSketch points={device.points.slice(trip.start, trip.end + 1)} color={color} />
                    <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-strong"><TripTitle trip={trip} /></div>
                        <div className="text-sm tabular-nums text-dimmed">{tripFacts(trip)}</div>
                        {left.length > 0 && <div className="mt-1 flex flex-wrap gap-1">
                            {left.map(tool => <Badge key={tool.id} tone="red" className="max-w-full"><span className="truncate">{tool.name} left behind</span></Badge>)}
                        </div>}
                    </div>
                    <ChevronRight size={18} className="shrink-0 text-dimmed" aria-hidden />
                </a>
            </li>)}
        </Card>
    </section>)}</>;
}
