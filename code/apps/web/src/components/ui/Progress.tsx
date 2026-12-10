import { cn } from './cn';
import { FILLED, type Tone } from './tones';

interface Props { value: number; tone?: Tone; className?: string; 'aria-label'?: string; 'aria-hidden'?: boolean | 'true' }

/** A thin bar filled to `value` percent. Set its height with a class (default 6px). */
export function Progress({ value, tone = 'primary', className, ...aria }: Props) {
    const clamped = Math.max(0, Math.min(100, value));
    return <div role={aria['aria-hidden'] ? undefined : 'progressbar'} aria-valuenow={Math.round(clamped)} aria-valuemin={0} aria-valuemax={100} {...aria}
        className={cn('h-1.5 w-full overflow-hidden rounded-full bg-hover', className)}>
        <div className={cn('h-full rounded-full transition-[width] duration-300', FILLED[tone])} style={{ width: `${clamped}%` }} />
    </div>;
}
