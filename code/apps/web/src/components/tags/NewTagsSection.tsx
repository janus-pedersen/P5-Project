import { useState } from 'react';
import { ScanLine, Trash2 } from 'lucide-react';
import { fullWhen, relativeWhen } from '../../lib/format';
import type { Tag } from '../../lib/tools';
import { useNow } from '../fleet/vanInfo';
import { Button, Card, IconBox, IconButton, Tooltip } from '../ui';
import { TagCode } from './TagCode';

interface Props { tags: Tag[]; onName: (tag: Tag) => void; onRemove: (tag: Tag) => void }

/** Rows shown before "Show all"; a reader in a busy yard can pick up many stray tags. */
const COLLAPSED = 5;

/** Tags a van has read that nobody has named yet; shown first because they need someone to act. Tinted so they stand out. */
export function NewTagsSection({ tags, onName, onRemove }: Props) {
    const [expanded, setExpanded] = useState(false);
    const now = useNow(60_000);
    const shown = expanded ? tags : tags.slice(0, COLLAPSED);
    return <Card as="section" aria-labelledby="tags-new-title" className="overflow-hidden border-yellow-line bg-yellow-soft">
        <div className="flex items-center gap-3 px-4 py-3 max-md:px-3">
            <IconBox tone="yellow" size={32} className="rounded-lg"><ScanLine size={18} /></IconBox>
            <div className="min-w-0 flex-1">
                <h2 id="tags-new-title" className="text-base font-semibold leading-snug text-strong">New tags found</h2>
                <p className="text-xs text-dimmed">{tags.length} {tags.length === 1 ? 'tag a van has read but nobody has named yet' : 'tags a van has read but nobody has named yet'}</p>
            </div>
        </div>
        <ul>
            {shown.map(tag => <NewTagRow key={tag.epc} tag={tag} now={now} onName={() => onName(tag)} onRemove={() => onRemove(tag)} />)}
        </ul>
        {tags.length > COLLAPSED && <button type="button" onClick={() => setExpanded(open => !open)} aria-expanded={expanded}
            className="flex h-11 w-full items-center justify-center border-t border-yellow-line text-sm font-medium text-fg hover:underline">
            {expanded ? 'Show fewer' : `Show all ${tags.length}`}
        </button>}
    </Card>;
}

function NewTagRow({ tag, now, onName, onRemove }: { tag: Tag; now: number; onName: () => void; onRemove: () => void }) {
    const found = Date.parse(tag.createdAt);
    const lastRead = tag.lastReadAt ? Date.parse(tag.lastReadAt) : NaN;
    const details = [Number.isFinite(lastRead) && `Last read ${fullWhen(lastRead)}`, Number.isFinite(found) && `First read ${fullWhen(found)}`].filter(Boolean).join('\n');
    // The newest read is what tells you whether the tag is still around; the first one is in the tooltip.
    const when = Number.isFinite(lastRead) ? `Last read ${relativeWhen(lastRead, now)}` : Number.isFinite(found) ? `First read ${relativeWhen(found, now)}` : null;
    return <li className="group/row flex min-h-14 items-center gap-3 border-t border-yellow-line py-2 pl-4 pr-3 max-md:pl-3 max-md:pr-1">
        <div className="min-w-0 flex-1">
            <TagCode code={tag.epc} copy="hover" />
            {when && <div className="text-xs text-dimmed"><Tooltip label={details} className="whitespace-pre-line"><span>{when}</span></Tooltip></div>}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
            <Button size="xs" onClick={onName}>Name it</Button>
            {/* Removing is the rare choice, so it stays quiet: grey text on wide screens, just a bin icon on phones. */}
            <Button size="xs" variant="subtle" tone="gray" onClick={onRemove} className="max-md:hidden">Remove</Button>
            <IconButton aria-label="Remove tag" onClick={onRemove} className="md:hidden"><Trash2 size={18} /></IconButton>
        </div>
    </li>;
}
