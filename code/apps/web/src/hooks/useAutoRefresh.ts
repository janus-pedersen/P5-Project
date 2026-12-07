import { useEffect, useRef } from 'react';

export const AUTO_REFRESH_MS = 15_000;

/** Call `refresh` on an interval while the tab is visible, and right away when it becomes visible again. */
export function useAutoRefresh(refresh: () => Promise<void>, intervalMs = AUTO_REFRESH_MS) {
    const latest = useRef(refresh);
    latest.current = refresh;
    useEffect(() => {
        let timer: number | undefined;
        const tick = () => { if (document.visibilityState === 'visible') void latest.current(); };
        const start = () => { window.clearInterval(timer); timer = window.setInterval(tick, intervalMs); };
        const onVisibility = () => {
            if (document.visibilityState !== 'visible') return;
            tick();
            start();
        };
        start();
        document.addEventListener('visibilitychange', onVisibility);
        return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', onVisibility); };
    }, [intervalMs]);
}
