import { useState, type FormEvent } from 'react';
import { Alert, Button, Group, Modal, Stack, TextInput } from '@mantine/core';
import { updateTool, type Tool } from '../../lib/tools';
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

    return <Modal opened={opened} onClose={onClose} title="Rename tool" centered closeOnEscape={!saving} closeOnClickOutside={!saving} withCloseButton={!saving}>
        <form onSubmit={submit} noValidate><Stack>
            <TextInput label="Tool name" description="The new name shows everywhere this tool is listed." required value={name} error={nameError} disabled={saving}
                data-autofocus onFocus={event => event.currentTarget.select()} onChange={event => { setName(event.currentTarget.value); if (nameError) setNameError(''); }} />
            {error && <Alert color="red" role="alert">{error}</Alert>}
            <Group justify="flex-end" gap="xs">
                <Button variant="default" onClick={onClose} disabled={saving}>Cancel</Button>
                <Button type="submit" loading={saving}>Save name</Button>
            </Group>
        </Stack></form>
    </Modal>;
}
