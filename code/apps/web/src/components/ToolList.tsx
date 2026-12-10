import type { CSSProperties, ReactNode } from 'react';
import { ActionIcon, Anchor, Group, Paper, Skeleton, Stack, Text, Tooltip, UnstyledButton, type MantineColor } from '@mantine/core';
import { MapPin, Tag } from 'lucide-react';
import { ToolIcon } from './ToolIcon';
import { fullWhen, shortWhen } from '../lib/format';
import type { ToolStatus } from '../lib/toolStatus';
import type { Tool } from '../lib/tools';
import { navigate, routeHref } from '../router';
import './ToolList.css';

// The pieces the Company tools page and a van's page share, so both lists look and read the same.

export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

interface StatCardProps { label: string; value: number; color?: MantineColor; loading: boolean; active: boolean; onClick: () => void; quiet?: boolean; hint?: string; className?: string }

/** A count above the list that also filters it. */
export function StatCard({ label, value, color, loading, active, onClick, quiet, hint, className }: StatCardProps) {
    const card = <UnstyledButton className={['tools-stat', quiet && 'tools-stat-quiet', className].filter(Boolean).join(' ')} onClick={onClick} aria-pressed={active}
        style={color ? { '--stat-color': `var(--mantine-color-${color}-filled)`, '--stat-bg': `var(--mantine-color-${color}-light)` } as CSSProperties : undefined}>
        <Text size="xs" fw={600} className="tools-stat-label">{color && <span className="tools-stat-dot" aria-hidden />}{label}</Text>
        {loading ? <Skeleton height={28} width={36} mt={4} /> : <Text className="tools-stat-value">{value}</Text>}
    </UnstyledButton>;
    return hint ? <Tooltip label={hint} multiline maw={240}>{card}</Tooltip> : card;
}

/** The first cell of a row: icon, name and tag code on one line, plus the facts from hidden columns on phones. */
export function ToolNameCell({ tool, narrowMeta }: { tool: Tool; narrowMeta: ReactNode }) {
    return <Group gap="sm" wrap="nowrap">
        <ToolIcon name={tool.name} description={tool.description} size={28} />
        <div className="tools-name">
            {/* Name and tag share one line so every row stays one line tall; the description shows on hover. */}
            <div className="tools-name-line">
                <Text size="sm" fw={600} truncate className="tools-name-text" title={tool.description || undefined}>{tool.name}</Text>
                <Text size="xs" c="dimmed" component="span" className="tools-tag" title={tool.epc ? 'RFID tag code' : undefined}>
                    <Tag size={11} aria-hidden /> {tool.epc ? <span className="tools-mono">{tool.epc}</span> : 'No tag'}
                </Text>
            </div>
            {/* On phones the place columns are hidden, so the same facts go here. */}
            <Text size="xs" className="tools-narrow-meta">{narrowMeta}</Text>
        </div>
    </Group>;
}

export function BelongsIn({ van }: { van?: string | null }) {
    if (!van) return <Text span inherit c="dimmed">No van</Text>;
    return <Anchor href={routeHref({ page: 'van', vanId: van })} inherit fw={500}>{van}</Anchor>;
}

/** Where the tool is now. On a van's page, pass `here` so that van reads as "In the van" and "Taken out". */
export function WhereNow({ status, here }: { status: ToolStatus; here?: string }) {
    const when = status.last && <Tooltip label={fullWhen(status.last.timestamp)}><Text span inherit c="dimmed"> · {shortWhen(status.last.timestamp)}</Text></Tooltip>;
    const isHere = here !== undefined && status.vanId === here;
    switch (status.kind) {
        case 'inPlace': case 'inVan': return <>{isHere ? 'In the van' : status.vanId}{when}</>;
        case 'wrongVan': return <><Text span inherit c="orange" fw={500}>{isHere ? 'In the van' : here ? `In ${status.vanId}` : status.vanId}</Text>{when}</>;
        case 'lost': return <><Text span inherit c="red" fw={500}>{isHere ? 'Taken out' : `Taken out of ${status.vanId}`}</Text>{when}</>;
        case 'neverSeen': return <Text span inherit c="dimmed">Not seen by any van yet</Text>;
        case 'noTag': return <Text span inherit c="dimmed">Can’t tell without a tag</Text>;
        case 'unknown': return <Text span inherit c="dimmed">Couldn’t load its readings</Text>;
    }
}

/** A map pin when there is somewhere to show: the van that has the tool, or where it was taken out. */
export function ShowOnMap({ tool, status }: { tool: Tool; status: ToolStatus }) {
    const onMap = status.kind === 'lost' ? !!status.lostAt : !!status.vanId;
    if (!onMap) return null;
    return <Tooltip label={status.kind === 'lost' ? 'Show where it was taken out' : 'Show on map'}>
        <ActionIcon variant="subtle" aria-label={`Show ${tool.name} on the map`} onClick={() => navigate({ page: 'map', focus: { kind: 'tool', id: tool.id } })}><MapPin size={17} /></ActionIcon>
    </Tooltip>;
}

export function ToolListLoading() {
    return <Paper withBorder radius="md" p="md" aria-busy aria-label="Loading tools">
        <Stack gap="md">{[0, 1, 2, 3, 4].map(index => <Group key={index} gap="sm" wrap="nowrap">
            <Skeleton height={38} width={38} radius="md" />
            <Stack gap={6} style={{ flex: 1 }}><Skeleton height={10} width="40%" /><Skeleton height={8} width="25%" /></Stack>
            <Skeleton height={20} width={80} radius="xl" />
        </Group>)}</Stack>
    </Paper>;
}
