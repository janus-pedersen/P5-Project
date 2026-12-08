import { ActionIcon, Group, Paper, Text, ThemeIcon, Transition } from '@mantine/core';
import { useReducedMotion } from '@mantine/hooks';
import { Tag, Truck, Wrench, X } from 'lucide-react';
import type { Tool } from '../lib/tools';
import { useSelection } from '../selection/SelectionContext';

export function SelectionCard({ tools, hidden = false }: { tools: Tool[]; hidden?: boolean }) {
    const { selection, setSelection } = useSelection();
    const reducedMotion = useReducedMotion();
    const tool = selection?.kind === 'tool' ? tools.find(item => item.id === selection.id) : selection?.kind === 'tag' ? tools.find(item => item.epc === selection.id) : undefined;
    const title = selection?.kind === 'tool' ? tool?.name ?? selection.id : selection?.id;
    const description = selection?.kind === 'tool' ? (tool?.epc ? `Tag · ${tool.epc}` : 'No tag assigned') : selection?.kind === 'tag' ? (tool ? `Tool · ${tool.name}` : 'Tool assignment unknown') : 'Vehicle';
    const Icon = selection?.kind === 'tool' ? Wrench : selection?.kind === 'tag' ? Tag : Truck;
    return <Transition mounted={selection !== null && !hidden} transition="slide-up" duration={reducedMotion ? 0 : 180}>
        {style => <Paper className="selection-card" component="section" aria-label="Selected entity" shadow="md" radius="md" p="sm" withBorder style={style}>
            <Group gap="sm" wrap="nowrap"><ThemeIcon variant="light" size="lg" radius="md"><Icon size={18} /></ThemeIcon>
                <div className="selection-card-text"><Text size="sm" fw={600} truncate>{title}</Text><Text size="xs" c="dimmed" truncate>{description}</Text></div>
                <ActionIcon variant="subtle" color="gray" aria-label="Deselect" onClick={() => setSelection(null)}><X size={16} /></ActionIcon>
            </Group>
        </Paper>}
    </Transition>;
}
