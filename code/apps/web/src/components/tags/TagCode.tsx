import { Check, Copy } from 'lucide-react';
import { useClipboard } from '../../hooks/useClipboard';
import { IconButton, Tooltip } from '../ui';

/** A tag code in monospace, cut short with the full code in a tooltip, and a button to copy it. */
export function TagCode({ code }: { code: string }) {
    const { copied, copy } = useClipboard(1500);
    return <div className="flex min-w-0 max-w-full items-center gap-1">
        <Tooltip label={code} delay={300} className="max-w-80">
            <span tabIndex={0} aria-label={`Tag code ${code}`} className="min-w-0 truncate rounded-xs font-mono text-sm">{code}</span>
        </Tooltip>
        <Tooltip label={copied ? 'Copied' : 'Copy tag code'}>
            <IconButton size="sm" tone={copied ? 'green' : 'gray'} onClick={() => copy(code)} aria-label={copied ? 'Tag code copied' : 'Copy tag code'}>
                {copied ? <Check size={14} /> : <Copy size={14} />}
            </IconButton>
        </Tooltip>
    </div>;
}
