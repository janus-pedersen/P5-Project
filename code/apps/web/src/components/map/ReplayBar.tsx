import type { ReactNode } from 'react';
import { Check, Gauge, Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import type { useReplay } from '../../hooks/useReplay';
import { exactWhen, fullWhen, shortWhen } from '../../lib/format';
import { Button, Card, IconButton, Menu, MenuItem, MenuLabel, Slider, Tooltip } from '../ui';

function StepButton({ label, primary, disabled, onClick, children }: { label: string; primary?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
    return <Tooltip label={label}>
        <IconButton aria-label={label} variant="transparent" tone={primary ? 'primary' : 'gray'} size="lg" disabled={disabled} onClick={onClick}>{children}</IconButton>
    </Tooltip>;
}

/** Plays a trip on the map: play and pause, a step per GPS fix, a slider through the trip, and the speed. */
export function ReplayBar({ timestamps, replay }: { timestamps: number[]; replay: ReturnType<typeof useReplay> }) {
    const { time, playing, speed, select, toggle, setSpeed } = replay;
    const index = Math.max(0, timestamps.findLastIndex(timestamp => timestamp <= time));
    // The card is its own size container, so the slider moves to its own row when the card is narrow.
    return <Card as="section" aria-label="Replay" className="@container w-full max-w-[680px] rounded-xl p-3 shadow-md">
        <div className="flex items-center gap-3 @max-[520px]:flex-wrap @max-[520px]:gap-1.5">
            <div className="flex flex-nowrap gap-0.5 @max-[520px]:mr-auto">
                <StepButton label="Previous GPS point" disabled={index === 0} onClick={() => select(timestamps[index - 1])}><SkipBack size={17} /></StepButton>
                <StepButton label={playing ? 'Pause' : 'Play'} primary onClick={toggle}>{playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}</StepButton>
                <StepButton label="Next GPS point" disabled={index === timestamps.length - 1} onClick={() => select(timestamps[index + 1])}><SkipForward size={17} /></StepButton>
            </div>
            <div className="min-w-[90px] flex-1 px-1 @max-[520px]:order-3 @max-[520px]:basis-full @max-[520px]:px-2">
                <Slider aria-label="Time in the trip" getAriaValueText={value => exactWhen(timestamps[value])} label={value => exactWhen(timestamps[value])}
                    max={timestamps.length - 1} value={index} onChange={value => select(timestamps[value])} />
                <p className="truncate text-xs tabular-nums text-dimmed max-md:text-sm max-md:text-fg" title={fullWhen(time)}>{shortWhen(time)}</p>
            </div>
            <Menu trigger={<Button aria-label={`Playback speed: ${speed}×`} variant="subtle" tone="gray" size="compact" leftSection={<Gauge size={17} />}>{speed}×</Button>}>
                <MenuLabel>Playback speed</MenuLabel>
                {[1, 5, 20, 60, 300].map(value => <MenuItem key={value} onClick={() => setSpeed(value)} rightSection={speed === value ? <Check size={15} /> : null}>{value}×</MenuItem>)}
            </Menu>
        </div>
    </Card>;
}
