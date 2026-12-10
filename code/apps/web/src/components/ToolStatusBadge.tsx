import { CircleCheck, CircleHelp, CircleX, Shuffle, TagIcon, Truck, EyeOff } from 'lucide-react';
import type { ToolStatus, ToolStatusKind } from '../lib/toolStatus';
import { fullWhen } from '../lib/format';
import { cn, SOFT, toneColor, Tooltip, type Tone } from './ui';

const LOOK: Record<ToolStatusKind, { color: Tone; label: string; icon: typeof CircleCheck }> = {
    inPlace: { color: 'green', label: 'In its van', icon: CircleCheck },
    wrongVan: { color: 'orange', label: 'Wrong van', icon: Shuffle },
    inVan: { color: 'blue', label: 'In a van', icon: Truck },
    lost: { color: 'red', label: 'Missing', icon: CircleX },
    neverSeen: { color: 'gray', label: 'Never seen', icon: EyeOff },
    noTag: { color: 'gray', label: 'No tag', icon: TagIcon },
    unknown: { color: 'gray', label: 'Unknown', icon: CircleHelp }
};

export const STATUS_COLOR: Record<ToolStatusKind, Tone> = Object.fromEntries(Object.entries(LOOK).map(([kind, look]) => [kind, look.color])) as Record<ToolStatusKind, Tone>;
export const STATUS_LABEL: Record<ToolStatusKind, string> = Object.fromEntries(Object.entries(LOOK).map(([kind, look]) => [kind, look.label])) as Record<ToolStatusKind, string>;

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

/**
 * The status in the same colours as the counts above the list. By default a single coloured icon with the words read out
 * to screen readers only; with `pill`, a light rounded label with icon and words, and the full sentence in a tooltip.
 */
export function ToolStatusBadge({ status, pill, className }: { status: ToolStatus; pill?: boolean; className?: string }) {
    const { color, label, icon: Icon } = LOOK[status.kind];
    if (pill) return <Tooltip label={statusSentence(status)} className="max-w-64">
        <span className={cn('inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-full pl-1.5 pr-2 text-xs font-semibold', SOFT[color], className)}>
            <Icon size={14} aria-hidden className="shrink-0" />{label}<span className="visually-hidden">: {statusSentence(status)}</span>
        </span>
    </Tooltip>;
    return <span role="img" aria-label={`${label}: ${statusSentence(status)}`} className={cn('inline-flex align-middle', className)} style={{ color: toneColor(color) }}>
        <Icon size={20} aria-hidden />
    </span>;
}
