import { ActionIcon, Button, Group, Menu, Paper, Progress, SegmentedControl, Slider, Text, Tooltip } from '@mantine/core';
import { Check, Gauge, Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import type { TimeRange } from '../lib/timeRange';

interface Props { time: number; live: boolean; timestamps: number[]; playing: boolean; speed: number; range: TimeRange; onRange: (range: TimeRange) => void; onSelect: (time: number) => void; onLive: () => void; onTogglePlayback: () => void; onSpeed: (speed: number) => void }

function formatTime(time: number) {
    return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'medium' }).format(time);
}

export function TimelineControl({ time, live, timestamps, playing, speed, range, onRange, onSelect, onLive, onTogglePlayback, onSpeed }: Props) {
    const available = timestamps.filter(timestamp => timestamp <= (live ? time : Date.now()));
    const index = Math.max(0, available.findLastIndex(timestamp => timestamp <= time));
    const canScrub = available.length > 1;
    return <Paper className="timeline-control" component="section" aria-label="Timeline playback" shadow="md" radius="lg" p="sm" withBorder>
        <div className="playback-bar">
            <Group gap={2} wrap="nowrap" className="playback-actions">
                <Tooltip label="Previous GPS point"><ActionIcon aria-label="Previous GPS point" variant="transparent" color="gray" size="lg" disabled={live || !canScrub || index === 0}
                    onClick={() => onSelect(available[index - 1])}><SkipBack size={17} /></ActionIcon></Tooltip>
                <Tooltip label={playing ? 'Pause' : 'Play'}><ActionIcon aria-label={playing ? 'Pause playback' : 'Play playback'} variant="transparent" radius="xl" size="lg" disabled={live || !canScrub}
                    onClick={onTogglePlayback}>{playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}</ActionIcon></Tooltip>
                <Tooltip label="Next GPS point"><ActionIcon aria-label="Next GPS point" variant="transparent" color="gray" size="lg" disabled={live || !canScrub || index >= available.length - 1}
                    onClick={() => onSelect(available[index + 1])}><SkipForward size={17} /></ActionIcon></Tooltip>
            </Group>
            <div className={`playback-track${live ? ' playback-track-live' : ''}`}>
                <div className="playback-slider">
                {live && <Progress className="live-progress" value={100} size={4} striped animated aria-hidden="true" />}
                <Slider size="sm" thumbSize={12} aria-label="Recorded GPS timeline" aria-valuetext={live ? `Live, ${formatTime(time)}` : formatTime(time)} min={0} max={Math.max(1, available.length)} step={1}
                    value={live ? Math.max(1, available.length) : index} disabled={!available.length}
                    onChange={value => { if (value >= available.length) onLive(); else if (available[value] !== undefined) onSelect(available[value]); }}
                    label={value => value >= available.length ? 'Live' : formatTime(available[value])} />
                </div>
                <Text size="xs" c="dimmed" mt={4} className="playback-time">{live ? 'Live · ' : ''}{formatTime(time)}{!available.length && range === 'day' ? ' · Nothing in the last 24 hours' : ''}</Text>
            </div>
            <Group gap={4} wrap="nowrap">
                <Tooltip label={range === 'day' ? 'Showing the last 24 hours' : 'Showing all history'}>
                    <SegmentedControl aria-label="How much history to show" size="xs" radius="md" value={range} onChange={value => onRange(value as TimeRange)}
                        data={[{ value: 'day', label: '24 h' }, { value: 'all', label: 'All' }]} />
                </Tooltip>
                <Menu position="bottom-end" shadow="md" withinPortal>
                    <Menu.Target><Button aria-label={`Playback speed: ${speed}×`} variant="subtle" color="gray" size="compact-sm" leftSection={<Gauge size={17} />}>{speed}×</Button></Menu.Target>
                    <Menu.Dropdown><Menu.Label>Playback speed</Menu.Label>{[1, 5, 20, 60, 300].map(value =>
                        <Menu.Item key={value} onClick={() => onSpeed(value)} rightSection={speed === value ? <Check size={15} /> : null}>{value}×</Menu.Item>)}</Menu.Dropdown>
                </Menu>
            </Group>
        </div>
    </Paper>;
}
