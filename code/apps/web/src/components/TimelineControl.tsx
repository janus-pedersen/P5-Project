import { useId, useState, type ReactNode } from 'react';
import { Check, ChevronDown, Gauge, Pause, Play, Radio, SkipBack, SkipForward } from 'lucide-react';
import { usePhone } from '../hooks/useMediaQuery';
import { fullWhen, shortWhen } from '../lib/format';
import type { TimeRange } from '../lib/timeRange';
import { Button, Card, cn, IconButton, Menu, MenuItem, MenuLabel, SegmentedControl, Slider, Tooltip } from './ui';

interface Props {
    time: number; live: boolean; timestamps: number[]; playing: boolean; speed: number;
    /** How much history to show, and going back to live. Left out when replaying one trip, which has neither. */
    range?: TimeRange; onRange?: (range: TimeRange) => void; onLive?: () => void;
    onSelect: (time: number) => void; onTogglePlayback: () => void; onSpeed: (speed: number) => void; className?: string
}

// The slider's bubble keeps the date and seconds, as points a few seconds apart are told apart while dragging; everything else shows minutes.
const BUBBLE_FORMAT = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'medium', hourCycle: 'h23' });
const bubbleTime = (time: number) => BUBBLE_FORMAT.format(time);

// Live: the track and thumb step aside for a moving striped bar. The thumb still shows when it has keyboard focus, so focus is never invisible.
const LIVE_SLIDER = { track: 'bg-transparent', indicator: 'bg-transparent', thumb: 'opacity-0 has-focus-visible:opacity-100' };
const LIVE_REASON = 'Drag the timeline back to replay';

/** "Live" with a pulsing dot, so following live reads as running rather than as greyed-out controls. */
function LivePill() {
    return <span className="inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full bg-primary-soft px-2 text-[11px] font-bold uppercase tracking-wide text-primary-text">
        <span className="relative flex size-2" aria-hidden="true">
            <span className="absolute inset-0 animate-ping rounded-full bg-primary opacity-60 motion-reduce:hidden" />
            <span className="relative size-2 rounded-full bg-primary" />
        </span>
        Live
    </span>;
}

/**
 * Previous, play and next. A button that can't be used says why in its tooltip, so it stays focusable and hoverable
 * (aria-disabled rather than disabled, which would swallow the pointer and keyboard).
 */
function TransportButton({ label, reason, primary, onClick, children }: { label: string; reason?: string; primary?: boolean; onClick: () => void; children: ReactNode }) {
    return <Tooltip label={reason ?? label}>
        <IconButton aria-label={reason ? `${label} (${reason})` : label} aria-disabled={reason ? true : undefined} variant="transparent" tone={primary ? 'primary' : 'gray'} size="lg"
            className={cn(primary && 'rounded-full', 'aria-disabled:cursor-not-allowed aria-disabled:opacity-45')} onClick={() => { if (!reason) onClick(); }}>
            {children}
        </IconButton>
    </Tooltip>;
}

export function TimelineControl({ time, live, timestamps, playing, speed, range, onRange, onSelect, onLive, onTogglePlayback, onSpeed, className }: Props) {
    // On a phone the card folds down to one row (live or the shown time); History opens the full controls. A trip's replay is there to be played, so it stays open.
    const folds = usePhone() && !!onLive;
    const [expanded, setExpanded] = useState(false);
    const controlsId = useId();
    const available = timestamps.filter(timestamp => timestamp <= (live ? time : Date.now()));
    const index = Math.max(0, available.findLastIndex(timestamp => timestamp <= time));
    const canScrub = available.length > 1;
    const blocked = live ? LIVE_REASON : !canScrub ? 'Not enough GPS history to replay' : undefined;
    const empty = !available.length && range === 'day';

    // Live sits one step past the last point.
    const last = onLive ? available.length : available.length - 1;
    const status = live ? <LivePill />
        : onLive && <Button size="tiny" variant="light" className="max-md:text-sm" leftSection={<Radio size={14} />} onClick={onLive}>Back to live</Button>;
    const shownTime = <span className="min-w-0 truncate text-xs tabular-nums text-dimmed max-md:text-sm max-md:text-fg" title={fullWhen(time)}>
        {shortWhen(time)}{empty ? ' · Nothing in the last 24 hours' : ''}
    </span>;

    // The card is its own size container, so the controls wrap onto two rows when the card is narrow, whether that is a phone or a map squeezed by the menu.
    const controls = <div id={controlsId} className={cn('flex items-center gap-3 @max-[520px]:flex-wrap @max-[520px]:gap-1.5', folds && 'mt-1.5 border-t border-line pt-1.5')}>
        <div className="flex flex-nowrap gap-0.5 @max-[520px]:mr-auto">
            <TransportButton label="Previous GPS point" reason={blocked ?? (index === 0 ? 'This is the first GPS point' : undefined)} onClick={() => onSelect(available[index - 1])}>
                <SkipBack size={17} />
            </TransportButton>
            <TransportButton label={playing ? 'Pause playback' : 'Play playback'} reason={blocked} primary onClick={onTogglePlayback}>
                {playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}
            </TransportButton>
            <TransportButton label="Next GPS point" reason={blocked ?? (index >= available.length - 1 ? 'This is the latest GPS point' : undefined)} onClick={() => onSelect(available[index + 1])}>
                <SkipForward size={17} />
            </TransportButton>
        </div>
        <div className="min-w-[90px] flex-1 px-1 @max-[520px]:order-3 @max-[520px]:basis-full @max-[520px]:px-2">
            <div className="relative">
                {live && <div aria-hidden="true" className="live-stripes pointer-events-none absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full" />}
                <Slider aria-label="Recorded GPS timeline" getAriaValueText={() => live ? `Live, ${bubbleTime(time)}` : bubbleTime(time)} max={Math.max(1, last)}
                    value={live ? Math.max(1, available.length) : index} disabled={!available.length} classNames={live ? LIVE_SLIDER : undefined}
                    onChange={value => { if (value >= available.length) onLive?.(); else if (available[value] !== undefined) onSelect(available[value]); }}
                    label={value => value >= available.length ? 'Live' : bubbleTime(available[value])} />
            </div>
            {/* On a phone the folded row above already shows this. */}
            {!folds && <div className="flex min-w-0 flex-nowrap items-center gap-2">{status}{shownTime}</div>}
        </div>
        <div className="flex flex-nowrap items-center gap-1">
            {range && onRange && <Tooltip label={range === 'day' ? 'Showing the last 24 hours' : 'Showing all history'}>
                {/* A wrapper, because the tooltip needs an element it can attach to. */}
                <span className="inline-flex">
                    <SegmentedControl aria-label="How much history to show" size="xs" value={range} onChange={onRange}
                        data={[{ value: 'day', label: '24 h' }, { value: 'all', label: 'All' }]} />
                </span>
            </Tooltip>}
            <Menu trigger={<Button aria-label={`Playback speed: ${speed}×`} variant="subtle" tone="gray" size="compact" leftSection={<Gauge size={17} />}>{speed}×</Button>}>
                <MenuLabel>Playback speed</MenuLabel>
                {[1, 5, 20, 60, 300].map(value => <MenuItem key={value} onClick={() => onSpeed(value)} rightSection={speed === value ? <Check size={15} /> : null}>{value}×</MenuItem>)}
            </Menu>
        </div>
    </div>;

    if (!folds) return <Card as="section" aria-label="Timeline playback" className={cn('@container w-full max-w-[680px] rounded-xl p-3 shadow-md', className)}>{controls}</Card>;
    return <Card as="section" aria-label="Timeline playback" className={cn('@container w-full rounded-xl p-1.5 shadow-md', className)}>
        <div className="flex flex-nowrap items-center gap-2">
            <span className={cn('flex shrink-0', live && 'pl-1')}>{status}</span>
            <span className="flex min-w-0 flex-1">{shownTime}</span>
            <Button variant="subtle" tone="gray" size="compact" aria-expanded={expanded} aria-controls={expanded ? controlsId : undefined} onClick={() => setExpanded(value => !value)}
                rightSection={<ChevronDown size={16} className={cn('transition-transform duration-150 motion-reduce:transition-none', expanded && 'rotate-180')} aria-hidden="true" />}>History</Button>
        </div>
        {expanded && controls}
    </Card>;
}
