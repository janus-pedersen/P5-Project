import { Hono } from 'hono';
import { db } from './lib/drizzle';
import { zValidator } from '@hono/zod-validator';
import { DeviceStatusPacketSchema, PayloadSchema } from '@rfidtool/contract';
import { and, desc, eq, max } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import { packets, packet_tags, tags } from '@rfidtool/database/schema';
import { cert } from './middleware/cert';
import { secure } from './middleware/secure';

/**
 * The device router is responsible for the following
 * - Registering new edge devices in the database
 * - Storing data received from edge devices
 * - Fetch raw packets from the database
 */
export const deviceRouter = new Hono<{ Bindings: CloudflareBindings }>()
    .post('/create', c => {
        // Create new devices in the database
        return c.text('TODO');
    })
    /** The devices, with when the server last heard from each, and its last status (firmware and health). */
    .get('/', async c => {
        const devices = await db(c).query.devices.findMany();
        const results = await Promise.all(
            devices.map(async device => {
                const [seen, status] = await db(c).batch([
                    db(c)
                        .select({ lastSeen: max(packets.recieved) })
                        .from(packets)
                        .where(eq(packets.deviceCn, device.cn)),
                    db(c)
                        .select({ payload: packets.payload })
                        .from(packets)
                        .where(and(eq(packets.deviceCn, device.cn), eq(packets.type, 'DEVICE_STATUS')))
                        .orderBy(desc(packets.timestamp))
                        .limit(1)
                ]);
                const parsed = DeviceStatusPacketSchema.safeParse(decodeJson(status[0]?.payload));
                const lastSeen = seen[0]?.lastSeen;
                return {
                    ...device,
                    lastSeen: lastSeen ? new Date(lastSeen).toISOString() : null,
                    status: parsed.success ? parsed.data : null
                };
            })
        );
        return c.json(results);
    })
    /**
     * Everything is saved in one batch: D1 allows a Worker only 50 queries per request on the free plan
     * (a batch counts as one), and a van that was offline uploads 100 packets at once.
     */
    .post('/data', zValidator('json', PayloadSchema), cert, secure, async c => {
        const { packets: payloadPackets } = c.req.valid('json');
        const deviceCn = c.get('cert').cn;
        const queries: BatchItem<'sqlite'>[] = [];

        for (const packet of payloadPackets) {
            const id = crypto.randomUUID();
            queries.push(
                db(c)
                    .insert(packets)
                    .values({ id, deviceCn, payload: JSON.stringify(packet), type: packet.type, timestamp: new Date(packet.timestamp) })
            );

            const epcs =
                packet.type === 'RFID_TAG_EVENT' ? [packet.tag.epc] : packet.type === 'RFID_TAG_SNAPSHOT' ? packet.tags.map(t => t.epc) : [];
            for (const epc of epcs) {
                queries.push(
                    db(c).insert(tags).values({ epc }).onConflictDoNothing({ target: tags.epc }),
                    db(c)
                        .insert(packet_tags)
                        .values({ epc, packetId: id })
                        .onConflictDoNothing({ target: [packet_tags.epc, packet_tags.packetId] })
                );
            }
        }

        const [first, ...rest] = queries;
        if (first) await db(c).batch([first, ...rest]);
        return c.json({ success: true });
    })
    .get('/:cn/packets', async c => {
        const deviceCn = c.req.param('cn');
        const devicePackets = await db(c).query.packets.findMany({
            where: { deviceCn }
        });
        return c.json(devicePackets);
    });

/** The payload is stored as a JSON-encoded string inside the JSON column. */
function decodeJson(value: unknown): unknown {
    try {
        for (let i = 0; i < 2 && typeof value === 'string'; i++) value = JSON.parse(value);
        return value;
    } catch {
        return undefined;
    }
}
