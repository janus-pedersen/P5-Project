import { Button, Modal, Stack, Text } from '@mantine/core';
import { useEffect, useSyncExternalStore } from 'react';
import { isSignedOut, onSignedOut } from '../lib/session';

const LAST_RELOAD_KEY = 'signed-out-reload-at';
const RELOAD_GUARD_MS = 60_000;

const typing = () => document.activeElement?.matches('input, textarea, select, [contenteditable="true"]') ?? false;

/** Reloads the page so Cloudflare Access shows its sign-in. Gives up after one try a minute, so it can never loop. */
function reloadOnce(): boolean {
    try {
        const last = Number(sessionStorage.getItem(LAST_RELOAD_KEY));
        if (Date.now() - last < RELOAD_GUARD_MS) return false;
        sessionStorage.setItem(LAST_RELOAD_KEY, String(Date.now()));
    } catch { /* storage blocked: reload anyway, a click is still needed next time */ }
    window.location.reload();
    return true;
}

/**
 * When the sign-in runs out, go straight to the sign-in page. If the user is typing, ask first instead, so a
 * half-filled form is not thrown away without warning.
 */
export function SignedOutNotice() {
    const signedOut = useSyncExternalStore(onSignedOut, isSignedOut);
    useEffect(() => {
        if (signedOut && !typing()) reloadOnce();
    }, [signedOut]);
    return <Modal opened={signedOut} onClose={() => window.location.reload()} withCloseButton={false} closeOnClickOutside={false} closeOnEscape={false}
        centered title={<Text fw={700}>You have been signed out</Text>}>
        <Stack>
            <Text size="sm">Your sign-in ran out, so the site can't load new data. Sign in again to carry on.</Text>
            <Button onClick={() => window.location.reload()}>Sign in again</Button>
        </Stack>
    </Modal>;
}
