import { Badge, Tooltip, type MantineColor } from '@mantine/core';
import { CircleCheck, CircleHelp, CircleX, Shuffle, TagIcon, Truck, EyeOff } from 'lucide-react';
import type { ToolStatus, ToolStatusKind } from '../lib/toolStatus';
import { fullWhen } from '../lib/format';

const LOOK: Record<ToolStatusKind, { color: MantineColor; label: string; icon: typeof CircleCheck }> = {
    inPlace: { color: 'green', label: 'In its van', icon: CircleCheck },
    wrongVan: { color: 'orange', label: 'Wrong van', icon: Shuffle },
    inVan: { color: 'blue', label: 'In a van', icon: Truck },
    lost: { color: 'red', label: 'Missing', icon: CircleX },
    neverSeen: { color: 'gray', label: 'Never seen', icon: EyeOff },
    noTag: { color: 'gray', label: 'No tag', icon: TagIcon },
    unknown: { color: 'gray', label: 'Unknown', icon: CircleHelp }
};

export const STATUS_COLOR: Record<ToolStatusKind, MantineColor> = Object.fromEntries(Object.entries(LOOK).map(([kind, look]) => [kind, look.color])) as Record<ToolStatusKind, MantineColor>;
export const STATUS_LABEL: Record<ToolStatusKind, string> = Object.fromEntries(Object.entries(LOOK).map(([kind, look]) => [kind, look.label])) as Record<ToolStatusKind, string>;

/** What the status means in a sentence, for tooltips. */
export function statusSentence(status: ToolStatus): string {
    const at = status.last ? ` · ${fullWhen(status.last.timestamp)}` : '';
    switch (status.kind) {
        case 'inPlace': return `In its own van, ${status.vanId}${at}`;
        case 'wrongVan': return `In ${status.vanId}, not the van it belongs in${at}`;
        case 'inVan': return `In ${status.vanId}; it doesn’t belong to any van${at}`;
        case 'lost': return `Taken out of ${status.vanId} and not seen in a van since${at}`;
        case 'neverSeen': return 'No van has read its tag yet';
        case 'noTag': return 'It has no RFID tag, so it can’t be tracked';
        case 'unknown': return 'Its readings could not be loaded';
    }
}

export function ToolStatusBadge({ status }: { status: ToolStatus }) {
    const { color, label, icon: Icon } = LOOK[status.kind];
    return <Tooltip label={statusSentence(status)} multiline maw={280}>
        <Badge color={color} variant="light" leftSection={<Icon size={12} />} style={{ cursor: 'default' }}>{label}</Badge>
    </Tooltip>;
}
