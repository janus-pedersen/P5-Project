import { useEffect, useRef, useState } from 'react';

/** Owns the live clock and playback without coupling them to the map or panels. */
export function useTimelinePlayback(timestamps: number[]) {
    const [live, setLive] = useState(true);
    const [time, setTime] = useState(() => Date.now());
    const [playing, setPlaying] = useState(false);
    const [speed, setSpeed] = useState(1);
    const timeRef = useRef(time);
    timeRef.current = time;
    const historyEnd = timestamps.filter(timestamp => timestamp <= Date.now()).at(-1);

    useEffect(() => {
        if (!live) return;
        setTime(Date.now());
        const timer = window.setInterval(() => setTime(Date.now()), 1000);
        return () => window.clearInterval(timer);
    }, [live]);

    useEffect(() => {
        if (live || !playing || historyEnd === undefined) return;
        const start = timeRef.current;
        const startedAt = performance.now();
        const timer = window.setInterval(() => {
            const next = start + (performance.now() - startedAt) * speed;
            if (next >= historyEnd) {
                setTime(historyEnd);
                setPlaying(false);
            } else setTime(next);
        }, 100);
        return () => window.clearInterval(timer);
    }, [live, playing, speed, historyEnd]);

    function select(value: number) {
        setPlaying(false);
        setTime(value);
        setLive(false);
    }
    function goLive() {
        setPlaying(false);
        setTime(Date.now());
        setLive(true);
    }
    function togglePlayback() {
        if (playing) { setPlaying(false); return; }
        const available = timestamps.filter(timestamp => timestamp <= Date.now());
        if (available.length < 2) return;
        if (time >= available[available.length - 1]) setTime(available[0]);
        setPlaying(true);
    }
    return { time, live, playing, speed, setSpeed, select, goLive, togglePlayback };
}
