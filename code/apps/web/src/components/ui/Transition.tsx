import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { useReducedMotion } from '../../hooks/useMediaQuery';

type Kind = 'fade-up' | 'slide-up';
const HIDDEN: Record<Kind, CSSProperties> = { 'fade-up': { opacity: 0, transform: 'translateY(8px)' }, 'slide-up': { opacity: 0, transform: 'translateY(100%)' } };

interface Props { mounted: boolean; transition: Kind; duration: number; children: (style: CSSProperties) => ReactNode }

/**
 * Animates its child in when `mounted` turns true and out before removing it, at once when the system asks for less
 * motion. Pass the style it gives to the child's root.
 */
export function Transition({ mounted, transition, duration: wanted, children }: Props) {
    const duration = useReducedMotion() ? 0 : wanted;
    const [state, setState] = useState<'out' | 'from' | 'in' | 'leaving'>(mounted ? 'in' : 'out');
    useEffect(() => {
        if (mounted) {
            if (duration <= 0) { setState('in'); return; }
            setState(current => current === 'in' ? 'in' : 'from');
            // Two frames: the first paints the hidden style, the second starts the transition from it.
            let second = 0;
            const first = requestAnimationFrame(() => { second = requestAnimationFrame(() => setState('in')); });
            return () => { cancelAnimationFrame(first); cancelAnimationFrame(second); };
        }
        if (duration <= 0) { setState('out'); return; }
        setState(current => current === 'out' ? 'out' : 'leaving');
        const timer = setTimeout(() => setState('out'), duration);
        return () => clearTimeout(timer);
    }, [mounted, duration]);
    if (state === 'out') return null;
    const motion = `opacity ${duration}ms ease, transform ${duration}ms ease`;
    return children(state === 'in' ? { transition: motion } : { ...HIDDEN[transition], transition: motion, ...(state === 'leaving' && { pointerEvents: 'none' }) });
}
