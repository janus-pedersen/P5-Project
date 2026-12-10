import { useState, type FormEvent } from 'react';
import { createTool, type Tag, type Tool } from '../../lib/tools';
import { Alert, Button, Modal, SegmentedControl, Select } from '../ui';
import { TagCode } from './TagCode';
import { linkTag, useSaving } from './tagHelpers';
import { EMPTY_TOOL, ToolFields, type ToolValues } from './ToolFields';

interface Props {
    opened: boolean;
    onClose: () => void;
    tag: Tag;
    /** Every company tool; the ones without a tag can be picked. */
    tools: Tool[];
    vans: string[];
    onChanged: () => Promise<void>;
}

type Mode = 'new' | 'existing';

/** Say what a tag a van has read is on: a new tool, or an existing tool that has no tag yet. */
export function NameTagModal({ opened, onClose, tag, tools, vans, onChanged }: Props) {
    const untagged = tools.filter(tool => tool.epc == null).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    const [mode, setMode] = useState<Mode>('new');
    const [tool, setTool] = useState<ToolValues>(EMPTY_TOOL);
    const [toolId, setToolId] = useState<string | null>(null);
    const [fieldError, setFieldError] = useState('');
    const { saving, error, run } = useSaving();

    async function submit(event: FormEvent) {
        event.preventDefault();
        const name = tool.name.trim();
        if (mode === 'new' && !name) { setFieldError('Give the tool a name.'); return; }
        if (mode === 'existing' && !toolId) { setFieldError('Pick the tool this tag is on.'); return; }
        setFieldError('');
        const done = await run(async () => {
            if (mode === 'new') await createTool(name, tool.description.trim(), tag.epc, tool.van);
            else if (toolId) await linkTag(toolId, tag.epc);
            await onChanged();
        });
        if (done) onClose();
    }

    return <Modal opened={opened} onClose={onClose} title="Name this tag" dismissible={!saving}>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
            <div>
                <div className="text-sm text-dimmed">Tag code</div>
                <TagCode code={tag.epc} />
            </div>
            <SegmentedControl fullWidth value={mode} disabled={saving} onChange={value => { setMode(value); setFieldError(''); }}
                data={[{ value: 'new', label: 'New tool' }, { value: 'existing', label: 'Existing tool' }]} aria-label="Put the tag on" />
            {mode === 'new'
                ? <ToolFields values={tool} onChange={next => { setTool(next); if (fieldError && next.name.trim()) setFieldError(''); }} vans={vans} nameError={fieldError} disabled={saving} autoFocusName />
                : untagged.length
                    ? <Select label="Tool" description="Only tools that don't have a tag yet are listed." placeholder="Pick a tool" required
                        options={untagged.map(item => ({ value: item.id, label: item.deviceCn ? `${item.name} (${item.deviceCn})` : item.name }))}
                        value={toolId} onChange={value => { setToolId(value); setFieldError(''); }} error={fieldError} disabled={saving} emptyMessage="No tool with that name" />
                    : <Alert tone="gray">Every tool already has a tag. Choose "New tool" to make one for this tag.</Alert>}
            {error && <Alert tone="red" role="alert">{error}</Alert>}
            {/* Phones: full-width buttons stacked at the bottom of the sheet, the main one on top within thumb reach. */}
            <div className="flex justify-end gap-2.5 max-md:flex-col-reverse max-md:*:w-full">
                <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
                <Button type="submit" loading={saving} disabled={mode === 'existing' && !untagged.length}>{mode === 'new' ? 'Create tool' : 'Put tag on tool'}</Button>
            </div>
        </form>
    </Modal>;
}
