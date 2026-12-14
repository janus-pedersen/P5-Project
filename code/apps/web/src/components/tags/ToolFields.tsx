import { Select, TextArea, TextField } from '../ui';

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
        <TextField label="Tool name" placeholder="Drill 3" required value={values.name} error={nameError} disabled={disabled} data-autofocus={autoFocusName || undefined}
            onChange={event => onChange({ ...values, name: event.currentTarget.value })} />
        <TextArea label="Description" placeholder="Make, model, serial no. (optional)" maxRows={5} value={values.description} disabled={disabled}
            onChange={event => onChange({ ...values, description: event.currentTarget.value })} />
        <VanSelect value={values.van} onChange={van => onChange({ ...values, van })} vans={vans} disabled={disabled} />
    </>;
}

interface VanSelectProps { value: string | null; onChange: (van: string | null) => void; vans: string[]; disabled?: boolean; autoFocus?: boolean }

/** The van a tool belongs in; empty means no van. */
export function VanSelect({ value, onChange, vans, disabled, autoFocus }: VanSelectProps) {
    return <Select label="Belongs in" placeholder={vans.length ? 'No van' : 'No vans found'}
        options={vans.map(van => ({ value: van, label: van }))} value={value} onChange={onChange} clearable
        emptyMessage="No van with that name" disabled={disabled || !vans.length} autoFocus={autoFocus} />;
}
