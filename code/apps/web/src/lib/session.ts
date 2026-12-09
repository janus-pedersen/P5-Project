/**
 * The site sits behind Cloudflare Access. When the Access sign-in runs out, the page itself keeps working but every
 * request to `/api` is refused, so the data silently stops loading. This notices that and lets the app send the
 * user to sign in again.
 *
 * Asking with `X-Requested-With: XMLHttpRequest` makes Access answer an expired session with 401 instead of a
 * redirect to its login page. `redirect: 'manual'` covers the redirect anyway: fetch can't follow it to the login
 * page on another domain, so it would otherwise fail like a network error.
 */

let expired = false;
const listeners = new Set<() => void>();

/** True when the answer means the Access sign-in has run out. Our own server never answers the site with 401 or a redirect. */
export function isSignedOutResponse(response: Pick<Response, 'status' | 'type'>): boolean {
    return response.status === 401 || response.type === 'opaqueredirect';
}

export async function sessionFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const headers = new Headers(init?.headers);
    headers.set('X-Requested-With', 'XMLHttpRequest');
    const response = await fetch(input, { ...init, headers, redirect: 'manual', credentials: 'same-origin' });
    if (isSignedOutResponse(response)) markSignedOut();
    return response;
}

export function markSignedOut() {
    if (expired) return;
    expired = true;
    listeners.forEach(listener => listener());
}

export const isSignedOut = () => expired;

export function onSignedOut(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}
