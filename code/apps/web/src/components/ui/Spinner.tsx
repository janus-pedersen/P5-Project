import { cn } from './cn';

/** A spinning ring. Takes the text colour, so put a `text-*` class on it or its parent to colour it. */
export function Spinner({ size = 20, className, label }: { size?: number; className?: string; label?: string }) {
    return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={cn('shrink-0 animate-spin motion-reduce:animate-[spin_1.5s_linear_infinite]', className)}
        role={label ? 'status' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
        <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
        <path d="M21.5 12A9.5 9.5 0 0 0 12 2.5" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>;
}
