import { Table } from '@mantine/core';
import type { ReactNode } from 'react';

interface Props {
    selected: boolean;
    onSelect: () => void;
    children: ReactNode;
}

/** A selectable table row; action cells can stop click propagation independently. */
export function SelectableRow({ selected, onSelect, children }: Props) {
    return <Table.Tr className="selectable-row" tabIndex={0} aria-selected={selected} onClick={onSelect} onKeyDown={event => {
        if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault();
            onSelect();
        }
    }}>{children}</Table.Tr>;
}
