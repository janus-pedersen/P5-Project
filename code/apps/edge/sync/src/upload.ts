import { asc, eq, inArray } from 'drizzle-orm';
import type { NodeSQLiteDatabase } from 'drizzle-orm/node-sqlite';
import type { Dispatcher } from 'undici';
import { packets } from './db/schema';

const BATCH = 100;

/** Sends the oldest unsent packets to the server. Returns true if there are more to send. */
export async function upload(db: NodeSQLiteDatabase, url: string, dispatcher?: Dispatcher): Promise<boolean> {
    const batch = db.select().from(packets).where(eq(packets.sent, false)).orderBy(asc(packets.id)).limit(BATCH).all();
    if (batch.length === 0) return false;

    const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ packets: batch.map(({ id, payload }) => ({ ...payload, counter: id })) }),
        signal: AbortSignal.timeout(30_000),
        // A login page (like Cloudflare Access) answers with a redirect; followed, it ends with 200.
        redirect: 'manual',
        dispatcher
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`The server answered ${response.status}: ${text}`);
    // Only our server says this. A Wi-Fi sign-in page, a login wall or a wrong address can also
    // answer 200, and the packets must then stay unsent instead of being lost.
    if (!savedByServer(text)) throw new Error(`Not an answer from the server: ${text.slice(0, 200)}`);

    const ids = batch.map(({ id }) => id);
    db.update(packets).set({ sent: true }).where(inArray(packets.id, ids)).run();
    return batch.length === BATCH;
}

/** True when the answer is the server's {"success":true}. */
function savedByServer(text: string): boolean {
    try {
        return (JSON.parse(text) as { success?: unknown } | null)?.success === true;
    } catch {
        return false;
    }
}
