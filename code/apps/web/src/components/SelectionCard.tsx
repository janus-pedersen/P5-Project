import type { ReactNode } from 'react';
import { CloseButton, Group, Paper, Text, ThemeIcon, Transition, type MantineColor } from '@mantine/core';
import { useReducedMotion } from '@mantine/hooks';

interface Props { mounted: boolean; icon: ReactNode; color?: MantineColor; title: string; description: string; onClose: () => void }

/** Names what the map is showing, such as one tool's history, with a button to stop showing it. */
export function SelectionCard({ mounted, icon, color, title, description, onClose }: Props) {
    const reducedMotion = useReducedMotion();
    return <Transition mounted={mounted} transition="slide-up" duration={reducedMotion ? 0 : 180}>
        {style => <Paper className="selection-card" component="section" aria-label="Shown on the map" shadow="md" radius="md" p="sm" withBorder style={style}>
            <Group gap="sm" wrap="nowrap"><ThemeIcon variant="light" color={color} size="lg" radius="md">{icon}</ThemeIcon>
                <div className="selection-card-text"><Text size="sm" fw={600} truncate>{title}</Text><Text size="xs" c="dimmed" truncate>{description}</Text></div>
                <CloseButton aria-label="Stop showing" onClick={onClose} />
            </Group>
        </Paper>}
    </Transition>;
}
