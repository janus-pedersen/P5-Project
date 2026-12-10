import { Tooltip as Base } from '@base-ui/react/tooltip';
import type { ReactElement, ReactNode } from 'react';
import { cn } from './cn';

interface Props {
    label: ReactNode;
    /** The element the tooltip belongs to. It must accept a ref (any HTML element or a ui/ component does). */
    children: ReactElement;
    side?: 'top' | 'bottom' | 'left' | 'right';
    /** Renders just the child, without a tooltip. */
    disabled?: boolean;
    /** Milliseconds before it opens on hover. */
    delay?: number;
    /** Classes for the bubble, such as `max-w-60` for long text. */
    className?: string;
}

/** A small dark label that appears when the pointer rests on, or keyboard focus reaches, its child. */
export function Tooltip({ label, children, side = 'top', disabled, delay = 150, className }: Props) {
    if (disabled || label === null || label === undefined || label === '') return children;
    return <Base.Root>
        <Base.Trigger render={children} delay={delay} />
        <Base.Portal>
            <Base.Positioner side={side} sideOffset={6} collisionPadding={8} className="z-[400]">
                <Base.Popup className={cn(
                    'max-w-72 origin-(--transform-origin) rounded-md bg-fg px-2.5 py-1 text-xs leading-snug text-surface shadow-md [overflow-wrap:anywhere]',
                    'transition-[opacity,scale] duration-100 data-ending-style:scale-95 data-ending-style:opacity-0 data-instant:transition-none data-starting-style:scale-95 data-starting-style:opacity-0',
                    className
                )}>{label}</Base.Popup>
            </Base.Positioner>
        </Base.Portal>
    </Base.Root>;
}

/** Wrap the app once, so moving between tooltips opens the next one at once. */
export const TooltipProvider = Base.Provider;
