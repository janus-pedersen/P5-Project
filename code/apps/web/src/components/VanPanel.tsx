import { useState, type ReactNode } from 'react';
import { ActionIcon, Alert, Badge, Button, Drawer, Group, Loader, Paper, Progress, Select, Stack, Text, ThemeIcon, Tooltip, type MantineColor } from '@mantine/core';
import { CircleAlert, CircleCheck, CircleHelp, PackagePlus, Plus, Truck, X } from 'lucide-react';
import { setToolVan, type Tool, type ToolEvent } from '../lib/tools';
import { vanInventory, type VanToolRow, type VanToolStatus } from '../lib/vanInventory';
import { ToolIcon } from './ToolIcon';

interface Props {
    opened: boolean; onClose: () => void; vanId: string | null;
    tools: Tool[]; events: Record<string, ToolEvent[]>; failedIds: string[]; time: number; loading: boolean;
    onChanged: () => Promise<void> | void;
}

const STATUS_COLOR: Record<VanToolStatus, MantineColor> = { onBoard: 'green', missing: 'red', extra: 'blue', unknown: 'gray' };
const when = (timestamp: number) => new Date(timestamp).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function whereabouts(row: VanToolRow<Tool>, vanId: string): string {
    const { last, status, tool } = row;
    if (status === 'unknown') return 'Reports could not be loaded';
    if (status === 'onBoard') return last ? `Detected in this van · ${when(last.timestamp)}` : 'In this van';
    if (status === 'extra') return tool.deviceCn ? `Belongs in ${tool.deviceCn}` : 'Not on any van’s list';
    if (!last) return tool.epc ? 'Never detected' : 'No RFID tag, so it can’t be detected';
    if (last.kind === 'REMOVED') return `${last.deviceId === vanId ? 'Taken out' : `Taken out of ${last.deviceId}`} · ${when(last.timestamp)}`;
    return `In ${last.deviceId} · ${when(last.timestamp)}`;
}

function Section({ title, icon, color, count, children }: { title: string; icon: ReactNode; color: MantineColor; count: number; children: ReactNode }) {
    if (!count) return null;
    return <section>
        <Group gap={6} mb={6}><ThemeIcon variant="transparent" color={color} size="sm">{icon}</ThemeIcon><Text fw={600} size="sm">{title}</Text><Badge size="sm" variant="light" color={color}>{count}</Badge></Group>
        <Paper withBorder radius="md" className="van-tool-list">{children}</Paper>
    </section>;
}

export function VanPanel({ opened, onClose, vanId, tools, events, failedIds, time, loading, onChanged }: Props) {
    const [savingId, setSavingId] = useState<string | null>(null);
    const [error, setError] = useState('');
    const [adding, setAdding] = useState<string | null>(null);
    if (!vanId) return <Drawer opened={opened} onClose={onClose} position="right" size="md" title="Van" />;
    const van: string = vanId;
    const rows = vanInventory(vanId, tools, events, failedIds, time);
    const byStatus = (status: VanToolStatus) => rows.filter(row => row.status === status);
    const missing = [...byStatus('missing'), ...byStatus('unknown')];
    const onBoard = byStatus('onBoard');
    const extra = byStatus('extra');
    const expected = onBoard.length + missing.length;
    const addable = tools.filter(tool => tool.deviceCn !== vanId).sort((a, b) => a.name.localeCompare(b.name));

    async function assign(toolId: string, deviceCn: string | null) {
        setSavingId(toolId); setError('');
        try { await setToolVan(toolId, deviceCn); await onChanged(); }
        catch (e) { setError(e instanceof Error ? e.message : 'Could not update the van’s tool list.'); }
        finally { setSavingId(null); }
    }

    function toolRow(row: VanToolRow<Tool>) {
        const { tool, status } = row;
        const saving = savingId === tool.id;
        const action = status === 'extra'
            ? <Tooltip label="Add to this van’s list"><ActionIcon variant="subtle" aria-label={`Add ${tool.name} to ${van}’s list`} loading={saving} onClick={() => void assign(tool.id, van)}><Plus size={17} /></ActionIcon></Tooltip>
            : <Tooltip label="Remove from this van’s list"><ActionIcon variant="subtle" color="gray" aria-label={`Remove ${tool.name} from ${van}’s list`} loading={saving} onClick={() => void assign(tool.id, null)}><X size={17} /></ActionIcon></Tooltip>;
        return <Group key={tool.id} className="van-tool-row" gap="sm" wrap="nowrap" p="sm">
            <ToolIcon name={tool.name} description={tool.description} color={STATUS_COLOR[status]} />
            <div className="van-tool-text"><Text size="sm" fw={600} truncate>{tool.name}</Text><Text size="xs" c={status === 'missing' ? 'red' : 'dimmed'} truncate>{whereabouts(row, van)}</Text></div>
            {action}
        </Group>;
    }

    return <Drawer opened={opened} onClose={onClose} position="right" size="md"
        title={<Group gap="sm" wrap="nowrap"><ThemeIcon variant="light" size="lg" radius="md"><Truck size={18} /></ThemeIcon><div><Text fw={700} size="lg" lh={1.2}>{vanId}</Text><Text size="xs" c="dimmed">Tools at {when(time)}</Text></div></Group>}>
        <Stack gap="lg">
            {expected > 0 ? <div>
                <Group justify="space-between" mb={6}><Text size="sm" fw={600}>{onBoard.length} of {expected} tools on board</Text>{loading && <Loader size="xs" />}</Group>
                <Progress value={(onBoard.length / expected) * 100} color={missing.length ? 'red' : 'green'} radius="xl" aria-label="Share of this van’s tools that are on board" />
            </div> : <Alert color="gray" icon={<PackagePlus size={18} />}>No tools are on this van’s list yet. Add the tools that should always be in it below.</Alert>}
            {error && <Alert color="red" withCloseButton onClose={() => setError('')}>{error}</Alert>}
            <Section title="Missing" icon={<CircleAlert size={16} />} color="red" count={missing.length}>{missing.map(toolRow)}</Section>
            <Section title="On board" icon={<CircleCheck size={16} />} color="green" count={onBoard.length}>{onBoard.map(toolRow)}</Section>
            <Section title="In the van, but not on its list" icon={<CircleHelp size={16} />} color="blue" count={extra.length}>{extra.map(toolRow)}</Section>
            <Group gap="xs" align="flex-end" wrap="nowrap">
                <Select style={{ flex: 1 }} label="Add a tool to this van’s list" placeholder="Search tools" searchable clearable nothingFoundMessage="No tools found"
                    value={adding} onChange={setAdding}
                    data={addable.map(tool => ({ value: tool.id, label: tool.deviceCn ? `${tool.name} (moves from ${tool.deviceCn})` : tool.name }))}
                    renderOption={({ option }) => {
                        const tool = addable.find(item => item.id === option.value);
                        return <Group gap="sm" wrap="nowrap">{tool && <ToolIcon name={tool.name} description={tool.description} size={26} />}<Text size="sm">{option.label}</Text></Group>;
                    }} />
                <Button disabled={!adding} loading={adding !== null && savingId === adding} onClick={async () => { if (adding) { await assign(adding, vanId); setAdding(null); } }}>Add</Button>
            </Group>
            <Text size="xs" c="dimmed">Based on the van’s last RFID readings at the selected time, so a tool may have moved since.</Text>
        </Stack>
    </Drawer>;
}
