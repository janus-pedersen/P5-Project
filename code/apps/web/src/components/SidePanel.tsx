import type { ReactNode } from 'react';
import { Drawer, Group, Stack, Text, ThemeIcon } from '@mantine/core';

export const PANEL_ICON_SIZE = 40;

interface Props {
    opened: boolean; onClose: () => void;
    /** A lucide icon shown in the header tile, or a ready-made tile such as a ToolIcon. */
    icon: ReactNode; tile?: boolean;
    title: ReactNode; subtitle?: ReactNode;
    /** A small dimmed note that always sits last, under the content. */
    note?: ReactNode;
    children?: ReactNode;
}

/** The one frame every side panel uses: same width, an icon + title + subtitle header, evenly spaced content and an optional note at the end. */
export function SidePanel({ opened, onClose, icon, tile = false, title, subtitle, note, children }: Props) {
    return <Drawer opened={opened} onClose={onClose} position="right" size="lg" classNames={{ title: 'side-panel-title' }}
        title={<Group gap="sm" wrap="nowrap">
            {tile ? icon : <ThemeIcon variant="light" size={PANEL_ICON_SIZE} radius="md" aria-hidden>{icon}</ThemeIcon>}
            <div className="side-panel-heading"><Text fw={700} size="lg" lh={1.2} truncate>{title}</Text>{subtitle && <Text size="xs" c="dimmed" truncate>{subtitle}</Text>}</div>
        </Group>}>
        <Stack gap="md">
            {children}
            {note && <Text size="xs" c="dimmed">{note}</Text>}
        </Stack>
    </Drawer>;
}
