import { useEffect, useState, type FormEvent } from 'react';
import { Alert, Anchor, Button, Group, Modal, SegmentedControl, Select, Stack, Text, TextInput, Textarea } from '@mantine/core';
import { TriangleAlert } from 'lucide-react';
import { RFIDTagDataSchema } from '@rfidtool/contract';
import { shortWhen } from '../../lib/format';
import { createTool, fetchTags, registerTag, setToolVan, type Tag, type Tool } from '../../lib/tools';
import { ToolIcon } from '../ToolIcon';

interface Props { opened: boolean; onClose: () => void; vanId: string; tools: Tool[]; onChanged: () => Promise<void> }
type Mode = 'existing' | 'new';

const byName = (a: Tool, b: Tool) => a.name.localeCompare(b.name, undefined, { numeric: true });
const message = (e: unknown, fallback: string) => e instanceof Error ? e.message : fallback;
const tagTime = (tag: Tag) => Date.parse(String(tag.createdAt)) || 0;

/** Put a tool on this van's list: one the company already has, or a new one with its tag. */
export function AddToolModal({ opened, onClose, vanId, tools, onChanged }: Props) {
    const [mode, setMode] = useState<Mode>('existing');
    const [toolId, setToolId] = useState<string | null>(null);
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [typing, setTyping] = useState(false);
    const [pickedTag, setPickedTag] = useState<string | null>(null);
    const [typedTag, setTypedTag] = useState('');
    const [tags, setTags] = useState<Tag[] | null>(null);
    const [tagsError, setTagsError] = useState('');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    // Load the tags each time the form opens, as a van may have read a new one since.
    useEffect(() => {
        if (!opened || mode !== 'new') return;
        const request = new AbortController();
        fetchTags(request.signal)
            .then(list => { setTags(list); setTagsError(''); })
            .catch(e => { if (!request.signal.aborted) { setTags([]); setTagsError(message(e, 'Could not load the tags.')); } });
        return () => request.abort();
    }, [opened, mode]);

    const usedTags = new Map(tools.filter(tool => tool.epc).map(tool => [tool.epc as string, tool]));
    const freeTags = (tags ?? []).filter(tag => !tag.tool && !usedTags.has(tag.epc)).sort((a, b) => tagTime(b) - tagTime(a));
    const typeTag = typing || (tags !== null && !freeTags.length);
    const candidates = tools.filter(tool => tool.deviceCn !== vanId);
    const loose = candidates.filter(tool => !tool.deviceCn).sort(byName);
    const elsewhere = candidates.filter(tool => tool.deviceCn).sort(byName);
    const chosen = candidates.find(tool => tool.id === toolId);
    const tagGiven = typeTag ? typedTag.trim() !== '' : pickedTag !== null;

    function close() {
        if (saving) return;
        setMode('existing'); setToolId(null); setName(''); setDescription(''); setTyping(false); setPickedTag(null); setTypedTag('');
        setTags(null); setTagsError(''); setError('');
        onClose();
    }

    async function submit(event: FormEvent) {
        event.preventDefault();
        setError('');
        if (mode === 'existing') {
            if (!toolId) { setError('Choose a tool.'); return; }
            setSaving(true);
            try { await setToolVan(toolId, vanId); await onChanged(); setSaving(false); close(); }
            catch (e) { setError(message(e, 'Could not add the tool.')); setSaving(false); }
            return;
        }
        if (!name.trim()) { setError('Give the tool a name.'); return; }
        let epc: string | null = null;
        if (typeTag && typedTag.trim()) {
            const result = RFIDTagDataSchema.shape.epc.safeParse(typedTag.replace(/\s+/g, ''));
            if (!result.success) { setError('That tag code doesn’t look right. It uses only the digits 0–9 and the letters A–F, in blocks of four.'); return; }
            epc = result.data;
        } else if (!typeTag) epc = pickedTag;
        const owner = epc && (usedTags.get(epc) ?? tags?.find(tag => tag.epc === epc)?.tool);
        if (owner) { setError(`That tag is already on “${owner.name}”.`); return; }
        setSaving(true);
        try {
            if (epc && typeTag) await registerTag(epc);
            await createTool(name.trim(), description.trim(), epc, vanId);
            await onChanged();
            setSaving(false); close();
        } catch (e) { setError(message(e, 'Could not create the tool.')); setSaving(false); }
    }

    const option = (tool: Tool) => ({ value: tool.id, label: tool.name });
    return <Modal opened={opened} onClose={close} title={<Text fw={700}>Add a tool to {vanId}</Text>} closeOnClickOutside={!saving} closeOnEscape={!saving}>
        <form onSubmit={submit}><Stack>
            <SegmentedControl fullWidth value={mode} onChange={value => { setMode(value as Mode); setError(''); }} disabled={saving}
                data={[{ value: 'existing', label: 'Existing tool' }, { value: 'new', label: 'New tool' }]} />

            {mode === 'existing' ? <>
                {candidates.length ? <Select label="Tool" placeholder="Search tools" searchable data-autofocus nothingFoundMessage="No tools found" value={toolId} onChange={setToolId}
                    data={[{ group: 'Not in any van', items: loose.map(option) }, { group: 'In other vans', items: elsewhere.map(option) }].filter(group => group.items.length)}
                    renderOption={({ option: item }) => {
                        const tool = candidates.find(candidate => candidate.id === item.value);
                        return <Group gap="sm" wrap="nowrap">
                            {tool && <ToolIcon name={tool.name} description={tool.description} size={28} />}
                            <div><Text size="sm">{item.label}</Text>{tool?.deviceCn && <Text size="xs" c="dimmed">moves from {tool.deviceCn}</Text>}</div>
                        </Group>;
                    }} />
                    : <Text size="sm" c="dimmed">Every company tool already belongs in this van. Create a new one instead.</Text>}
                {chosen?.deviceCn && <Text size="sm" c="dimmed">It will move off {chosen.deviceCn}’s list and onto this van’s.</Text>}
            </> : <>
                <TextInput label="Name" placeholder="Hammer drill" required data-autofocus value={name} onChange={event => setName(event.currentTarget.value)} />
                <Textarea label="Description" placeholder="Optional, such as the brand or model" autosize minRows={2} value={description} onChange={event => setDescription(event.currentTarget.value)} />
                <div>
                    {typeTag
                        ? <TextInput label="Tag" description="The code printed on the RFID tag stuck on the tool." placeholder="E200 3412 0123 4567"
                            styles={{ input: { fontFamily: 'var(--mantine-font-family-monospace)' } }} value={typedTag} onChange={event => setTypedTag(event.currentTarget.value)} />
                        : <Select label="Tag" description="Tags the vans have read that aren’t on a tool yet. Newest first." placeholder={tags === null ? 'Loading tags…' : 'Choose a tag'}
                            searchable clearable value={pickedTag} onChange={setPickedTag} disabled={tags === null} nothingFoundMessage="No unused tags"
                            styles={{ input: { fontFamily: 'var(--mantine-font-family-monospace)' } }}
                            data={freeTags.map(tag => ({ value: tag.epc, label: tag.epc }))}
                            renderOption={({ option: item }) => {
                                const tag = freeTags.find(candidate => candidate.epc === item.value);
                                return <div><Text size="sm" ff="monospace">{item.label}</Text>{tag && tagTime(tag) > 0 && <Text size="xs" c="dimmed">First read {shortWhen(tagTime(tag))}</Text>}</div>;
                            }} />}
                    {typeTag
                        ? freeTags.length > 0 && <Anchor component="button" type="button" size="sm" mt={6} onClick={() => setTyping(false)}>Choose from unused tags instead</Anchor>
                        : <Anchor component="button" type="button" size="sm" mt={6} onClick={() => { setTyping(true); setPickedTag(null); }}>Type a tag code instead</Anchor>}
                    {tagsError && <Text size="xs" c="dimmed" mt={4}>Could not load the unused tags ({tagsError}), but you can type a tag code.</Text>}
                </div>
                {!tagGiven && <Group gap={6} wrap="nowrap" align="flex-start">
                    <TriangleAlert size={16} color="var(--mantine-color-yellow-filled)" style={{ flex: 'none', marginTop: 2 }} aria-hidden />
                    <Text size="sm" c="dimmed">A tag is optional, but without one no van can see the tool, so it will always show as missing.</Text>
                </Group>}
            </>}

            {error && <Alert color="red" role="alert">{error}</Alert>}
            <Group justify="flex-end" gap="xs">
                <Button variant="default" onClick={close} disabled={saving}>Cancel</Button>
                <Button type="submit" loading={saving} disabled={mode === 'existing' && !toolId}>{mode === 'existing' ? 'Add to this van' : 'Create tool'}</Button>
            </Group>
        </Stack></form>
    </Modal>;
}
