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
    /** Defaults to an icon that fits the tone; pass null for none. */
    icon?: ReactNode;
    role?: 'alert' | 'status';
    className?: string;
}

const ICONS: Partial<Record<Tone, ReactNode>> = { red: <CircleAlert size={18} />, orange: <TriangleAlert size={18} />, yellow: <TriangleAlert size={18} /> };

/** A tinted box with a message, such as an error with a "Try again" button. */
export function Alert({ tone = 'primary', title, children, onClose, icon, role, className }: Props) {
    const shownIcon = icon === undefined ? ICONS[tone] ?? <Info size={18} /> : icon;
    return <div role={role} className={cn('flex gap-3 rounded-lg px-4 py-3 text-sm', SOFT[tone], className)}>
        {shownIcon && <span className={cn('mt-px flex shrink-0', TEXT[tone])} aria-hidden>{shownIcon}</span>}
        <div className="min-w-0 flex-1 text-fg">
            {title && <div className={cn('mb-1 font-bold', TEXT[tone])}>{title}</div>}
            {children}
        </div>
        {onClose && <CloseButton size="sm" tone={tone} onClick={onClose} className="-my-0.5 -mr-1" aria-label="Dismiss" />}
    </div>;
}
