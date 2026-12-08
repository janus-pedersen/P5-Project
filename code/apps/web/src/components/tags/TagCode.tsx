import { ActionIcon, CopyButton, Group, Text, Tooltip } from '@mantine/core';
import { Check, Copy } from 'lucide-react';

/** A tag code in monospace, cut short with the full code in a tooltip, and a button to copy it. */
export function TagCode({ code }: { code: string }) {
    return <Group gap={4} wrap="nowrap" className="tags-code">
        <Tooltip label={code} openDelay={300} multiline maw={320} style={{ overflowWrap: 'anywhere' }}>
            <Text ff="monospace" size="sm" truncate="end" className="tags-code-text" tabIndex={0} aria-label={`Tag code ${code}`}>{code}</Text>
        </Tooltip>
        <CopyButton value={code} timeout={1500}>
            {({ copied, copy }) => <Tooltip label={copied ? 'Copied' : 'Copy tag code'} withArrow>
                <ActionIcon variant="subtle" color={copied ? 'teal' : 'gray'} size="sm" onClick={copy} aria-label={copied ? 'Tag code copied' : 'Copy tag code'}>
                    {copied ? <Check size={14} /> : <Copy size={14} />}
                </ActionIcon>
            </Tooltip>}
        </CopyButton>
    </Group>;
}
