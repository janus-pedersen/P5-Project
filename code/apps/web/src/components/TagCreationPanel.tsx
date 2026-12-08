import { useState, type FormEvent } from 'react';
import { Alert, Button, Stack, Text, TextInput } from '@mantine/core';
import { Tag } from 'lucide-react';
import { RFIDTagDataSchema } from '@rfidtool/contract';
import { registerTag } from '../lib/tools';
import { SidePanel } from './SidePanel';

interface Props { opened: boolean; onClose: () => void; onCreated: (epc: string) => void }

export function TagCreationPanel({ opened, onClose, onCreated }: Props) {
    const [epc, setEpc] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    async function submit(event: FormEvent) {
        event.preventDefault();
        const result = RFIDTagDataSchema.shape.epc.safeParse(epc);
        if (!result.success) { setError(result.error.issues[0]?.message ?? 'Invalid tag EPC'); return; }
        setError(''); setLoading(true);
        try { await registerTag(result.data); setEpc(''); onCreated(result.data); }
        catch (e) { setError(e instanceof Error ? e.message : 'Unable to register tag'); }
        finally { setLoading(false); }
    }
    return <SidePanel opened={opened} onClose={onClose} icon={<Tag size={20} />} title="Register RFID tag" subtitle="Add a tag so it can be linked to a tool">
        <form onSubmit={submit}><Stack>
            <Text size="sm" c="dimmed">Register the electronic product code (EPC) printed on or read from the tag.</Text>
            <TextInput label="Tag EPC" required value={epc} onChange={event => setEpc(event.currentTarget.value)} placeholder="E20000000001" />
            {error && <Alert color="red" role="alert">{error}</Alert>}
            <Button type="submit" loading={loading}>Register tag</Button>
        </Stack></form>
    </SidePanel>;
}
