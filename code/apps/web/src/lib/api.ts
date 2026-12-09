import { hc } from 'hono/client';
import type server from '../../../server/src/index';
import { sessionFetch } from './session';

export const api = hc<typeof server>('/api', { fetch: sessionFetch });

/** Decode JSON stored directly or as a JSON-encoded string. */
export function decodePayload(value: unknown): unknown {
    try {
        for (let i = 0; i < 2 && typeof value === 'string'; i++) value = JSON.parse(value);
        return value;
    } catch { return undefined; }
}
