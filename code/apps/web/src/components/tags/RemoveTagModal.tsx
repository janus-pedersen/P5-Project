import { deleteTag, type Tag } from '../../lib/tools';
import { Alert, Button, Modal, ModalActions } from '../ui';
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

    return <Modal opened={opened} onClose={onClose} title={tag.tool ? `Remove "${tag.tool.name}"?` : 'Remove this tag?'} dismissible={!saving}>
        <div className="flex flex-col gap-4">
            <TagCode code={tag.epc} />
            <p className="text-sm">
                {tag.tool ? 'This also deletes the tool and its location history.' : 'If a van reads it again, it shows up as a new tag.'}
            </p>
            {error && <Alert tone="red" role="alert">{error}</Alert>}
            <ModalActions stacked>
                <Button variant="outline" onClick={onClose} disabled={saving} data-autofocus>Cancel</Button>
                <Button tone="red" onClick={() => void remove()} loading={saving}>{tag.tool ? 'Delete tool and tag' : 'Remove tag'}</Button>
            </ModalActions>
        </div>
    </Modal>;
}
