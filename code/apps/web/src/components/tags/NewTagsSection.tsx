import { ScanLine } from 'lucide-react';
import { fullWhen, shortWhen } from '../../lib/format';
import type { Tag } from '../../lib/tools';
import { Button, Card, IconBox, Tooltip } from '../ui';
import { TagCode } from './TagCode';

interface Props { tags: Tag[]; onName: (tag: Tag) => void; onRemove: (tag: Tag) => void }

/** Tags a van has read that nobody has named yet; shown first because they need someone to act. Tinted so they stand out. */
export function NewTagsSection({ tags, onName, onRemove }: Props) {
    return <Card as="section" aria-labelledby="tags-new-title" className="overflow-hidden border-yellow-line bg-yellow-soft">
        <div className="flex items-start gap-3 px-4 pb-2.5 pt-3.5 max-md:px-3 max-md:pb-2 max-md:pt-3">
            <IconBox tone="yellow" size={32} className="rounded-lg"><ScanLine size={18} /></IconBox>
            <div className="min-w-0 flex-1">
                <h2 id="tags-new-title" className="text-lg font-bold leading-snug">New tags found</h2>
                <p className="text-sm text-dimmed">{tags.length} {tags.length === 1 ? 'tag a van has read but nobody has named yet' : 'tags a van has read but nobody has named yet'}</p>
            </div>
        </div>
        <ul>
            {tags.map(tag => {
                const found = Date.parse(tag.createdAt);
                const lastRead = tag.lastReadAt ? Date.parse(tag.lastReadAt) : NaN;
                return <li key={tag.epc} className="flex items-center gap-x-3 gap-y-2 border-t border-yellow-line px-4 py-2.5 max-md:flex-wrap max-md:px-3">
                    <div className="min-w-0 flex-1">
                        <TagCode code={tag.epc} />
                        <div className="text-xs text-dimmed">
                            {Number.isFinite(found) && <Tooltip label={fullWhen(found)}><span>First read {shortWhen(found)}</span></Tooltip>}
                            {Number.isFinite(found) && Number.isFinite(lastRead) && ' · '}
                            {Number.isFinite(lastRead) && <Tooltip label={fullWhen(lastRead)}><span>Last read {shortWhen(lastRead)}</span></Tooltip>}
                        </div>
                    </div>
                    <div className="flex shrink-0 gap-2.5">
                        <Button size="xs" onClick={() => onName(tag)}>Name it</Button>
                        <Button size="xs" variant="subtle" tone="red" onClick={() => onRemove(tag)}>Remove</Button>
                    </div>
                </li>;
            })}
        </ul>
    </Card>;
}
