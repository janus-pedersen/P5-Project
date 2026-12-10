import { useEffect, useState } from 'react';

/** The current time, updated every `interval` ms, so "Offline" or "12 min ago" don't go stale while the page stays open. */
export function useNow(interval = 30_000): number {
    const [now, setNow] = useState(Date.now);
    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), interval);
        return () => clearInterval(timer);
    }, [interval]);
    return now;
}
