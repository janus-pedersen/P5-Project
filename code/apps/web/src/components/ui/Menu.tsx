import { Menu as Base } from '@base-ui/react/menu';
import type { ReactElement, ReactNode } from 'react';
import { cn } from './cn';
import { Tooltip } from './Tooltip';

interface Props {
    /** The button that opens the menu. It must accept a ref (a ui/ Button does). */
    trigger: ReactElement;
    /** A tooltip for the button, such as "More" on a ⋯ icon button. */
    label?: string;
    children: ReactNode;
}

/** A drop-down list of actions under a button. Fill it with MenuLabel and MenuItem. */
export function Menu({ trigger, label, children }: Props) {
    return <Base.Root>
        <Tooltip label={label}><Base.Trigger render={trigger} /></Tooltip>
        <Base.Portal>
            <Base.Positioner align="end" sideOffset={6} collisionPadding={8} className="z-[300] outline-none">
                <Base.Popup className="min-w-36 origin-(--transform-origin) rounded-md border border-line bg-raised p-1 text-fg shadow-lg outline-none transition-[opacity,scale] duration-100 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
                    {children}
                </Base.Popup>
            </Base.Positioner>
        </Base.Portal>
    </Base.Root>;
}

export function MenuLabel({ children }: { children: ReactNode }) {
    return <div className="px-2 pb-1 pt-1.5 text-xs font-medium text-dimmed">{children}</div>;
}

interface MenuItemProps { children: ReactNode; onClick?: () => void; leftSection?: ReactNode; rightSection?: ReactNode; /** red for actions that remove or delete something. */ tone?: 'red' }

export function MenuItem({ children, onClick, leftSection, rightSection, tone }: MenuItemProps) {
    return <Base.Item onClick={onClick} className={cn('flex cursor-default select-none items-center gap-2 rounded px-2 py-1.5 text-sm outline-none data-highlighted:bg-hover max-md:py-2.5',
        tone === 'red' && 'text-red-text data-highlighted:bg-red-soft')}>
        {leftSection && <span className="flex shrink-0">{leftSection}</span>}
        <span className="flex-1">{children}</span>
        {rightSection && <span className="flex shrink-0 text-primary-text">{rightSection}</span>}
    </Base.Item>;
}
