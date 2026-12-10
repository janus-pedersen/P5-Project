import { Dialog } from '@base-ui/react/dialog';
import { useRef, type ReactNode } from 'react';
import { CloseButton } from './Button';
import { cn } from './cn';

interface Props {
    opened: boolean;
    onClose: () => void;
    title: ReactNode;
    children: ReactNode;
    /** false while saving: Escape and a click outside then do nothing, and the × is hidden. */
    dismissible?: boolean;
}

/**
 * A dialog over the page. Focus moves to the element marked `data-autofocus` (or `autoFocus` on a ui/ field) when it
 * opens, otherwise to the first focusable element, and returns to where it was when it closes.
 */
export function Modal({ opened, onClose, title, children, dismissible = true }: Props) {
    const popup = useRef<HTMLDivElement>(null);
    return <Dialog.Root open={opened} onOpenChange={open => { if (!open && dismissible) onClose(); }} disablePointerDismissal={!dismissible}>
        <Dialog.Portal>
            <Dialog.Backdrop className="fixed inset-0 z-[200] bg-black/45 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0" />
            <Dialog.Popup ref={popup} initialFocus={() => popup.current?.querySelector<HTMLElement>('[data-autofocus]') ?? true}
                className={cn(
                    'fixed z-[201] flex flex-col border border-line bg-surface text-fg shadow-2xl outline-none',
                    // Wider screens: centred card that zooms in. Phones: a sheet docked to the bottom that slides up, within thumb reach.
                    'md:left-1/2 md:top-1/2 md:max-h-[calc(100dvh-2rem)] md:w-[calc(100vw-2rem)] md:max-w-md md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-xl',
                    'md:transition-[opacity,scale] md:duration-150 md:data-ending-style:scale-95 md:data-ending-style:opacity-0 md:data-starting-style:scale-95 md:data-starting-style:opacity-0',
                    'max-md:inset-x-0 max-md:bottom-0 max-md:max-h-[calc(100dvh-3rem)] max-md:rounded-t-2xl max-md:border-x-0 max-md:border-b-0 max-md:pb-[env(safe-area-inset-bottom)]',
                    'max-md:transition-transform max-md:duration-200 max-md:data-ending-style:translate-y-full max-md:data-starting-style:translate-y-full'
                )}>
                <div className="flex items-start gap-3 px-5 pb-2 pt-4">
                    <Dialog.Title className="m-0 min-w-0 flex-1 text-base font-bold leading-snug text-strong">{title}</Dialog.Title>
                    {dismissible && <CloseButton onClick={onClose} className="-mr-1.5 -mt-0.5" />}
                </div>
                <div className="overflow-y-auto px-5 pb-5 pt-1">{children}</div>
            </Dialog.Popup>
        </Dialog.Portal>
    </Dialog.Root>;
}

/**
 * The Cancel and confirm buttons at the bottom of a dialog, put the main one last. On phones, where the dialog is a
 * bottom sheet, they share its width side by side, or with `stacked` fill it one above the other with the main one on top.
 */
export function ModalActions({ stacked, children }: { stacked?: boolean; children: ReactNode }) {
    return <div className={cn('flex justify-end gap-2.5', stacked ? 'max-md:flex-col-reverse max-md:*:w-full' : 'max-md:*:flex-1')}>{children}</div>;
}
