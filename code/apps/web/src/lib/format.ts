// Times are always 24-hour ("14:32"), and the short forms use non-breaking spaces so they never wrap in the middle.
const nbsp = (text: string) => text.replace(/ /g, ' ');

const clock = (timestamp: number, second?: '2-digit') => new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second, hourCycle: 'h23' });

function dayAndTime(timestamp: number, now: number, second?: '2-digit'): string {
    const date = new Date(timestamp);
    const time = clock(timestamp, second);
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

/** "Today", "Yesterday", otherwise "Friday 11 December" (with the year when it isn't this one), or "11 Dec" when `short`. */
export function dayName(timestamp: number, now = Date.now(), short = false): string {
    const date = new Date(timestamp);
    const today = new Date(now);
    if (date.toDateString() === today.toDateString()) return 'Today';
    if (date.toDateString() === new Date(now - 86_400_000).toDateString()) return 'Yesterday';
    return date.toLocaleDateString([], { weekday: short ? undefined : 'long', day: 'numeric', month: short ? 'short' : 'long', year: date.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
}

/** "09:15–09:26" */
export const clockRange = (start: number, end: number) => `${clock(start)}–${clock(end)}`;

/** "11 min" or "1 h 5 min", counted from the minutes the clock shows, so it agrees with clockRange. Never less than a minute. */
export function tripDuration(start: number, end: number): string {
    const minutes = Math.max(1, Math.floor(end / 60_000) - Math.floor(start / 60_000));
    return nbsp(minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`);
}

/** "3.4 km" */
export const kilometres = (metres: number) => nbsp(`${(metres / 1000).toFixed(1)} km`);

/** Full date and time, for tooltips. */
export function fullWhen(timestamp: number): string {
    return new Date(timestamp).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23' });
}
