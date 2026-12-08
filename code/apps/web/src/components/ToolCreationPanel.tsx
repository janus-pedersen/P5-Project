import { useState, type FormEvent } from 'react';
import { Alert, Button, Select, Stack, Text, TextInput, Textarea } from '@mantine/core';
import { Plus } from 'lucide-react';
import { RFIDTagDataSchema } from '@rfidtool/contract';
import { createTool, type Tool } from '../lib/tools';
import { SidePanel } from './SidePanel';

interface Props { opened: boolean; onClose: () => void; sessionTags: string[]; tools: Tool[]; vanIds: string[]; onCreated: () => void; onRegisterTag: () => void }

export function ToolCreationPanel({ opened, onClose, sessionTags, tools, vanIds, onCreated, onRegisterTag }: Props) {
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [selected, setSelected] = useState<string | null>(null);
    const [van, setVan] = useState<string | null>(null);
    const [manual, setManual] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const linked = new Set(tools.map(tool => tool.epc).filter(Boolean));
    const choices = sessionTags.filter(epc => !linked.has(epc));
    async function submit(event: FormEvent) {
        event.preventDefault();
        if (!name.trim()) { setError('Enter a tool name.'); return; }
        let epc: string | null;
        if (selected === '__manual__') {
            const result = RFIDTagDataSchema.shape.epc.safeParse(manual);
            if (!result.success) { setError(result.error.issues[0]?.message ?? 'Invalid tag EPC'); return; }
            epc = result.data;
        } else epc = selected;
        if (epc && linked.has(epc)) { setError('This tag is already linked to a loaded tool.'); return; }
        setError(''); setLoading(true);
        try { await createTool(name.trim(), description.trim(), epc, van); setName(''); setDescription(''); setSelected(null); setVan(null); setManual(''); onCreated(); }
        catch (e) { setError(e instanceof Error ? e.message : 'Unable to create tool'); }
        finally { setLoading(false); }
    }
    return <SidePanel opened={opened} onClose={onClose} icon={<Plus size={20} />} title="Create tool" subtitle="Add a tool to the company list">
        <form onSubmit={submit}><Stack>
            <TextInput label="Name" required value={name} onChange={event => setName(event.currentTarget.value)} />
            <Textarea label="Description" value={description} onChange={event => setDescription(event.currentTarget.value)} />
            <TextInput label="Image" placeholder="Image upload is not available yet" disabled description="The current server does not store tool images." />
            <Select label="Belongs in van" placeholder="No van" clearable value={van} onChange={setVan} data={vanIds}
                description="The van shows this tool as missing when its reader doesn’t detect it." />
            <Select label="RFID tag" placeholder="No tag selected" clearable value={selected} onChange={setSelected}
                data={[...choices.map(value => ({ value, label: value })), { value: '__manual__', label: 'Enter an existing tag EPC' }]} />
            {selected === '__manual__' && <TextInput label="Existing tag EPC" required value={manual} onChange={event => setManual(event.currentTarget.value)} />}
            <Text size="xs" c="dimmed">Only tags registered in this session are listed. For other tags, enter an existing EPC; the server does not yet list all tags or enforce unique tool assignments.</Text>
            <Button variant="subtle" onClick={onRegisterTag}>Register a tag</Button>
            {error && <Alert color="red" role="alert">{error}</Alert>}
            <Button type="submit" loading={loading}>Create tool</Button>
        </Stack></form>
    </SidePanel>;
}
