import type { ComponentProps } from 'react';
import { cn } from './cn';
import { FILLED, SOFT, type Tone } from './tones';

interface Props extends ComponentProps<'span'> { tone?: Tone; variant?: 'filled' | 'light'; size?: 'sm' | 'md' }

/** A small rounded label, such as a count or "Online". */
export function Badge({ tone = 'primary', variant = 'light', size = 'md', className, ...props }: Props) {
    return <span {...props} className={cn(
        'inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-full font-bold uppercase tracking-wide tabular-nums',
        size === 'sm' ? 'h-[18px] min-w-[18px] px-1.5 text-[10px]' : 'h-5 px-2 text-[11px]',
        variant === 'filled' ? FILLED[tone] : SOFT[tone],
        className
    )} />;
}
