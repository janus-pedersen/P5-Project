import { useCallback, useEffect, useState } from 'react';

/** Copies text to the clipboard; `copied` stays true for a moment afterwards so a button can say "Copied". */
export function useClipboard() {
    const [copied, setCopied] = useState(false);
    useEffect(() => {
        if (!copied) return;
        const timer = setTimeout(() => setCopied(false), 1500);
        return () => clearTimeout(timer);
    }, [copied]);
    const copy = useCallback((text: string) => {
        void navigator.clipboard?.writeText(text).then(() => setCopied(true), () => setCopied(false));
    }, []);
    return { copied, copy };
}
