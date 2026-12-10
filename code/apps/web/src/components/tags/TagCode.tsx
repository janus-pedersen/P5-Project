import { Check, Copy } from 'lucide-react';
import { useClipboard } from '../../hooks/useClipboard';
import { cn, IconButton, Tooltip } from '../ui';

/**
 * A tag code in monospace, cut short with the full code in a tooltip, and a button to copy it.
 * `copy="hover"` shows the button only while the pointer is on the surrounding `group/row` or focus is inside it (and
 * never on phones), so a list of codes isn't a column of copy icons.
 */
export function TagCode({ code, copy = 'always', className }: { code: string; copy?: 'always' | 'hover'; className?: string }) {
    const { copied, copy: copyText } = useClipboard(1500);
    return <div className={cn('flex min-w-0 max-w-full items-center gap-1', className)}>
        <Tooltip label={code} delay={300} className="max-w-80">
            <span tabIndex={0} aria-label={`Tag code ${code}`} className="min-w-0 truncate rounded-xs font-mono text-sm">{code}</span>
        </Tooltip>
        <Tooltip label={copied ? 'Copied' : 'Copy tag code'}>
            <IconButton size="sm" tone={copied ? 'green' : 'gray'} onClick={() => copyText(code)} aria-label={copied ? 'Tag code copied' : 'Copy tag code'}
                className={cn(copy === 'hover' && !copied && 'opacity-0 focus-visible:opacity-100 group-hover/row:opacity-100 group-focus-within/row:opacity-100 max-md:hidden')}>
                {copied ? <Check size={14} /> : <Copy size={14} />}
            </IconButton>
        </Tooltip>
    </div>;
}
