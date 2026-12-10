import type { ComponentProps, CSSProperties, ReactNode } from 'react';
import { MapPin, Search, Tag } from 'lucide-react';
import { SearchField } from './SearchField';
import { ToolIcon } from './ToolIcon';
import { ToolStatusBadge } from './ToolStatusBadge';
import { Button, Card, cn, EmptyState, IconButton, LinkButton, Skeleton, toneColor, toneSoftColor, Tooltip, type Tone } from './ui';
import { fullWhen, relativeWhen, shortWhen } from '../lib/format';
import type { ToolStatus } from '../lib/toolStatus';
import type { Tool } from '../lib/tools';
import { navigate, routeHref } from '../router';

// The pieces the Company tools page and a van's page share, so both lists look and read the same.

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;
// "aarhus-van · taken out", or "Taken out" when there is no van in front: van names keep their own case.
const afterVan = (van: string, text: string) => van ? `${van} · ${text}` : text.charAt(0).toUpperCase() + text.slice(1);
const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

interface SearchRowProps {
    label: string; placeholder: string; query: string; onQuery: (query: string) => void;
    /** How many rows are shown of how many, said only while searching or filtering. */
    shown: number; total: number;
    /** The chosen filter in words, such as "missing". */
    filterName?: string; onClearFilter: () => void;
}

/** The search box above a tool table, and how many tools the search and filter leave. */
export function ToolSearchRow({ label, placeholder, query, onQuery, shown, total, filterName, onClearFilter }: SearchRowProps) {
    return <div className="flex flex-wrap items-center gap-3">
        <SearchField className="flex-[1_1_260px]" label={label} placeholder={placeholder} value={query} onChange={onQuery} />
        {(filterName || query.trim()) && <p className="text-sm text-dimmed">
            Showing {shown} of {plural(total, 'tool')}{filterName && <> · {filterName} <LinkButton onClick={onClearFilter}>Show all</LinkButton></>}
        </p>}
    </div>;
}

/** Shown instead of the table when the search and filter leave nothing. */
export function NoToolsMatch({ filtered, onClear }: { filtered: boolean; onClear: () => void }) {
    return <EmptyState icon={<Search size={22} />} title="No tools match"
        action={<Button variant="light" size="xs" onClick={onClear}>Clear search and filter</Button>}>
        Try another search{filtered ? ' or show all tools' : ''}.
    </EmptyState>;
}

/** The row of StatCards. A grid on wider screens (set the columns with `className`); on phones one row of chips that scrolls sideways. */
export function StatRow({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
    return <div role="group" aria-label={label} className={cn(
        'grid gap-3',
        // The extra vertical padding keeps the focus ring from being cut off by the scrolling row.
        'max-md:-mx-4 max-md:-my-1 max-md:flex max-md:gap-2 max-md:overflow-x-auto max-md:px-4 max-md:py-1 max-md:[scrollbar-width:none]',
        className
    )}>{children}</div>;
}

interface StatCardProps { label: string; value: number; color?: Tone; loading: boolean; active: boolean; onClick: () => void; quiet?: boolean; hint?: string; className?: string }

/** A count above the list that also filters it. On phones it is a chip: dot, label, count. */
export function StatCard({ label, value, color, loading, active, onClick, quiet, hint, className }: StatCardProps) {
    // A zero is nothing to look at, so it is grey whatever the colour.
    const zero = !loading && value === 0;
    // --stat-color draws the dot, the hover and chosen border; --stat-text the number, in the darker text shade so a
    // light orange or green number is still easy to read on white. The neutral border is a soft grey, so the chosen
    // "All tools" card doesn't look like a focused input.
    const vars = {
        '--stat-color': color ? toneColor(color) : quiet && active ? 'var(--color-gray)' : 'color-mix(in oklab, var(--color-fg) 40%, transparent)',
        '--stat-bg': color ? toneSoftColor(color) : 'var(--color-hover)',
        '--stat-text': color && !zero ? `var(--color-${color}-text)` : zero || (quiet && !active) ? 'var(--color-dimmed)' : 'var(--color-fg)'
    } as CSSProperties;
    const card = <button type="button" onClick={onClick} aria-pressed={active} style={vars} className={cn(
        'flex min-h-[76px] flex-col justify-between rounded-lg border border-line bg-surface px-3.5 py-3 text-left',
        'transition-[border-color,background-color,box-shadow] duration-120 motion-reduce:transition-none',
        'hover:border-(color:--stat-color) aria-pressed:border-(color:--stat-color) aria-pressed:bg-(--stat-bg)',
        color && 'aria-pressed:shadow-[inset_0_0_0_1px_var(--stat-color)]',
        'max-md:h-10 max-md:min-h-0 max-md:shrink-0 max-md:flex-row max-md:items-center max-md:justify-start max-md:gap-2 max-md:rounded-full max-md:px-3.5 max-md:py-0',
        quiet && 'border-dashed bg-transparent',
        className
    )}>
        <span className="flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold text-dimmed max-md:text-sm max-md:font-medium max-md:text-fg">
            {(color || quiet || zero) && <span className={cn('size-2 shrink-0 rounded-full', color && !zero ? 'bg-(--stat-color)' : 'bg-gray')} aria-hidden />}{label}
        </span>
        {loading ? <Skeleton className="mt-1 h-7 w-9 max-md:mt-0 max-md:h-4 max-md:w-5" />
            : <span className={cn('font-bold leading-[1.15] text-(color:--stat-text) tabular-nums max-md:text-sm', quiet ? 'text-xl' : 'text-[26px]')}>{value}</span>}
    </button>;
    return hint ? <Tooltip label={hint} className="max-w-60">{card}</Tooltip> : card;
}

/**
 * The first cell of a row. Wider screens: icon, name and (on large screens) the tag code. Phones: two lines, the name
 * with the status on the first and `meta` on the second; with `href` the whole cell is a link, to the map.
 */
export function ToolNameCell({ tool, status, meta, href }: { tool: Tool; status: ToolStatus; meta: string; href?: string | null }) {
    const title = [tool.description, tool.epc ? `RFID tag ${tool.epc}` : 'No RFID tag'].filter(Boolean).join('\n');
    const phone = <>
        <ToolIcon name={tool.name} description={tool.description} size={36} />
        <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-strong">{tool.name}</span>
                <ToolStatusBadge status={status} />
            </div>
            <div className="mt-0.5 truncate text-xs text-dimmed">{meta}</div>
        </div>
    </>;
    // On phones the padding is inside the link, so the whole cell is tappable.
    const phoneClass = 'hidden min-h-16 items-center gap-3 px-2.5 py-2.5 max-md:flex';
    return <ToolTd className="max-md:p-0">
        <div className="flex items-center gap-3 max-md:hidden">
            <ToolIcon name={tool.name} description={tool.description} size={28} />
            {/* Name and tag share one line so every row stays one line tall; the description and tag show on hover. */}
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <span className="min-w-[4em] truncate text-sm font-semibold text-strong" title={title}>{tool.name}</span>
                {/* Only large screens have room for the tag code; it shrinks before the name does. */}
                {tool.epc && <span className="flex min-w-0 shrink-[1000] items-center gap-1 overflow-hidden whitespace-nowrap text-xs text-dimmed/75 max-lg:hidden" title="RFID tag code">
                    <Tag size={11} aria-hidden className="shrink-0" /><span className="truncate font-mono text-[11px]">{tool.epc}</span>
                </span>}
            </div>
        </div>
        {href
            ? <a href={href} className={cn(phoneClass, 'text-inherit no-underline focus-visible:-outline-offset-2')}>{phone}<span className="visually-hidden">, show on the map</span></a>
            : <div className={phoneClass}>{phone}</div>}
    </ToolTd>;
}

/** The van a tool belongs in, as a link to that van's page. */
export function BelongsIn({ van }: { van?: string | null }) {
    if (!van) return <span className="text-dimmed">No van</span>;
    return <a href={routeHref({ page: 'van', vanId: van })} className="font-medium text-fg underline-offset-2 hover:text-primary-text hover:underline">{van}</a>;
}

function When({ timestamp, now, relative }: { timestamp: number; now: number; relative?: boolean }) {
    return <Tooltip label={fullWhen(timestamp)}><span className="text-dimmed"> · {relative ? relativeWhen(timestamp, now) : shortWhen(timestamp, now)}</span></Tooltip>;
}

/** Where the tool is now, for a wide column. `home` is the van it belongs in; that van is only named when the tool isn't in it. */
export function WhereNow({ status, home, now }: { status: ToolStatus; home?: string | null; now: number }) {
    const at = status.last?.timestamp;
    switch (status.kind) {
        case 'inPlace': return <span className="text-dimmed">In its van{at && <When timestamp={at} now={now} />}</span>;
        case 'wrongVan': return <>In <span className="font-medium text-orange-text">{status.vanId}</span>{at && <When timestamp={at} now={now} />}</>;
        case 'inVan': return <>In {status.vanId}{at && <When timestamp={at} now={now} />}</>;
        // How long ago matters for a missing tool: a few minutes means it's probably still nearby.
        case 'lost': return <><span className="font-medium text-red-text">{status.vanId === home ? 'Taken out' : `Taken out of ${status.vanId}`}</span>{at && <When timestamp={at} now={now} relative />}</>;
        case 'neverSeen': return <span className="text-dimmed">Not seen by any van yet</span>;
        case 'noTag': return <span className="text-dimmed">Can’t tell without a tag</span>;
        case 'unknown': return <span className="text-dimmed">Couldn’t load its readings</span>;
    }
}

/**
 * The second line of a phone row, such as "aarhus-van · taken out 12 min ago". On a van's page pass `here`, so that van
 * isn't repeated on every row.
 */
export function whereNowText(status: ToolStatus, home: string | null | undefined, now: number, here = false): string {
    const at = status.last ? shortWhen(status.last.timestamp, now) : '';
    const homeVan = here ? '' : home ?? 'No van';
    switch (status.kind) {
        case 'inPlace': return here ? `In the van · ${at}` : `${status.vanId} · ${at}`;
        case 'wrongVan': return here || !home ? `In ${status.vanId} · ${at}` : `In ${status.vanId} · belongs in ${home}`;
        case 'inVan': return `In ${status.vanId} · ${at}`;
        case 'lost': return afterVan(here && status.vanId === home ? '' : status.vanId ?? '', `taken out ${status.last ? lowerFirst(relativeWhen(status.last.timestamp, now)) : ''}`.trim());
        case 'neverSeen': return afterVan(homeVan, 'not seen by any van yet');
        case 'noTag': return afterVan(homeVan, 'can’t be tracked without a tag');
        case 'unknown': return afterVan(homeVan, 'couldn’t load its readings');
    }
}

/** The map link for a tool when there is somewhere to show: the van that has it, or where it was taken out. */
export function mapHref(tool: Tool, status: ToolStatus): string | null {
    const onMap = status.kind === 'lost' ? !!status.lostAt : !!status.vanId;
    return onMap ? routeHref({ page: 'map', focus: { kind: 'tool', id: tool.id } }) : null;
}

/** A map pin when there is somewhere to show. */
export function ShowOnMap({ tool, status, className }: { tool: Tool; status: ToolStatus; className?: string }) {
    if (!mapHref(tool, status)) return null;
    return <Tooltip label={status.kind === 'lost' ? 'Show where it was taken out' : 'Show on map'}>
        <IconButton className={className} aria-label={`Show ${tool.name} on the map`} onClick={() => navigate({ page: 'map', focus: { kind: 'tool', id: tool.id } })}><MapPin size={17} /></IconButton>
    </Tooltip>;
}

// Table cells. On phones the first column takes the space that is left (width 100%, max-width 0), so a long name is
// cut short instead of pushing the table off screen; columns marked WIDE are hidden there and ToolNameCell repeats them.
const CELL = 'whitespace-nowrap px-4 align-middle max-md:px-2.5 max-md:first:w-full max-md:first:max-w-0';
// The header row draws the line under itself (so it shows while stuck), and phones have no header row, so the very
// first row needs no line above it.
const FIRST_ROW = '[tbody:first-of-type>&:first-child]:border-t-0';
/** Hide this column on phones. */
export const WIDE = 'max-md:hidden';

/**
 * A tool table in a card. Put ToolTh cells in `head`, and ToolGroup sections or a <tbody> of ToolTr rows in the
 * children. Phones show no header row: each row there is one cell plus its buttons.
 */
export function ToolTable({ head, children }: { head: ReactNode; children: ReactNode }) {
    // overflow-clip rounds the corners like overflow-hidden, but keeps the sticky header working.
    return <Card className="overflow-clip">
        <table className="w-full border-collapse text-sm">
            <thead className="max-md:hidden"><tr>{head}</tr></thead>
            {children}
        </table>
    </Card>;
}

/** A header cell that stays at the top of the window while the list scrolls (below the slim top bar on phones). */
export function ToolTh({ className, ...props }: ComponentProps<'th'>) {
    return <th scope="col" {...props} className={cn(CELL, 'sticky top-0 z-1 bg-surface py-2.5 text-left text-xs font-semibold text-dimmed shadow-[inset_0_-1px_0_var(--color-line)] max-md:top-12', className)} />;
}

/** A run of rows under a full-width heading such as "Missing · 11". */
export function ToolGroup({ label, count, colSpan, children }: { label: string; count: number; colSpan: number; children: ReactNode }) {
    return <tbody>
        <tr className={cn('border-t border-line', FIRST_ROW)}>
            <th scope="rowgroup" colSpan={colSpan} className="bg-canvas px-4 py-1.5 text-left text-xs font-semibold uppercase tracking-wide text-dimmed max-md:px-2.5">{label} · {count}</th>
        </tr>
        {children}
    </tbody>;
}

export function ToolTr({ className, ...props }: ComponentProps<'tr'>) {
    return <tr {...props} className={cn('border-t border-line transition-colors hover:bg-hover', FIRST_ROW, className)} />;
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
