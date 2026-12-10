import type { ReactNode } from 'react';
import { cn } from './cn';
import { FILLED, SOFT, type Tone } from './tones';

interface Props { children: ReactNode; size?: number; tone?: Tone; variant?: 'filled' | 'light'; round?: boolean; className?: string }

/** An icon on a coloured square (or circle), for headings and cards. Decorative: hidden from screen readers. */
export function IconBox({ children, size = 28, tone = 'primary', variant = 'filled', round, className }: Props) {
    return <span aria-hidden style={{ width: size, height: size }}
        className={cn('inline-flex shrink-0 items-center justify-center', round ? 'rounded-full' : 'rounded-md', variant === 'filled' ? FILLED[tone] : SOFT[tone], className)}>
        {children}
    </span>;
}
