import { Slider as Base } from '@base-ui/react/slider';
import type { ReactNode } from 'react';
import { cn } from './cn';

interface Props {
    value: number;
    onChange: (value: number) => void;
    min?: number;
    max?: number;
    step?: number;
    disabled?: boolean;
    'aria-label': string;
    /** What a screen reader says for a value, such as a date. */
    getAriaValueText?: (value: number) => string;
    /** A bubble above the thumb while hovering or dragging. */
    label?: (value: number) => ReactNode;
    className?: string;
    /** Extra classes for the parts, for example to hide the thumb. */
    classNames?: { track?: string; indicator?: string; thumb?: string };
}

/** A track with a draggable thumb for choosing one number. */
export function Slider({ value, onChange, min = 0, max = 100, step = 1, disabled, 'aria-label': ariaLabel, getAriaValueText, label, className, classNames }: Props) {
    return <Base.Root value={value} onValueChange={next => onChange(Array.isArray(next) ? next[0] : next)} min={min} max={max} step={step} disabled={disabled}
        className={cn('w-full', disabled && 'opacity-50', className)}>
        <Base.Control className="group/slider flex w-full touch-none select-none items-center py-2">
            <Base.Track className={cn('relative h-1 w-full rounded-full bg-hover', classNames?.track)}>
                <Base.Indicator className={cn('rounded-full bg-primary', classNames?.indicator)} />
                <Base.Thumb aria-label={ariaLabel} getAriaValueText={getAriaValueText ? (_formatted, current) => getAriaValueText(current) : undefined}
                    className={cn('group/thumb size-3 rounded-full border-2 border-primary bg-surface shadow-sm outline-none has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary', classNames?.thumb)}>
                    {label && <span className="pointer-events-none absolute bottom-full left-1/2 mb-2 -translate-x-1/2 whitespace-nowrap rounded-md bg-fg px-2 py-0.5 text-xs text-surface opacity-0 shadow-md transition-opacity group-hover/slider:opacity-100 group-has-focus-visible/thumb:opacity-100 group-data-dragging/thumb:opacity-100">
                        {label(value)}
                    </span>}
                </Base.Thumb>
            </Base.Track>
        </Base.Control>
    </Base.Root>;
}
