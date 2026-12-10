import type { ComponentProps } from 'react';
import { cn } from './cn';

type Props = ComponentProps<'div'> & { as?: 'div' | 'section' | 'article' | 'li' | 'ul' | 'nav' };

/** A white (or dark) box with a border and rounded corners, which most content sits in. Add padding with a class. */
export function Card({ as = 'div', className, ...props }: Props) {
    const Tag = as as 'div';
    return <Tag {...props} className={cn('rounded-lg border border-line bg-surface', className)} />;
}
