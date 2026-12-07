import { readFileSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';
import { serve } from '@hono/node-server';
import { PacketSchemas } from '@rfidtool/contract';
import { and, asc, desc, eq, gt } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-sqlite';
import { migrate } from 'drizzle-orm/node-sqlite/migrator';
import { Hono } from 'hono';
import { Agent } from 'undici';
import { packets } from './db/schema';
import { type Fix, type Reading, Tracker } from './tracker';
import { upload } from './upload';

const { DB_PATH, SERVER_URL, CERTS_DIR } = process.env;

const db = drizzle(DB_PATH!);
migrate(db, { migrationsFolder: 'drizzle' });

/** The last position from before the Pi was turned off. */
function lastFix(): Fix | undefined {
    const last = db.select().from(packets).where(eq(packets.type, 'GPS_UPDATE')).orderBy(desc(packets.id)).get();
    if (last?.payload.type !== 'GPS_UPDATE') return;
    const { type, ...fix } = last.payload;
    return fix;
}

/** The tags in the van from before the Pi was turned off: the last snapshot, and the events after it. */
function tagsInVan(): { epc: string; rssi: number }[] {
    const snapshot = db.select().from(packets).where(eq(packets.type, 'RFID_TAG_SNAPSHOT')).orderBy(desc(packets.id)).get();
    const inVan = new Map<string, number>();
    if (snapshot?.payload.type === 'RFID_TAG_SNAPSHOT') for (const { epc, rssi } of snapshot.payload.tags) inVan.set(epc, rssi);
    const events = db
        .select()
        .from(packets)
        .where(and(eq(packets.type, 'RFID_TAG_EVENT'), gt(packets.id, snapshot?.id ?? 0)))
        .orderBy(asc(packets.id))
        .all();
    for (const { payload } of events) {
        if (payload.type !== 'RFID_TAG_EVENT') continue;
        if (payload.event === 'ADDED') inVan.set(payload.tag.epc, payload.tag.rssi);
        else inVan.delete(payload.tag.epc);
    }
    return [...inVan].map(([epc, rssi]) => ({ epc, rssi }));
}

const tracker = new Tracker(packet => {
    // The server refuses a whole batch if one packet is wrong, so a wrong packet would block the rest
    const { error } = PacketSchemas.safeParse({ ...packet, counter: 0 });
    if (error) return console.error('Skipped a wrong packet:', JSON.stringify(packet), error.message);
    db.insert(packets).values({ type: packet.type, payload: packet }).run();
}, lastFix(), tagsInVan());

const app = new Hono().post('/readings', async c => {
    const { readings } = await c.req.json<{ readings: Reading[] }>();
    for (const reading of readings) tracker.add(reading);
    return c.body(null, 204);
});
serve({ fetch: app.fetch, port: 8080 });

// The server knows the Pi by its client certificate
const dispatcher = CERTS_DIR
    ? new Agent({ connect: { cert: readFileSync(`${CERTS_DIR}/client.pem`), key: readFileSync(`${CERTS_DIR}/client.key`) } })
    : undefined;

// Docker sends this when it stops the container
process.once('SIGTERM', () => process.exit());

while (true) {
    try {
        if (await upload(db, SERVER_URL!, dispatcher)) continue;
    } catch (error) {
        // Mostly because there is no internet while driving
        console.error('Could not upload:', String(error));
    }
    await setTimeout(10_000);
}
