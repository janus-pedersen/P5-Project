import { useId, type ComponentProps, type CSSProperties, type ReactNode } from 'react';
import { cn } from './cn';

export interface FieldProps {
    label?: ReactNode;
    /** Grey help text under the label. */
    description?: ReactNode;
    /** Red text under the input; also marks the input invalid. */
    error?: ReactNode;
    required?: boolean;
    className?: string;
}

/** The ids and classes a label, description and error need to point at their input. */
export function useFieldIds() {
    const id = useId();
    return { input: `${id}-input`, description: `${id}-description`, error: `${id}-error` };
}

/** The label above an input, help text under it and an error message under that. */
export function FieldFrame({ label, description, error, required, className, ids, children }: FieldProps & { ids: ReturnType<typeof useFieldIds>; children: ReactNode }) {
    return <div className={cn('flex min-w-0 flex-col', className)}>
        {label && <label htmlFor={ids.input} className="text-sm font-medium">
            {label}{required && <span className="ml-0.5 text-red-text" aria-hidden> *</span>}
        </label>}
        {description && <div id={ids.description} className="mb-1 text-xs text-dimmed">{description}</div>}
        <div className={cn(label && !description && 'mt-1')}>{children}</div>
        {error && <div id={ids.error} className="mt-1 text-xs text-red-text">{error}</div>}
    </div>;
}

export const describedBy = (ids: ReturnType<typeof useFieldIds>, { description, error }: FieldProps) =>
    [description && ids.description, error && ids.error].filter(Boolean).join(' ') || undefined;

/** The box look shared by text inputs, text areas and selects. */
export const INPUT_BOX = cn(
    // 16px text on phones stops iOS zooming into the field.
    'w-full min-w-0 rounded-md border border-line bg-surface text-sm text-fg max-md:text-base placeholder:text-dimmed transition-colors',
    'focus:border-primary focus:outline-none focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60',
    'aria-invalid:border-red aria-invalid:text-red-text'
);

interface TextFieldProps extends FieldProps, Omit<ComponentProps<'input'>, 'className'> {
    /** An icon inside the box on the left, such as a search glass. */
    leftSection?: ReactNode;
    /** Something inside the box on the right, such as a clear button. */
    rightSection?: ReactNode;
    inputClassName?: string;
}

/** A one-line text box with an optional label, help text and error (Mantine's TextInput). */
export function TextField({ label, description, error, required, className, leftSection, rightSection, inputClassName, ...input }: TextFieldProps) {
    const ids = useFieldIds();
    return <FieldFrame label={label} description={description} error={error} required={required} className={className} ids={ids}>
        <div className="relative">
            {leftSection && <span className="pointer-events-none absolute inset-y-0 left-0 flex w-9 items-center justify-center text-dimmed">{leftSection}</span>}
            <input id={ids.input} required={required} aria-invalid={error ? true : undefined} aria-describedby={describedBy(ids, { description, error })} {...input}
                className={cn(INPUT_BOX, 'h-9 px-3 max-md:h-11', leftSection && 'pl-9', rightSection && 'pr-9', inputClassName)} />
            {rightSection && <span className="absolute inset-y-0 right-0 flex w-9 items-center justify-center">{rightSection}</span>}
        </div>
    </FieldFrame>;
}

interface TextAreaProps extends FieldProps, Omit<ComponentProps<'textarea'>, 'className'> {
    /** The box grows with its text between these many lines. */
    minRows?: number;
    maxRows?: number;
}

/** A text box for several lines that grows as you type (Mantine's Textarea with autosize). */
export function TextArea({ label, description, error, required, className, minRows = 2, maxRows = 8, style, ...input }: TextAreaProps) {
    const ids = useFieldIds();
    const line = 1.45;
    const rows: CSSProperties = { minHeight: `calc(${minRows * line}em + 1rem + 2px)`, maxHeight: `calc(${maxRows * line}em + 1rem + 2px)`, lineHeight: line };
    return <FieldFrame label={label} description={description} error={error} required={required} className={className} ids={ids}>
        <textarea id={ids.input} required={required} aria-invalid={error ? true : undefined} aria-describedby={describedBy(ids, { description, error })} {...input}
            style={{ ...rows, ...style }} className={cn(INPUT_BOX, 'block resize-none px-3 py-2 field-sizing-content')} />
    </FieldFrame>;
}
