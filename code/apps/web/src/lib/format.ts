// Times are always 24-hour ("14:32"), and the short forms use non-breaking spaces so they never wrap in the middle.
const nbsp = (text: string) => text.replace(/ /g, ' ');

function dayAndTime(timestamp: number, now: number, second?: '2-digit'): string {
    const date = new Date(timestamp);
    const time = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second, hourCycle: 'h23' });
    const today = new Date(now);
    if (date.toDateString() === today.toDateString()) return time;
    const yesterday = new Date(now - 86_400_000);
    if (date.toDateString() === yesterday.toDateString()) return nbsp(`Yesterday ${time}`);
    return nbsp(`${date.toLocaleDateString([], { day: 'numeric', month: 'short', year: date.getFullYear() === today.getFullYear() ? undefined : 'numeric' })}, ${time}`);
}

/** "14:32" for today, "Yesterday 14:32", otherwise "3 Dec, 14:32". */
export const shortWhen = (timestamp: number, now = Date.now()) => dayAndTime(timestamp, now);

/** The same with seconds, "14:32:08", for GPS fixes, which are only seconds apart. */
export const exactWhen = (timestamp: number, now = Date.now()) => dayAndTime(timestamp, now, '2-digit');

/** "Just now" or "12 min ago" within the last hour, otherwise the same as shortWhen. For things where recency matters, such as a tool just taken out. */
export function relativeWhen(timestamp: number, now = Date.now()): string {
    const minutes = Math.floor((now - timestamp) / 60_000);
    if (minutes >= 0 && minutes < 1) return 'Just now';
    if (minutes >= 1 && minutes < 60) return `${minutes} min ago`;
    return shortWhen(timestamp, now);
}

/** Full date and time, for tooltips. */
export function fullWhen(timestamp: number): string {
    return new Date(timestamp).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23' });
}
