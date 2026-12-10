import { Button, Group, Paper, Text, ThemeIcon, Title, Tooltip } from '@mantine/core';
import { ScanLine } from 'lucide-react';
import { fullWhen, shortWhen } from '../../lib/format';
import type { Tag } from '../../lib/tools';
import { TagCode } from './TagCode';

interface Props { tags: Tag[]; onName: (tag: Tag) => void; onRemove: (tag: Tag) => void }

/** Tags a van has read that nobody has named yet; shown first because they need someone to act. */
export function NewTagsSection({ tags, onName, onRemove }: Props) {
    return <Paper withBorder radius="md" className="tags-new" component="section" aria-labelledby="tags-new-title">
        <Group gap="sm" wrap="nowrap" align="flex-start" className="tags-new-header">
            <ThemeIcon color="yellow" variant="filled" size={32} radius="md" aria-hidden><ScanLine size={18} /></ThemeIcon>
            <div className="tags-grow">
                <Title order={2} size="h4" id="tags-new-title">New tags found</Title>
                <Text size="sm" c="dimmed">{tags.length} {tags.length === 1 ? 'tag a van has read but nobody has named yet' : 'tags a van has read but nobody has named yet'}</Text>
            </div>
        </Group>
        <ul className="tags-new-list">
            {tags.map(tag => {
                const found = Date.parse(tag.createdAt);
                const lastRead = tag.lastReadAt ? Date.parse(tag.lastReadAt) : NaN;
                return <li key={tag.epc} className="tags-new-row">
                    <div className="tags-grow">
                        <TagCode code={tag.epc} />
                        <Text size="xs" c="dimmed">
                            {Number.isFinite(found) && <Tooltip label={fullWhen(found)}><span>First read {shortWhen(found)}</span></Tooltip>}
                            {Number.isFinite(found) && Number.isFinite(lastRead) && ' · '}
                            {Number.isFinite(lastRead) && <Tooltip label={fullWhen(lastRead)}><span>Last read {shortWhen(lastRead)}</span></Tooltip>}
                        </Text>
                    </div>
                    <Group gap="xs" wrap="nowrap" className="tags-new-actions">
                        <Button size="xs" onClick={() => onName(tag)}>Name it</Button>
                        <Button size="xs" variant="subtle" color="red" onClick={() => onRemove(tag)}>Remove</Button>
                    </Group>
                </li>;
            })}
        </ul>
    </Paper>;
}
