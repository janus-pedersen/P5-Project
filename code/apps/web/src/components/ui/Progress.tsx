/** A thin green bar filled to `value` percent. */
export function Progress({ value, 'aria-label': label }: { value: number; 'aria-label': string }) {
    const clamped = Math.max(0, Math.min(100, value));
    return <div role="progressbar" aria-valuenow={Math.round(clamped)} aria-valuemin={0} aria-valuemax={100} aria-label={label}
        className="h-1.5 w-full overflow-hidden rounded-full bg-gray-soft">
        <div className="h-full rounded-full bg-green transition-[width] duration-300" style={{ width: `${clamped}%` }} />
    </div>;
}
