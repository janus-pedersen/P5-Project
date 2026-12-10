import type { ComponentProps, ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from './cn';
import { Spinner } from './Spinner';
import { FILLED, SOFT, type Tone } from './tones';

/**
 * filled: the main action (solid colour). light: a secondary action on a tinted background. outline: a plain bordered
 * button for "Cancel" or "Show on map". subtle: no background until hovered.
 */
export type ButtonVariant = 'filled' | 'light' | 'outline' | 'subtle';
/** compact: 26px, inside tables and toolbars. xs: 30px. sm: 36px, the normal size. */
export type ButtonSize = 'compact' | 'xs' | 'sm';

interface Common {
    variant?: ButtonVariant;
    tone?: Tone;
    size?: ButtonSize;
    /** An icon before the text. */
    leftSection?: ReactNode;
    rightSection?: ReactNode;
    /** Shows a spinner in place of the content and blocks clicks. */
    loading?: boolean;
    fullWidth?: boolean;
}
/** A `<button>`, or an `<a>` when `href` is given. */
export type ButtonProps = Common & ((ComponentProps<'button'> & { href?: undefined }) | (ComponentProps<'a'> & { href: string }));

// A see-through layer in the text colour that shows on hover, so every tone gets a matching hover shade.
const HOVER_LAYER = 'relative isolate before:absolute before:inset-0 before:-z-1 before:rounded-[inherit] before:bg-current before:opacity-0 before:transition-opacity hover:before:opacity-[0.08] active:before:opacity-[0.14]';

const SUBTLE_TEXT: Record<Tone, string> = {
    primary: 'text-primary-text', red: 'text-red-text', orange: 'text-orange-text', yellow: 'text-yellow-text', green: 'text-green-text', blue: 'text-blue-text', gray: 'text-fg'
};

export function buttonClasses({ variant = 'filled', tone = 'primary', size = 'sm', fullWidth }: Common) {
    return cn(
        'inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap rounded-md font-semibold no-underline transition-[background-color,filter,border-color]',
        'disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50',
        // Phones get taller buttons so they are easy to hit with a thumb.
        size === 'compact' && 'h-7 gap-1.5 px-2.5 text-sm max-md:h-10 max-md:px-3.5',
        size === 'xs' && 'h-[30px] gap-1.5 px-3 text-xs max-md:h-10 max-md:px-3.5 max-md:text-sm',
        size === 'sm' && 'h-9 px-4 text-sm max-md:h-11',
        variant === 'filled' && [FILLED[tone], 'hover:brightness-[0.92] active:brightness-[0.86]'],
        variant === 'light' && [SOFT[tone], HOVER_LAYER],
        variant === 'outline' && 'border border-line bg-surface text-fg hover:bg-hover',
        variant === 'subtle' && [SUBTLE_TEXT[tone], HOVER_LAYER],
        fullWidth && 'w-full'
    );
}

export function Button({ variant, tone, size, leftSection, rightSection, loading, fullWidth, className, children, ...props }: ButtonProps) {
    const content = <>
        {loading && <Spinner size={size === 'sm' || !size ? 18 : 15} className="absolute" />}
        <span className={cn('contents', loading && '[&>*]:invisible')}>
            {leftSection && <span className="flex shrink-0">{leftSection}</span>}
            {children !== undefined && children !== null && <span className="truncate">{children}</span>}
            {rightSection && <span className="flex shrink-0">{rightSection}</span>}
        </span>
    </>;
    const classes = cn(buttonClasses({ variant, tone, size, fullWidth }), loading && 'relative', className);
    if (props.href !== undefined) {
        const { href, ...rest } = props as ComponentProps<'a'>;
        return <a href={href} {...rest} className={classes} aria-busy={loading || undefined}>{content}</a>;
    }
    const { type = 'button', disabled, ...rest } = props as ComponentProps<'button'>;
    return <button type={type} {...rest} disabled={disabled || loading} aria-busy={loading || undefined} className={classes}>{content}</button>;
}

/** sm: 24px, md: 28px, lg: 34px (map toolbars). */
export type IconButtonSize = 'sm' | 'md' | 'lg';
interface IconButtonProps extends ComponentProps<'button'> {
    /** Screen readers read this; icon-only buttons must have one. */
    'aria-label': string;
    /** subtle: a tinted background on hover. transparent: never a background. filled/light/outline as on Button. */
    variant?: 'subtle' | 'transparent' | 'filled' | 'light' | 'outline';
    tone?: Tone;
    size?: IconButtonSize;
    loading?: boolean;
}

/** A square button with just an icon (Mantine's ActionIcon). */
export function IconButton({ variant = 'subtle', tone = 'gray', size = 'md', loading, className, children, type = 'button', disabled, ...props }: IconButtonProps) {
    return <button type={type} {...props} disabled={disabled || loading} aria-busy={loading || undefined} className={cn(
        'inline-flex shrink-0 select-none items-center justify-center rounded-md transition-[background-color,filter,color] disabled:pointer-events-none disabled:opacity-45',
        // Phones get bigger hit areas (40-44px) so they are easy to hit with a thumb.
        size === 'sm' && 'size-6 max-md:size-10', size === 'md' && 'size-7 max-md:size-10', size === 'lg' && 'size-[34px] max-md:size-11',
        variant === 'subtle' && [SUBTLE_TEXT[tone], tone === 'gray' ? 'text-gray-text hover:bg-hover' : HOVER_LAYER],
        variant === 'transparent' && [SUBTLE_TEXT[tone], tone === 'gray' && 'text-gray-text', 'hover:opacity-75'],
        variant === 'filled' && [FILLED[tone], 'hover:brightness-[0.92]'],
        variant === 'light' && [SOFT[tone], HOVER_LAYER],
        variant === 'outline' && 'border border-line bg-surface text-fg hover:bg-hover',
        className
    )}>{loading ? <Spinner size={size === 'lg' ? 18 : 15} /> : children}</button>;
}

/** An × button that closes something. */
export function CloseButton({ size = 'md', 'aria-label': label = 'Close', ...props }: Omit<IconButtonProps, 'aria-label' | 'children'> & { 'aria-label'?: string }) {
    return <IconButton size={size} aria-label={label} {...props}><X size={size === 'sm' ? 14 : size === 'md' ? 16 : 18} /></IconButton>;
}
