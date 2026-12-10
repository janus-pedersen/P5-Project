import type { ReactNode } from 'react';
import { CircleAlert, Info, TriangleAlert } from 'lucide-react';
import { CloseButton } from './Button';
import { cn } from './cn';
import { SOFT, TEXT, type Tone } from './tones';

interface Props {
    tone?: Tone;
    title?: ReactNode;
    children?: ReactNode;
    /** Shows an × that calls this. */
    onClose?: () => void;
    role?: 'alert';
}

const ICONS: Partial<Record<Tone, ReactNode>> = { red: <CircleAlert size={18} />, orange: <TriangleAlert size={18} />, yellow: <TriangleAlert size={18} /> };

/** A tinted box with a message, such as an error with a "Try again" button. */
export function Alert({ tone = 'primary', title, children, onClose, role }: Props) {
    return <div role={role} className={cn('flex gap-3 rounded-lg px-4 py-3 text-sm', SOFT[tone])}>
        <span className={cn('mt-px flex shrink-0', TEXT[tone])} aria-hidden>{ICONS[tone] ?? <Info size={18} />}</span>
        <div className="min-w-0 flex-1 text-fg">
            {title && <div className={cn('mb-1 font-bold', TEXT[tone])}>{title}</div>}
            {children}
        </div>
        {onClose && <CloseButton size="sm" tone={tone} onClick={onClose} className="-my-0.5 -mr-1" aria-label="Dismiss" />}
    </div>;
}
