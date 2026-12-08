import { createContext, useContext, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** The empty part of the left menu, under the page links, where a page can put its own controls. */
export const NavSlotContext = createContext<HTMLElement | null>(null);

/** Renders its children in the left menu under the page links. Renders nothing until the menu exists. */
export function NavSlot({ children }: { children: ReactNode }) {
    const slot = useContext(NavSlotContext);
    return slot ? createPortal(children, slot) : null;
}
