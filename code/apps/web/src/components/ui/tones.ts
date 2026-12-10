/** The colours from theme.css that components take as a `tone`. */
export type Tone = 'primary' | 'red' | 'orange' | 'yellow' | 'green' | 'blue' | 'gray';

// Written out in full so Tailwind finds every class when it scans the code.
export const FILLED: Record<Tone, string> = {
    primary: 'bg-primary text-white', red: 'bg-red text-white', orange: 'bg-orange text-white', yellow: 'bg-yellow text-white',
    green: 'bg-green text-white', blue: 'bg-blue text-white', gray: 'bg-gray text-white'
};
export const SOFT: Record<Tone, string> = {
    primary: 'bg-primary-soft text-primary-text', red: 'bg-red-soft text-red-text', orange: 'bg-orange-soft text-orange-text',
    yellow: 'bg-yellow-soft text-yellow-text', green: 'bg-green-soft text-green-text', blue: 'bg-blue-soft text-blue-text', gray: 'bg-gray-soft text-gray-text'
};
export const TEXT: Record<Tone, string> = {
    primary: 'text-primary-text', red: 'text-red-text', orange: 'text-orange-text', yellow: 'text-yellow-text', green: 'text-green-text', blue: 'text-blue-text', gray: 'text-dimmed'
};
/** The filled colour as a CSS value, for inline styles and SVG fills. */
export const toneColor = (tone: Tone) => tone === 'gray' ? 'var(--color-dimmed)' : `var(--color-${tone})`;
export const toneSoftColor = (tone: Tone) => `var(--color-${tone}-soft)`;
