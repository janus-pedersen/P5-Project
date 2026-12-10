import { Dialog } from '@base-ui/react/dialog';
import { useRef, type ReactNode } from 'react';
import { CloseButton } from './Button';
import { cn } from './cn';

interface Props {
    opened: boolean;
    onClose: () => void;
    title: ReactNode;
    children: ReactNode;
    /** false while saving: Escape, a click outside and the × then do nothing. */
    dismissible?: boolean;
    /** Defaults to `dismissible`. */
    withCloseButton?: boolean;
    size?: 'sm' | 'md' | 'lg';
}

/**
 * A dialog over the page. Focus moves to the element marked `data-autofocus` (or `autoFocus` on a ui/ field) when it
 * opens, otherwise to the first focusable element, and returns to where it was when it closes.
 */
export function Modal({ opened, onClose, title, children, dismissible = true, withCloseButton = dismissible, size = 'md' }: Props) {
    const popup = useRef<HTMLDivElement>(null);
    return <Dialog.Root open={opened} onOpenChange={open => { if (!open && dismissible) onClose(); }} disablePointerDismissal={!dismissible}>
        <Dialog.Portal>
            <Dialog.Backdrop className="fixed inset-0 z-[200] bg-black/45 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0" />
            <Dialog.Popup ref={popup} initialFocus={() => popup.current?.querySelector<HTMLElement>('[data-autofocus]') ?? true}
                className={cn(
                    'fixed left-1/2 top-1/2 z-[201] flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-xl border border-line bg-surface text-fg shadow-2xl outline-none',
                    'transition-[opacity,scale] duration-150 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0',
                    size === 'sm' && 'max-w-sm', size === 'md' && 'max-w-md', size === 'lg' && 'max-w-xl'
                )}>
                <div className="flex items-start gap-3 px-5 pb-2 pt-4">
                    <Dialog.Title className="m-0 min-w-0 flex-1 text-base font-bold leading-snug">{title}</Dialog.Title>
                    {withCloseButton && <CloseButton onClick={onClose} className="-mr-1.5 -mt-0.5" />}
                </div>
                <div className="overflow-y-auto px-5 pb-5 pt-1">{children}</div>
            </Dialog.Popup>
        </Dialog.Portal>
    </Dialog.Root>;
}
