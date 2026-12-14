import { useEffect, useRef, useState } from 'react';

/** Plays through `timestamps` (oldest first), or stands still at the time you pick. Starts at the end; playing from there starts over. */
export function useReplay(timestamps: number[]) {
    const first = timestamps[0], last = timestamps[timestamps.length - 1];
    // Infinity means the end, however far that moves when new fixes come in.
    const [picked, setPicked] = useState(Infinity);
    const [playing, setPlaying] = useState(false);
    const [speed, setSpeed] = useState(60);
    const time = Math.min(picked, last);
    const timeRef = useRef(time);
    timeRef.current = time;

    useEffect(() => {
        if (!playing) return;
        const start = timeRef.current;
        const startedAt = performance.now();
        const timer = window.setInterval(() => {
            const next = start + (performance.now() - startedAt) * speed;
            setPicked(next);
            if (next >= last) setPlaying(false);
        }, 100);
        return () => window.clearInterval(timer);
    }, [playing, speed, last]);

    function select(value: number) {
        setPlaying(false);
        setPicked(value);
    }
    function toggle() {
        if (!playing && time >= last) setPicked(first);
        setPlaying(!playing);
    }
    return { time, playing, speed, setSpeed, select, toggle };
}
