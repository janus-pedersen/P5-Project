import { useId } from 'react';
import { cn } from './cn';

interface Props<T extends string> {
    value: T;
    onChange: (value: T) => void;
    data: { value: T; label: string }[];
    'aria-label'?: string;
    fullWidth?: boolean;
    size?: 'xs' | 'sm';
    disabled?: boolean;
    className?: string;
}

/** A row of options where exactly one is chosen. Built from radio buttons, so arrow keys move between them. */
export function SegmentedControl<T extends string>({ value, onChange, data, 'aria-label': label, fullWidth, size = 'sm', disabled, className }: Props<T>) {
    const name = useId();
    return <div role="radiogroup" aria-label={label} aria-disabled={disabled || undefined}
        className={cn('inline-flex rounded-md bg-hover p-0.5', fullWidth && 'flex w-full', disabled && 'opacity-60', className)}>
        {data.map(option => <label key={option.value} className={cn(
            'relative flex flex-1 cursor-pointer select-none items-center justify-center whitespace-nowrap rounded font-medium text-dimmed transition-colors hover:text-fg',
            size === 'xs' ? 'h-[26px] px-2.5 text-xs' : 'h-8 px-3 text-sm',
            'has-checked:bg-surface has-checked:text-fg has-checked:shadow-sm has-focus-visible:outline-2 has-focus-visible:outline-primary',
            disabled && 'pointer-events-none'
        )}>
            <input type="radio" name={name} value={option.value} checked={value === option.value} disabled={disabled} onChange={() => onChange(option.value)} className="visually-hidden" />
            {option.label}
        </label>)}
    </div>;
}
