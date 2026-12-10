import { Check, Gauge, Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import type { TimeRange } from '../lib/timeRange';
import { Button, Card, cn, IconButton, Menu, MenuItem, MenuLabel, SegmentedControl, Slider, Tooltip } from './ui';

interface Props { time: number; live: boolean; timestamps: number[]; playing: boolean; speed: number; range: TimeRange; onRange: (range: TimeRange) => void; onSelect: (time: number) => void; onLive: () => void; onTogglePlayback: () => void; onSpeed: (speed: number) => void; className?: string }

function formatTime(time: number) {
    return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'medium' }).format(time);
}

// Live: the track and thumb step aside for a moving striped bar. The thumb still shows when it has keyboard focus, so focus is never invisible.
const LIVE_SLIDER = { track: 'bg-transparent', indicator: 'bg-transparent', thumb: 'opacity-0 has-focus-visible:opacity-100' };

export function TimelineControl({ time, live, timestamps, playing, speed, range, onRange, onSelect, onLive, onTogglePlayback, onSpeed, className }: Props) {
    const available = timestamps.filter(timestamp => timestamp <= (live ? time : Date.now()));
    const index = Math.max(0, available.findLastIndex(timestamp => timestamp <= time));
    const canScrub = available.length > 1;
    // The card is its own size container, so the controls wrap onto two rows when the card is narrow, whether that is a phone or a map squeezed by the menu.
    return <Card as="section" aria-label="Timeline playback" className={cn('@container w-full max-w-[680px] rounded-xl p-3 shadow-md', className)}>
        <div className="flex items-center gap-3 @max-[520px]:flex-wrap @max-[520px]:gap-1.5">
            <div className="flex flex-nowrap gap-0.5 @max-[520px]:mr-auto">
                <Tooltip label="Previous GPS point"><IconButton aria-label="Previous GPS point" variant="transparent" size="lg" disabled={live || !canScrub || index === 0}
                    onClick={() => onSelect(available[index - 1])}><SkipBack size={17} /></IconButton></Tooltip>
                <Tooltip label={playing ? 'Pause' : 'Play'}><IconButton aria-label={playing ? 'Pause playback' : 'Play playback'} variant="transparent" tone="primary" size="lg" className="rounded-full" disabled={live || !canScrub}
                    onClick={onTogglePlayback}>{playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}</IconButton></Tooltip>
                <Tooltip label="Next GPS point"><IconButton aria-label="Next GPS point" variant="transparent" size="lg" disabled={live || !canScrub || index >= available.length - 1}
                    onClick={() => onSelect(available[index + 1])}><SkipForward size={17} /></IconButton></Tooltip>
            </div>
            <div className="min-w-[90px] flex-1 px-1 @max-[520px]:order-3 @max-[520px]:basis-full @max-[520px]:px-2">
                <div className="relative">
                    {live && <div aria-hidden="true" className="live-stripes pointer-events-none absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full" />}
                    <Slider aria-label="Recorded GPS timeline" getAriaValueText={() => live ? `Live, ${formatTime(time)}` : formatTime(time)} min={0} max={Math.max(1, available.length)} step={1}
                        value={live ? Math.max(1, available.length) : index} disabled={!available.length} classNames={live ? LIVE_SLIDER : undefined}
                        onChange={value => { if (value >= available.length) onLive(); else if (available[value] !== undefined) onSelect(available[value]); }}
                        label={value => value >= available.length ? 'Live' : formatTime(available[value])} />
                </div>
                <p className="truncate text-xs tabular-nums text-dimmed">{live ? 'Live · ' : ''}{formatTime(time)}{!available.length && range === 'day' ? ' · Nothing in the last 24 hours' : ''}</p>
            </div>
            <div className="flex flex-nowrap items-center gap-1">
                <Tooltip label={range === 'day' ? 'Showing the last 24 hours' : 'Showing all history'}>
                    {/* A wrapper, because the tooltip needs an element it can attach to. */}
                    <span className="inline-flex">
                        <SegmentedControl aria-label="How much history to show" size="xs" value={range} onChange={onRange}
                            data={[{ value: 'day', label: '24 h' }, { value: 'all', label: 'All' }]} />
                    </span>
                </Tooltip>
                <Menu trigger={<Button aria-label={`Playback speed: ${speed}×`} variant="subtle" tone="gray" size="compact" leftSection={<Gauge size={17} />}>{speed}×</Button>}>
                    <MenuLabel>Playback speed</MenuLabel>
                    {[1, 5, 20, 60, 300].map(value => <MenuItem key={value} onClick={() => onSpeed(value)} rightSection={speed === value ? <Check size={15} /> : null}>{value}×</MenuItem>)}
                </Menu>
            </div>
        </div>
    </Card>;
}
