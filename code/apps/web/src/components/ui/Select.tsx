import { Combobox } from '@base-ui/react/combobox';
import { Check, ChevronDown, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from './cn';
import { describedBy, FieldFrame, INPUT_BOX, useFieldIds, type FieldProps } from './Field';

export interface SelectOption { value: string; label: string }
export interface SelectGroup { group: string; items: SelectOption[] }

interface Props extends FieldProps {
    value: string | null;
    onChange: (value: string | null) => void;
    /** A flat list, or groups with a heading each. */
    options: SelectOption[] | SelectGroup[];
    placeholder?: string;
    disabled?: boolean;
    /** Shows an × that empties the choice. */
    clearable?: boolean;
    /** Shown in the list when the typed text matches nothing. */
    emptyMessage?: string;
    /** Draws an option in the list; defaults to its label. */
    renderOption?: (option: SelectOption) => ReactNode;
    /** Monospace text, for tag codes. */
    mono?: boolean;
    /** Focus this field when its dialog opens. */
    autoFocus?: boolean;
    'aria-label'?: string;
}

const isGrouped = (options: SelectOption[] | SelectGroup[]): options is SelectGroup[] => options.length > 0 && 'group' in options[0];

/** A searchable drop-down list: type to filter, pick with the mouse or arrow keys (Mantine's Select with `searchable`). */
export function Select({ label, description, error, required, className, value, onChange, options, placeholder, disabled, clearable, emptyMessage = 'Nothing found', renderOption, mono, autoFocus, 'aria-label': ariaLabel }: Props) {
    const ids = useFieldIds();
    const grouped = isGrouped(options);
    const flat = grouped ? options.flatMap(group => group.items) : options as SelectOption[];
    const items = grouped ? options.map(group => ({ value: group.group, items: group.items })) : flat;
    const selected = flat.find(option => option.value === value) ?? null;
    const item = (option: SelectOption) => <Combobox.Item key={option.value} value={option}
        className="flex cursor-default select-none items-center gap-2 rounded px-2 py-1.5 text-sm outline-none data-highlighted:bg-hover data-selected:font-medium">
        <span className="min-w-0 flex-1">{renderOption ? renderOption(option) : <span className={cn(mono && 'font-mono')}>{option.label}</span>}</span>
        <Combobox.ItemIndicator className="flex shrink-0 text-primary-text"><Check size={15} /></Combobox.ItemIndicator>
    </Combobox.Item>;

    return <FieldFrame label={label} description={description} error={error} required={required} className={className} ids={ids}>
        <Combobox.Root items={items} value={selected} onValueChange={next => onChange((next as SelectOption | null)?.value ?? null)}
            isItemEqualToValue={(a: SelectOption, b: SelectOption) => a.value === b.value} disabled={disabled} required={required}>
            <Combobox.InputGroup className="relative">
                <Combobox.Input id={ids.input} placeholder={placeholder} aria-label={ariaLabel} aria-invalid={error ? true : undefined}
                    aria-describedby={describedBy(ids, { description, error })} data-autofocus={autoFocus || undefined}
                    className={cn(INPUT_BOX, 'h-9 pl-3 max-md:h-11', clearable && selected ? 'pr-14' : 'pr-8', mono && 'font-mono')} />
                <span className="absolute inset-y-0 right-1 flex items-center text-dimmed">
                    {clearable && selected && <Combobox.Clear aria-label="Clear" className="flex size-6 items-center justify-center rounded hover:bg-hover hover:text-fg"><X size={14} /></Combobox.Clear>}
                    <Combobox.Trigger aria-label="Show options" className="flex size-6 items-center justify-center rounded hover:text-fg"><ChevronDown size={16} /></Combobox.Trigger>
                </span>
            </Combobox.InputGroup>
            <Combobox.Portal>
                <Combobox.Positioner sideOffset={4} className="z-[300] outline-none">
                    <Combobox.Popup className="w-(--anchor-width) max-w-(--available-width) origin-(--transform-origin) rounded-md border border-line bg-raised text-fg shadow-lg transition-[scale,opacity] duration-100 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
                        <Combobox.Empty><div className="px-3 py-2 text-sm text-dimmed empty:hidden">{emptyMessage}</div></Combobox.Empty>
                        <Combobox.List className="max-h-[min(280px,var(--available-height))] overflow-y-auto overscroll-contain p-1 outline-none empty:p-0">
                            {grouped
                                ? (group: { value: string; items: SelectOption[] }) => <Combobox.Group key={group.value} items={group.items} className="pb-1 last:pb-0">
                                    <Combobox.GroupLabel className="px-2 pb-1 pt-2 text-xs font-medium text-dimmed">{group.value}</Combobox.GroupLabel>
                                    <Combobox.Collection>{(option: SelectOption) => item(option)}</Combobox.Collection>
                                </Combobox.Group>
                                : (option: SelectOption) => item(option)}
                        </Combobox.List>
                    </Combobox.Popup>
                </Combobox.Positioner>
            </Combobox.Portal>
        </Combobox.Root>
    </FieldFrame>;
}
