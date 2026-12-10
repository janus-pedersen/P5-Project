import { CircleCheck, CircleHelp, CircleX, Shuffle, TagIcon, Truck, EyeOff } from 'lucide-react';
import type { ToolStatus, ToolStatusKind } from '../lib/toolStatus';
import { fullWhen } from '../lib/format';
import { cn, SOFT, Tooltip, type Tone } from './ui';

const LOOK: Record<ToolStatusKind, { color: Tone; label: string; icon: typeof CircleCheck }> = {
    inPlace: { color: 'green', label: 'In its van', icon: CircleCheck },
    wrongVan: { color: 'orange', label: 'Wrong van', icon: Shuffle },
    inVan: { color: 'blue', label: 'In a van', icon: Truck },
    lost: { color: 'red', label: 'Missing', icon: CircleX },
    neverSeen: { color: 'gray', label: 'Never seen', icon: EyeOff },
    noTag: { color: 'gray', label: 'No tag', icon: TagIcon },
    unknown: { color: 'gray', label: 'Unknown', icon: CircleHelp }
};

/** What the status means in a sentence. */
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

/** The status in a word or two, such as "Missing". */
export const statusLabel = (status: ToolStatus) => LOOK[status.kind].label;

/**
 * The status as a light rounded label in the same colours as the counts above the list, with the full sentence in a
 * tooltip. `compact` drops the word and keeps the icon (its shape still tells the statuses apart), for rows under a
 * heading that already says it; the word stays in the tooltip and for screen readers.
 */
export function ToolStatusBadge({ status, compact }: { status: ToolStatus; compact?: boolean }) {
    const { color, label, icon: Icon } = LOOK[status.kind];
    return <Tooltip label={compact ? `${label}: ${statusSentence(status)}` : statusSentence(status)} className="max-w-64">
        <span className={cn('inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-full text-xs font-semibold', compact ? 'w-6 justify-center' : 'pl-1.5 pr-2', SOFT[color])}>
            <Icon size={14} aria-hidden className="shrink-0" />{compact ? <span className="visually-hidden">{label}</span> : label}<span className="visually-hidden">: {statusSentence(status)}</span>
        </span>
    </Tooltip>;
}
