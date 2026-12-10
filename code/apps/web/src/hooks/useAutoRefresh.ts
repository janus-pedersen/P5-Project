import { useEffect, useRef } from 'react';

const INTERVAL_MS = 15_000;

/** Call `refresh` every 15 seconds while the tab is visible, and right away when it becomes visible again. */
export function useAutoRefresh(refresh: () => Promise<void>) {
    const latest = useRef(refresh);
    latest.current = refresh;
    useEffect(() => {
        let timer: number | undefined;
        const tick = () => { if (document.visibilityState === 'visible') void latest.current(); };
        const start = () => { window.clearInterval(timer); timer = window.setInterval(tick, INTERVAL_MS); };
        const onVisibility = () => {
            if (document.visibilityState !== 'visible') return;
            tick();
            start();
        };
        start();
        document.addEventListener('visibilitychange', onVisibility);
        return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', onVisibility); };
    }, []);
}
