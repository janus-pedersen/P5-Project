import { useState, type FormEvent } from 'react';
import { setToolVan, type Tool } from '../../lib/tools';
import { Alert, Button, Modal, ModalActions } from '../ui';
import { useSaving } from './tagHelpers';
import { VanSelect } from './ToolFields';

interface Props { opened: boolean; onClose: () => void; tool: Tool; vans: string[]; onChanged: () => Promise<void> }

/** Pick which van a tool belongs in, or clear the choice to take it off every van's list. */
export function ChangeVanModal({ opened, onClose, tool, vans, onChanged }: Props) {
    const [van, setVan] = useState(tool.deviceCn);
    const { saving, error, run } = useSaving();
    // Keep the tool's own van in the list even while the vans are still loading, so it doesn't look like it has none.
    const choices = tool.deviceCn && !vans.includes(tool.deviceCn) ? [tool.deviceCn, ...vans] : vans;

    async function submit(event: FormEvent) {
        event.preventDefault();
        if (van === tool.deviceCn) { onClose(); return; }
        const done = await run(async () => { await setToolVan(tool.id, van); await onChanged(); });
        if (done) onClose();
    }

    return <Modal opened={opened} onClose={onClose} title="Change van" dismissible={!saving}>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
            <p className="text-sm [overflow-wrap:anywhere]">Which van does <strong className="font-semibold text-strong">{tool.name}</strong> belong in?</p>
            <VanSelect value={van} onChange={setVan} vans={choices} disabled={saving} autoFocus />
            {error && <Alert tone="red" role="alert">{error}</Alert>}
            <ModalActions stacked>
                <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
                <Button type="submit" loading={saving}>Save van</Button>
            </ModalActions>
        </form>
    </Modal>;
}
