import type { ReactNode } from 'react';
import { Card } from './Card';
import { cn } from './cn';

interface Props { icon?: ReactNode; title: ReactNode; children?: ReactNode; action?: ReactNode; className?: string }

/** A centred message in a card for "nothing here yet" or "nothing matches", with an optional icon and button. */
export function EmptyState({ icon, title, children, action, className }: Props) {
    return <Card className={cn('flex flex-col items-center px-6 py-10 text-center max-md:px-4 max-md:py-8', className)}>
        {icon && <span aria-hidden className="mb-3 flex size-12 items-center justify-center rounded-full bg-gray-soft text-dimmed">{icon}</span>}
        <div className="font-semibold text-strong">{title}</div>
        {children && <div className="mt-1 max-w-sm text-sm text-dimmed">{children}</div>}
        {action && <div className="mt-4">{action}</div>}
    </Card>;
}
