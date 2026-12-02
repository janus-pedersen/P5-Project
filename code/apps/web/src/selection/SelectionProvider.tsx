import { useMemo, useState, type ReactNode } from 'react';
import { SelectionContext, type Selection } from './SelectionContext';

export function SelectionProvider({ children }: { children: ReactNode }) {
    const [selection, setSelection] = useState<Selection>(null);
    const value = useMemo(() => ({ selection, setSelection }), [selection]);
    return <SelectionContext.Provider value={value}>{children}</SelectionContext.Provider>;
}
