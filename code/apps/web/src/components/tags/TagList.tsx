import { Pencil, Trash2 } from 'lucide-react';
import { fullWhen, shortWhen } from '../../lib/format';
import type { Tag, Tool } from '../../lib/tools';
import { routeHref } from '../../router';
import { ToolIcon } from '../ToolIcon';
import { Button, Card, TextLink, Tooltip } from '../ui';
import { TagCode } from './TagCode';

interface Props { tags: Tag[]; onRename: (tag: Tag) => void; onRemove: (tag: Tag) => void }

/** Tags that are on a tool: which tool, which van it belongs in, when the tag was registered and last read. */
export function TagList({ tags, onRename, onRemove }: Props) {
    return <Card className="overflow-hidden">
        <ul className="divide-y divide-line">
            {tags.map(tag => tag.tool && <TagRow key={tag.epc} tag={tag} tool={tag.tool} onRename={() => onRename(tag)} onRemove={() => onRemove(tag)} />)}
        </ul>
    </Card>;
}

// Wide screens: icon, tool, code and buttons side by side. Phones: the icon on the left and the rest stacked beside it.
function TagRow({ tag, tool, onRename, onRemove }: { tag: Tag; tool: Tool; onRename: () => void; onRemove: () => void }) {
    const registered = Date.parse(tag.createdAt);
    const lastRead = tag.lastReadAt ? Date.parse(tag.lastReadAt) : NaN;
    return <li className="grid grid-cols-[auto_minmax(0,1.2fr)_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 px-4 py-3 max-md:grid-cols-[auto_minmax(0,1fr)] max-md:items-start max-md:gap-x-3 max-md:p-3">
        <div className="max-md:row-span-3"><ToolIcon name={tool.name} description={tool.description} size={36} /></div>
        <div className="min-w-0">
            <div className="text-sm font-semibold [overflow-wrap:anywhere]">{tool.name}</div>
            <div className="text-xs text-dimmed">
                {tool.deviceCn ? <>Belongs in <TextLink href={routeHref({ page: 'van', vanId: tool.deviceCn })}>{tool.deviceCn}</TextLink></> : 'No van set'}
                {Number.isFinite(registered) && <> · <Tooltip label={fullWhen(registered)}><span>Registered {shortWhen(registered)}</span></Tooltip></>}
                {Number.isFinite(lastRead) && <> · <Tooltip label={fullWhen(lastRead)}><span>Last read {shortWhen(lastRead)}</span></Tooltip></>}
            </div>
        </div>
        <div className="min-w-0">
            <div className="text-xs leading-[1.2] text-dimmed">Tag code</div>
            <TagCode code={tag.epc} />
        </div>
        <div className="flex gap-1 justify-self-end max-md:-ml-2.5 max-md:justify-self-start">
            <Button size="xs" variant="subtle" tone="gray" leftSection={<Pencil size={14} />} onClick={onRename} aria-label={`Rename ${tool.name}`}>Rename</Button>
            <Button size="xs" variant="subtle" tone="red" leftSection={<Trash2 size={14} />} onClick={onRemove} aria-label={`Remove ${tool.name}`}>Remove</Button>
        </div>
    </li>;
}
