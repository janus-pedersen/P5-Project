import { useState, type FormEvent } from 'react';
import { Alert, Button, Group, Modal, Stack, TextInput } from '@mantine/core';
import { createTool, registerTag, type Tag } from '../../lib/tools';
import { checkTagCode, useSaving } from './tagHelpers';
import { EMPTY_TOOL, ToolFields, type ToolValues } from './ToolFields';

interface Props {
    opened: boolean;
    onClose: () => void;
    tags: Tag[];
    vans: string[];
    /** Reloads the lists; awaited before the dialog closes so the new tag is already shown. */
    onChanged: () => Promise<void>;
}

/** Register a tag and create the tool it is on in one step. */
export function RegisterTagModal({ opened, onClose, tags, vans, onChanged }: Props) {
    const [code, setCode] = useState('');
    const [codeError, setCodeError] = useState('');
    const [tool, setTool] = useState<ToolValues>(EMPTY_TOOL);
    const [nameError, setNameError] = useState('');
    const { saving, error, run } = useSaving();

    function checkCode(): string | undefined {
        const result = checkTagCode(code);
        if (result.error !== undefined) { setCodeError(result.error); return undefined; }
        const owner = tags.find(tag => tag.epc === result.code)?.tool;
        if (owner) { setCodeError(`This tag is already on "${owner.name}". Remove it there first, or rename that tool.`); return undefined; }
        setCodeError('');
        return result.code;
    }

    async function submit(event: FormEvent) {
        event.preventDefault();
        const epc = checkCode();
        const name = tool.name.trim();
        setNameError(name ? '' : 'Give the tool a name.');
        if (!epc || !name) return;
        const done = await run(async () => {
            await registerTag(epc);
            try { await createTool(name, tool.description.trim(), epc, tool.van); }
            catch (e) {
                await onChanged();
                throw new Error(`The tag was saved, but the tool could not be created. ${e instanceof Error ? e.message : ''} You can name it under "New tags found".`, { cause: e });
            }
            await onChanged();
        });
        if (done) onClose();
    }

    return <Modal opened={opened} onClose={onClose} title="Register tag" centered closeOnEscape={!saving} closeOnClickOutside={!saving} withCloseButton={!saving}>
        <form onSubmit={submit} noValidate><Stack>
            <TextInput label="Tag code" description="Printed on the tag, or shown here under new tags once a van has read it." placeholder="E200 3412 0123 4567"
                required value={code} error={codeError} disabled={saving} data-autofocus autoComplete="off" autoCapitalize="characters" spellCheck={false}
                classNames={{ input: 'tags-code-input' }} onChange={event => { setCode(event.currentTarget.value); if (codeError) setCodeError(''); }} onBlur={() => { if (code.trim()) checkCode(); }} />
            <ToolFields values={tool} onChange={next => { setTool(next); if (nameError && next.name.trim()) setNameError(''); }} vans={vans} nameError={nameError} disabled={saving} />
            {error && <Alert color="red" role="alert">{error}</Alert>}
            <Group justify="flex-end" gap="xs">
                <Button variant="default" onClick={onClose} disabled={saving}>Cancel</Button>
                <Button type="submit" loading={saving}>Register tag</Button>
            </Group>
        </Stack></form>
    </Modal>;
}
