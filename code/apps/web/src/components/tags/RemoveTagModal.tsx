import { Alert, Button, Group, Modal, Stack, Text } from '@mantine/core';
import { deleteTag, type Tag } from '../../lib/tools';
import { TagCode } from './TagCode';
import { useSaving } from './tagHelpers';

interface Props { opened: boolean; onClose: () => void; tag: Tag; onChanged: () => Promise<void> }

/** Removing a tag also deletes the tool on it, so this spells that out before doing it. */
export function RemoveTagModal({ opened, onClose, tag, onChanged }: Props) {
    const { saving, error, run } = useSaving();

    async function remove() {
        const done = await run(async () => { await deleteTag(tag.epc); await onChanged(); });
        if (done) onClose();
    }

    return <Modal opened={opened} onClose={onClose} title={tag.tool ? `Remove "${tag.tool.name}"?` : 'Remove this tag?'} centered
        closeOnEscape={!saving} closeOnClickOutside={!saving} withCloseButton={!saving}>
        <Stack>
            <div>
                <Text size="sm" c="dimmed">Tag code</Text>
                <TagCode code={tag.epc} />
            </div>
            <Text size="sm">
                {tag.tool
                    ? <>This deletes the tool <b>"{tag.tool.name}"</b> and its location history. If a van reads this tag again it will show up as a new tag.</>
                    : 'This removes the tag. If a van reads it again it will show up as a new tag again.'}
            </Text>
            {error && <Alert color="red" role="alert">{error}</Alert>}
            <Group justify="flex-end" gap="xs">
                <Button variant="default" onClick={onClose} disabled={saving} data-autofocus>Cancel</Button>
                <Button color="red" onClick={() => void remove()} loading={saving}>{tag.tool ? 'Delete tool and tag' : 'Remove tag'}</Button>
            </Group>
        </Stack>
    </Modal>;
}
