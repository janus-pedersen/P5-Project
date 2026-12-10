import { Anchor, Button, Group, Paper, Text, Tooltip } from '@mantine/core';
import { Pencil, Trash2 } from 'lucide-react';
import { fullWhen, shortWhen } from '../../lib/format';
import type { Tag, Tool } from '../../lib/tools';
import { routeHref } from '../../router';
import { ToolIcon } from '../ToolIcon';
import { TagCode } from './TagCode';

interface Props { tags: Tag[]; onRename: (tag: Tag) => void; onRemove: (tag: Tag) => void }

/** Tags that are on a tool: which tool, which van it belongs in, when the tag was registered and last read. */
export function TagList({ tags, onRename, onRemove }: Props) {
    return <Paper withBorder radius="md" className="tags-list">
        <ul className="tags-list-items">
            {tags.map(tag => tag.tool && <TagRow key={tag.epc} tag={tag} tool={tag.tool} onRename={() => onRename(tag)} onRemove={() => onRemove(tag)} />)}
        </ul>
    </Paper>;
}

function TagRow({ tag, tool, onRename, onRemove }: { tag: Tag; tool: Tool; onRename: () => void; onRemove: () => void }) {
    const registered = Date.parse(tag.createdAt);
    const lastRead = tag.lastReadAt ? Date.parse(tag.lastReadAt) : NaN;
    return <li className="tags-row">
        <div className="tags-row-icon"><ToolIcon name={tool.name} description={tool.description} size={36} /></div>
        <div className="tags-row-tool">
            <Text fw={600} size="sm" className="tags-break">{tool.name}</Text>
            <Text size="xs" c="dimmed">
                {tool.deviceCn ? <>Belongs in <Anchor href={routeHref({ page: 'van', vanId: tool.deviceCn })} size="xs" inherit>{tool.deviceCn}</Anchor></> : 'No van set'}
                {Number.isFinite(registered) && <> · <Tooltip label={fullWhen(registered)}><span>Registered {shortWhen(registered)}</span></Tooltip></>}
                {Number.isFinite(lastRead) && <> · <Tooltip label={fullWhen(lastRead)}><span>Last read {shortWhen(lastRead)}</span></Tooltip></>}
            </Text>
        </div>
        <div className="tags-row-code">
            <Text size="xs" c="dimmed" className="tags-row-code-label">Tag code</Text>
            <TagCode code={tag.epc} />
        </div>
        <Group gap={4} wrap="nowrap" className="tags-row-actions">
            <Button size="xs" variant="subtle" color="gray" leftSection={<Pencil size={14} />} onClick={onRename} aria-label={`Rename ${tool.name}`}>Rename</Button>
            <Button size="xs" variant="subtle" color="red" leftSection={<Trash2 size={14} />} onClick={onRemove} aria-label={`Remove ${tool.name}`}>Remove</Button>
        </Group>
    </li>;
}
