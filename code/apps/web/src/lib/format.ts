/** "14:32" for today, "Yesterday 14:32", otherwise "3 Dec, 14:32". */
export function shortWhen(timestamp: number, now = Date.now()): string {
    const date = new Date(timestamp);
    const time = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const today = new Date(now);
    if (date.toDateString() === today.toDateString()) return time;
    const yesterday = new Date(now - 86_400_000);
    if (date.toDateString() === yesterday.toDateString()) return `Yesterday ${time}`;
    return `${date.toLocaleDateString([], { day: 'numeric', month: 'short', year: date.getFullYear() === today.getFullYear() ? undefined : 'numeric' })}, ${time}`;
}

/** Full date and time, for tooltips. */
export function fullWhen(timestamp: number): string {
    return new Date(timestamp).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}
