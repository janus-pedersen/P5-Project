import type { CSSProperties } from 'react';
import { cn } from './cn';

/** A grey placeholder that pulses while something loads. Size it with classes or `width`/`height`. */
export function Skeleton({ className, width, height, style }: { className?: string; width?: CSSProperties['width']; height?: CSSProperties['height']; style?: CSSProperties }) {
    return <div aria-hidden className={cn('animate-pulse rounded-md bg-hover', className)} style={{ width, height, ...style }} />;
}
