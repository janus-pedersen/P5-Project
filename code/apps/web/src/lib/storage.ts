// Settings kept in the browser between visits. Private windows can block storage, so reads fall back to nothing and
// writes are dropped: the setting then lasts only for this visit.

export function readStored(key: string): string | null {
    try { return localStorage.getItem(key); } catch { return null; }
}

export function store(key: string, value: string) {
    try { localStorage.setItem(key, value); } catch { /* see above */ }
}
