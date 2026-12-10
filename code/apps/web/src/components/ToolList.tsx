import type { ComponentProps, CSSProperties, ReactNode } from 'react';
import { MapPin, Tag } from 'lucide-react';
import { ToolIcon } from './ToolIcon';
import { Card, cn, IconButton, Skeleton, TextLink, toneColor, toneSoftColor, Tooltip, type Tone } from './ui';
import { fullWhen, shortWhen } from '../lib/format';
import type { ToolStatus } from '../lib/toolStatus';
import type { Tool } from '../lib/tools';
import { navigate, routeHref } from '../router';

// The pieces the Company tools page and a van's page share, so both lists look and read the same.

export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

interface StatCardProps { label: string; value: number; color?: Tone; loading: boolean; active: boolean; onClick: () => void; quiet?: boolean; hint?: string; className?: string }

/** A count above the list that also filters it. */
export function StatCard({ label, value, color, loading, active, onClick, quiet, hint, className }: StatCardProps) {
    // --stat-color draws the dot, the hover and chosen border; --stat-text the number, in the darker text shade so a
    // light orange or green number is still easy to read on white.
    const vars = {
        '--stat-color': color ? toneColor(color) : quiet && active ? 'var(--color-gray)' : 'var(--color-fg)',
        '--stat-bg': color ? toneSoftColor(color) : 'var(--color-hover)',
        '--stat-text': color ? `var(--color-${color}-text)` : quiet && !active ? 'var(--color-dimmed)' : 'var(--color-fg)'
    } as CSSProperties;
    const card = <button type="button" onClick={onClick} aria-pressed={active} style={vars} className={cn(
        'flex min-h-[76px] flex-col justify-between rounded-lg border border-line bg-surface px-3.5 py-3 text-left',
        'transition-[border-color,background-color,box-shadow] duration-120 motion-reduce:transition-none',
        'hover:border-(color:--stat-color) aria-pressed:border-(color:--stat-color) aria-pressed:bg-(--stat-bg) aria-pressed:shadow-[inset_0_0_0_1px_var(--stat-color)]',
        'max-md:min-h-16 max-md:px-3 max-md:py-2.5',
        quiet && 'border-dashed bg-transparent',
        className
    )}>
        <span className="flex items-center gap-1.5 text-xs font-semibold text-dimmed">
            {color && <span className="size-2 shrink-0 rounded-full bg-(--stat-color)" aria-hidden />}{label}
        </span>
        {loading ? <Skeleton className="mt-1 h-7 w-9" />
            : <span className={cn('font-bold leading-[1.15] text-(color:--stat-text) tabular-nums', quiet ? 'text-xl' : 'text-[26px] max-md:text-[22px]')}>{value}</span>}
    </button>;
    return hint ? <Tooltip label={hint} className="max-w-60">{card}</Tooltip> : card;
}

/** The first cell of a row: icon, name and tag code on one line, plus the facts from hidden columns on phones. */
export function ToolNameCell({ tool, narrowMeta }: { tool: Tool; narrowMeta: ReactNode }) {
    return <div className="flex items-center gap-3">
        <ToolIcon name={tool.name} description={tool.description} size={28} />
        <div className="min-w-0 flex-1">
            {/* Name and tag share one line so every row stays one line tall; the description shows on hover. */}
            <div className="flex min-w-0 items-center gap-2.5">
                <span className="min-w-[4em] truncate text-sm font-semibold" title={tool.description || undefined}>{tool.name}</span>
                {/* The tag code shrinks before the name does. Phones have no room for it next to the name, so it is left out there. */}
                <span className="flex min-w-0 shrink-[1000] items-center max-md:hidden gap-1 overflow-hidden whitespace-nowrap text-xs text-dimmed" title={tool.epc ? 'RFID tag code' : undefined}>
                    <Tag size={11} aria-hidden className="shrink-0" /> {tool.epc ? <span className="truncate font-mono text-[11px]">{tool.epc}</span> : 'No tag'}
                </span>
            </div>
            {/* On phones the place columns are hidden, so the same facts go here. */}
            <div className="mt-1 hidden whitespace-normal text-xs max-md:block">{narrowMeta}</div>
        </div>
    </div>;
}

export function BelongsIn({ van }: { van?: string | null }) {
    if (!van) return <span className="text-dimmed">No van</span>;
    return <TextLink href={routeHref({ page: 'van', vanId: van })} className="font-medium">{van}</TextLink>;
}

/** Where the tool is now. On a van's page, pass `here` so that van reads as "In the van" and "Taken out". */
export function WhereNow({ status, here }: { status: ToolStatus; here?: string }) {
    const when = status.last && <Tooltip label={fullWhen(status.last.timestamp)}><span className="text-dimmed"> · {shortWhen(status.last.timestamp)}</span></Tooltip>;
    const isHere = here !== undefined && status.vanId === here;
    switch (status.kind) {
        case 'inPlace': case 'inVan': return <>{isHere ? 'In the van' : status.vanId}{when}</>;
        case 'wrongVan': return <><span className="font-medium text-orange-text">{isHere ? 'In the van' : here ? `In ${status.vanId}` : status.vanId}</span>{when}</>;
        case 'lost': return <><span className="font-medium text-red-text">{isHere ? 'Taken out' : `Taken out of ${status.vanId}`}</span>{when}</>;
        case 'neverSeen': return <span className="text-dimmed">Not seen by any van yet</span>;
        case 'noTag': return <span className="text-dimmed">Can’t tell without a tag</span>;
        case 'unknown': return <span className="text-dimmed">Couldn’t load its readings</span>;
    }
}

/** A map pin when there is somewhere to show: the van that has the tool, or where it was taken out. */
export function ShowOnMap({ tool, status }: { tool: Tool; status: ToolStatus }) {
    const onMap = status.kind === 'lost' ? !!status.lostAt : !!status.vanId;
    if (!onMap) return null;
    return <Tooltip label={status.kind === 'lost' ? 'Show where it was taken out' : 'Show on map'}>
        <IconButton tone="primary" aria-label={`Show ${tool.name} on the map`} onClick={() => navigate({ page: 'map', focus: { kind: 'tool', id: tool.id } })}><MapPin size={17} /></IconButton>
    </Tooltip>;
}

// Table cells. On phones the first column takes the space that is left (width 100%, max-width 0), so a long tag code is
// cut short instead of pushing the table off screen; columns marked WIDE are hidden there and ToolNameCell repeats them.
const CELL = 'whitespace-nowrap px-4 align-middle max-md:px-2.5 max-md:first:w-full max-md:first:max-w-0';
/** Hide this column on phones. */
export const WIDE = 'max-md:hidden';

/** A tool table in a card. Put ToolTh cells in `head` and ToolTr rows in the children. */
export function ToolTable({ head, children }: { head: ReactNode; children: ReactNode }) {
    return <Card className="overflow-hidden">
        <table className="w-full border-collapse text-sm">
            <thead><tr>{head}</tr></thead>
            <tbody>{children}</tbody>
        </table>
    </Card>;
}

export function ToolTh({ className, ...props }: ComponentProps<'th'>) {
    return <th scope="col" {...props} className={cn(CELL, 'py-2.5 text-left text-xs font-semibold text-dimmed', className)} />;
}

export function ToolTr({ className, ...props }: ComponentProps<'tr'>) {
    return <tr {...props} className={cn('border-t border-line transition-colors hover:bg-hover', className)} />;
}

export function ToolTd({ className, ...props }: ComponentProps<'td'>) {
    return <td {...props} className={cn(CELL, 'py-3', className)} />;
}

export function ToolListLoading() {
    return <Card className="flex flex-col gap-4 p-4" aria-busy aria-label="Loading tools">
        {[0, 1, 2, 3, 4].map(index => <div key={index} className="flex items-center gap-3">
            <Skeleton className="size-[38px] rounded-lg" />
            <div className="flex flex-1 flex-col gap-1.5"><Skeleton className="h-2.5 w-2/5" /><Skeleton className="h-2 w-1/4" /></div>
            <Skeleton className="h-5 w-20 rounded-full" />
        </div>)}
    </Card>;
}
