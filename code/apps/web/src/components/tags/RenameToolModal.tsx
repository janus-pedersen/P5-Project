import { useState, type FormEvent } from 'react';
import { updateTool, type Tool } from '../../lib/tools';
import { Alert, Button, Modal, TextField } from '../ui';
import { useSaving } from './tagHelpers';

interface Props { opened: boolean; onClose: () => void; tool: Tool; onChanged: () => Promise<void> }

/** Rename the tool a tag is on. Enter saves; Escape closes without saving. */
export function RenameToolModal({ opened, onClose, tool, onChanged }: Props) {
    const [name, setName] = useState(tool.name);
    const [nameError, setNameError] = useState('');
    const { saving, error, run } = useSaving();

    async function submit(event: FormEvent) {
        event.preventDefault();
        const trimmed = name.trim();
        if (!trimmed) { setNameError('The name can\'t be empty.'); return; }
        if (trimmed === tool.name) { onClose(); return; }
        const done = await run(async () => { await updateTool(tool.id, { name: trimmed }); await onChanged(); });
        if (done) onClose();
    }

    return <Modal opened={opened} onClose={onClose} title="Rename tool" dismissible={!saving}>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
            <TextField label="Tool name" description="The new name shows everywhere this tool is listed." required value={name} error={nameError} disabled={saving}
                data-autofocus onFocus={event => event.currentTarget.select()} onChange={event => { setName(event.currentTarget.value); if (nameError) setNameError(''); }} />
            {error && <Alert tone="red" role="alert">{error}</Alert>}
            {/* Phones: full-width buttons stacked at the bottom of the sheet, the main one on top within thumb reach. */}
            <div className="flex justify-end gap-2.5 max-md:flex-col-reverse max-md:*:w-full">
                <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
                <Button type="submit" loading={saving}>Save name</Button>
            </div>
        </form>
    </Modal>;
}
