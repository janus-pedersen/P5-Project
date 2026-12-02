import { createContext, useContext } from 'react';

export type Selection = { kind: 'tool' | 'vehicle' | 'tag'; id: string } | null;

export interface SelectionState {
    selection: Selection;
    setSelection: (selection: Selection) => void;
}

export const SelectionContext = createContext<SelectionState | null>(null);

export function useSelection(): SelectionState {
    const context = useContext(SelectionContext);
    if (!context) throw new Error('useSelection must be used within a SelectionProvider');
    return context;
}
