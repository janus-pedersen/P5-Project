import type { ReactNode } from 'react';
import { Group, Stack, Text, Title } from '@mantine/core';

interface Props {
    title: ReactNode;
    subtitle?: ReactNode;
    /** Buttons on the right of the title, such as "Add tool". */
    actions?: ReactNode;
    /** Shown above the title, such as a "Back to fleet" link. */
    back?: ReactNode;
    children?: ReactNode;
}

/** The frame every list page uses: title, subtitle and actions on one row, then the content, at a readable width. */
export function Page({ title, subtitle, actions, back, children }: Props) {
    return <div className="page">
        <Stack gap="lg">
            <div>
                {back}
                <Group justify="space-between" align="flex-end" gap="sm">
                    <div className="page-heading">
                        <Title order={1} size="h2">{title}</Title>
                        {subtitle && <Text c="dimmed" size="sm" mt={2}>{subtitle}</Text>}
                    </div>
                    {actions && <Group gap="xs">{actions}</Group>}
                </Group>
            </div>
            {children}
        </Stack>
    </div>;
}
