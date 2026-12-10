import { cn } from './cn';

/** A grey placeholder that pulses while something loads. Size it with classes. */
export function Skeleton({ className }: { className?: string }) {
    return <div aria-hidden className={cn('animate-pulse rounded-md bg-hover', className)} />;
}
