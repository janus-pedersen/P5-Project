import { useCallback, useEffect, useState } from 'react';

/** Copies text to the clipboard; `copied` stays true for `timeout` ms afterwards so a button can say "Copied". */
export function useClipboard(timeout = 1500) {
    const [copied, setCopied] = useState(false);
    useEffect(() => {
        if (!copied) return;
        const timer = setTimeout(() => setCopied(false), timeout);
        return () => clearTimeout(timer);
    }, [copied, timeout]);
    const copy = useCallback((text: string) => {
        void navigator.clipboard?.writeText(text).then(() => setCopied(true), () => setCopied(false));
    }, []);
    return { copied, copy };
}
