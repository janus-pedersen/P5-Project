import { Ellipsis, Pencil, Trash2 } from 'lucide-react';
import { usePhone } from '../../hooks/useMediaQuery';
import { fullWhen, relativeWhen } from '../../lib/format';
import type { Tag, Tool } from '../../lib/tools';
import { routeHref } from '../../router';
import { useNow } from '../fleet/vanInfo';
import { ToolIcon } from '../ToolIcon';
import { Card, IconButton, Menu, MenuItem, Tooltip } from '../ui';
import { TagCode } from './TagCode';

interface Props { tags: Tag[]; onRename: (tag: Tag) => void; onRemove: (tag: Tag) => void }
interface RowProps { tag: Tag; tool: Tool; now: number; onRename: () => void; onRemove: () => void }

/** Tags that are on a tool: which tool, which van it belongs in, the code and when a van last read it. A table on wide screens, rows on phones. */
export function TagList({ tags, onRename, onRemove }: Props) {
    const phone = usePhone();
    // "12 min ago" would go stale while the page stays open.
    const now = useNow(60_000);
    const rows = tags.flatMap(tag => tag.tool ? [{ tag, tool: tag.tool }] : []);
    if (phone) return <Card as="ul" className="divide-y divide-line overflow-hidden">
        {rows.map(({ tag, tool }) => <PhoneRow key={tag.epc} tag={tag} tool={tool} onRename={() => onRename(tag)} onRemove={() => onRemove(tag)} />)}
    </Card>;
    return <Card className="overflow-hidden">
        <table className="w-full table-fixed border-collapse text-sm">
            <colgroup>
                <col />
                <col className="w-[20%]" />
                <col className="w-[28%]" />
                <col className="w-[15%]" />
                <col className="w-12" />
            </colgroup>
            <thead>
                <tr className="border-b border-line text-left text-xs text-dimmed">
                    <th scope="col" className="h-9 px-4 font-medium">Tool</th>
                    <th scope="col" className="h-9 px-3 font-medium">Belongs in</th>
                    <th scope="col" className="h-9 px-3 font-medium">Tag code</th>
                    <th scope="col" className="h-9 px-3 font-medium">Last read</th>
                    <th scope="col" className="h-9"><span className="visually-hidden">Actions</span></th>
                </tr>
            </thead>
            <tbody className="divide-y divide-line">
                {rows.map(({ tag, tool }) => <TableRow key={tag.epc} tag={tag} tool={tool} now={now} onRename={() => onRename(tag)} onRemove={() => onRemove(tag)} />)}
            </tbody>
        </table>
    </Card>;
}

function TableRow({ tag, tool, now, onRename, onRemove }: RowProps) {
    return <tr className="group/row h-12 transition-colors hover:bg-hover">
        <td className="px-4 py-1.5">
            <div className="flex min-w-0 items-center gap-3">
                <ToolIcon name={tool.name} description={tool.description} size={28} />
                <span className="min-w-0 truncate font-semibold text-strong" title={tool.description ? `${tool.name}\n${tool.description}` : tool.name}>{tool.name}</span>
            </div>
        </td>
        <td className="truncate px-3 py-1.5">
            {tool.deviceCn
                ? <a href={routeHref({ page: 'van', vanId: tool.deviceCn })} title={tool.deviceCn} className="font-medium text-fg no-underline hover:text-primary-text hover:underline">{tool.deviceCn}</a>
                : <span className="text-dimmed">No van</span>}
        </td>
        <td className="px-3 py-1.5"><TagCode code={tag.epc} copy="hover" /></td>
        <td className="whitespace-nowrap px-3 py-1.5 text-dimmed"><LastRead tag={tag} now={now} /></td>
        <td className="py-1.5 pr-2 text-right"><RowMenu tool={tool} onRename={onRename} onRemove={onRemove} /></td>
    </tr>;
}

function PhoneRow({ tag, tool, onRename, onRemove }: Omit<RowProps, 'now'>) {
    return <li className="flex min-h-16 items-center gap-3 py-2 pl-3 pr-1">
        <ToolIcon name={tool.name} description={tool.description} size={32} />
        <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold text-strong">{tool.name}</div>
            <div className="mt-0.5 flex min-w-0 gap-1 text-xs text-dimmed">
                <span className="shrink-0">{tool.deviceCn ?? 'No van'} ·</span>
                <span className="min-w-0 truncate font-mono">{tag.epc}</span>
            </div>
        </div>
        <RowMenu tool={tool} onRename={onRename} onRemove={onRemove} />
    </li>;
}

/** "12 min ago", with when it was last read and registered in full in a tooltip. */
function LastRead({ tag, now }: { tag: Tag; now: number }) {
    const registered = Date.parse(tag.createdAt);
    const lastRead = tag.lastReadAt ? Date.parse(tag.lastReadAt) : NaN;
    const details = [Number.isFinite(lastRead) && `Last read ${fullWhen(lastRead)}`, Number.isFinite(registered) && `Registered ${fullWhen(registered)}`].filter(Boolean).join('\n');
    const text = Number.isFinite(lastRead) ? relativeWhen(lastRead, now) : 'Never';
    return <Tooltip label={details} className="whitespace-pre-line"><span>{text}</span></Tooltip>;
}

function RowMenu({ tool, onRename, onRemove }: { tool: Tool; onRename: () => void; onRemove: () => void }) {
    return <Menu trigger={<IconButton aria-label={`Actions for ${tool.name}`}><Ellipsis size={16} /></IconButton>}>
        <MenuItem leftSection={<Pencil size={14} />} onClick={onRename}>Rename</MenuItem>
        <MenuItem tone="red" leftSection={<Trash2 size={14} />} onClick={onRemove}>Remove</MenuItem>
    </Menu>;
}
