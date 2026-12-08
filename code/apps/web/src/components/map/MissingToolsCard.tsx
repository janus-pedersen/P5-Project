import { useState } from 'react';
import { Badge, Group, Loader, Paper, Text, UnstyledButton } from '@mantine/core';
import { ChevronDown, CircleCheck, Truck } from 'lucide-react';
import { fullWhen, shortWhen } from '../../lib/format';
import type { LostTool } from './lostTools';
import { LostPin } from './LostToolMarkers';

const PHONE = '(max-width: 47.99em)';
const isPhone = () => typeof window !== 'undefined' && window.matchMedia(PHONE).matches;

interface Props { tools: LostTool[]; loading: boolean; live: boolean; time: number; openId: string | null; onShow: (tool: LostTool) => void }

/** Floating list of tools taken out of a van and not seen in one since, with the map legend underneath. */
export function MissingToolsCard({ tools, loading, live, time, openId, onShow }: Props) {
    // On a phone the list would cover most of the map, so it starts folded up as a small button.
    const [open, setOpen] = useState(() => !isPhone());
    const checking = loading && !tools.length;
    return <Paper className={`missing-tools${open ? ' missing-tools-open' : ''}`} component="section" aria-label="Missing tools" shadow="md" radius="md" withBorder>
        <UnstyledButton className="missing-tools-head" onClick={() => setOpen(value => !value)} aria-expanded={open} aria-controls="missing-tools-body">
            <Group gap={8} wrap="nowrap">
                {tools.length ? <LostPin size={16} /> : <CircleCheck size={17} className="missing-tools-ok" aria-hidden="true" />}
                <Text size="sm" fw={600} className="missing-tools-title">Missing tools</Text>
                <Badge size="sm" circle={tools.length < 10} color={tools.length ? 'red' : 'gray'} variant={tools.length ? 'filled' : 'light'}>{checking ? '…' : tools.length}</Badge>
                <ChevronDown size={16} className="missing-tools-chevron" aria-hidden="true" />
            </Group>
        </UnstyledButton>
        {open && <div id="missing-tools-body" className="missing-tools-body">
            {!live && <Text size="xs" c="dimmed" px="sm" pb={4}>As of {shortWhen(time)}</Text>}
            {checking
                ? <Group gap={8} px="sm" py="xs"><Loader size={14} /><Text size="sm" c="dimmed">Checking tools…</Text></Group>
                : tools.length
                    ? <ul className="missing-tools-list">{tools.map(tool => <li key={tool.id}>
                        <UnstyledButton className="missing-tools-row" aria-current={openId === tool.id || undefined} onClick={() => { onShow(tool); if (isPhone()) setOpen(false); }}>
                            <Text size="sm" fw={500} truncate>{tool.name}</Text>
                            <Text size="xs" c="dimmed" truncate title={fullWhen(tool.at)}>Taken out of {tool.vanId} · {shortWhen(tool.at)}</Text>
                        </UnstyledButton>
                    </li>)}</ul>
                    : <Group gap={8} px="sm" py="xs" wrap="nowrap"><CircleCheck size={16} className="missing-tools-ok" aria-hidden="true" /><Text size="sm">No missing tools</Text></Group>}
            <Group gap="md" className="missing-tools-legend" aria-label="Map key">
                <Group gap={6} wrap="nowrap"><span className="legend-van" aria-hidden="true"><Truck size={11} /></span><Text size="xs" c="dimmed">Van</Text></Group>
                <Group gap={6} wrap="nowrap"><LostPin size={13} /><Text size="xs" c="dimmed">Where a tool went missing</Text></Group>
            </Group>
        </div>}
    </Paper>;
}
