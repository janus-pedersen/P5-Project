import { Select, Textarea, TextInput } from '@mantine/core';

export interface ToolValues { name: string; description: string; van: string | null }
export const EMPTY_TOOL: ToolValues = { name: '', description: '', van: null };

interface Props {
    values: ToolValues;
    onChange: (values: ToolValues) => void;
    vans: string[];
    nameError?: string;
    disabled?: boolean;
    autoFocusName?: boolean;
}

/** Name, description and van for a new tool. */
export function ToolFields({ values, onChange, vans, nameError, disabled, autoFocusName }: Props) {
    return <>
        <TextInput label="Tool name" placeholder="Drill 3" required value={values.name} error={nameError} disabled={disabled} data-autofocus={autoFocusName || undefined}
            onChange={event => onChange({ ...values, name: event.currentTarget.value })} />
        <Textarea label="Description" description="Optional, such as make, model or serial number." autosize minRows={2} maxRows={5} value={values.description} disabled={disabled}
            onChange={event => onChange({ ...values, description: event.currentTarget.value })} />
        <Select label="Belongs in van" description="Optional. The van this tool should be kept in." placeholder={vans.length ? 'No van' : 'No vans found'}
            data={vans} value={values.van} onChange={van => onChange({ ...values, van })} clearable searchable nothingFoundMessage="No van with that name" disabled={disabled || !vans.length}
            comboboxProps={{ withinPortal: true }} />
    </>;
}
