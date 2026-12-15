import { Hono } from 'hono';
import { db } from './lib/drizzle';
import { zValidator } from '@hono/zod-validator';
import { DeviceStatusPacketSchema, PacketSchemas, PayloadSchema } from '@rfidtool/contract';
import { and, desc, eq, gt, sql } from 'drizzle-orm';
import z from 'zod';
import type { BatchItem } from 'drizzle-orm/batch';
import { packets, packet_tags, tags, devices } from '@rfidtool/database/schema';
import { cert } from './middleware/cert';
import { secure } from './middleware/secure';

/** Every kind of packet a van sends. */
const PACKET_TYPES = PacketSchemas.options.map(schema => schema.shape.type.value);

/**
 * The device router is responsible for the following
 * - Registering new edge devices in the database
 * - Storing data received from edge devices
 * - Fetch raw packets from the database
 */
export const deviceRouter = new Hono<{ Bindings: CloudflareBindings }>()
    .post(
        '/create',
        zValidator('json', z.object({ cn: z.string(), fingerprint: z.string() })),
        async c => {
            const data = c.req.valid('json');
            const result = await db(c)
                .insert(devices)
                .values({
                    ...data
                })
                .returning();

            return c.json(result);
        }
    )
    /**
     * The devices, with when the server last heard from each, and its last status (firmware and health).
     * Every lookup is one row of the device/type/received index, so this costs a few rows however many packets there are.
     */
    .get('/', async c => {
        const devices = await db(c).query.devices.findMany();
        if (!devices.length) return c.json([]);
        const newest = (deviceCn: string, type: string) =>
            db(c)
                .select({ recieved: packets.recieved, payload: packets.payload })
                .from(packets)
                .where(and(eq(packets.deviceCn, deviceCn), eq(packets.type, type)))
                .orderBy(desc(packets.recieved), desc(packets.timestamp))
                .limit(1);
        const [first, ...rest] = devices.flatMap(device =>
            PACKET_TYPES.map(type => newest(device.cn, type))
        );
        const rows = await db(c).batch([first, ...rest]);
        return c.json(
            devices.map((device, index) => {
                const latest = rows
                    .slice(index * PACKET_TYPES.length, (index + 1) * PACKET_TYPES.length)
                    .map(found => found[0]);
                const seen = Math.max(...latest.map(row => row?.recieved.getTime() ?? 0));
                const status = latest[PACKET_TYPES.indexOf('DEVICE_STATUS')];
                const parsed = DeviceStatusPacketSchema.safeParse(decodeJson(status?.payload));
                return {
                    ...device,
                    lastSeen: seen ? new Date(seen).toISOString() : null,
                    status: parsed.success ? parsed.data : null
                };
            })
        );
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
            const timestamp = new Date(packet.timestamp);
            queries.push(
                db(c)
                    .insert(packets)
                    .values({
                        id,
                        deviceCn,
                        payload: JSON.stringify(packet),
                        type: packet.type,
                        timestamp
                    })
            );

            const epcs =
                packet.type === 'RFID_TAG_EVENT'
                    ? [packet.tag.epc]
                    : packet.type === 'RFID_TAG_SNAPSHOT'
                      ? packet.tags.map(t => t.epc)
                      : [];
            for (const epc of epcs) {
                queries.push(
                    db(c)
                        .insert(tags)
                        .values({ epc, lastReadAt: timestamp })
                        .onConflictDoUpdate({
                            target: tags.epc,
                            set: {
                                lastReadAt: sql`max(coalesce(${tags.lastReadAt}, 0), excluded.last_read_at)`
                            }
                        }),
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
    /**
     * A device's packets, oldest received first. `type` keeps one kind of packet, and `after` (milliseconds) keeps
     * only those the server received later, so a page that polls reads just what is new.
     */
    .get(
        '/:cn/packets',
        zValidator(
            'query',
            z.object({ type: z.string().optional(), after: z.coerce.number().optional() })
        ),
        async c => {
            const { type, after } = c.req.valid('query');
            const devicePackets = await db(c)
                .select()
                .from(packets)
                .where(
                    and(
                        eq(packets.deviceCn, c.req.param('cn')),
                        type ? eq(packets.type, type) : undefined,
                        after === undefined ? undefined : gt(packets.recieved, new Date(after))
                    )
                )
                .orderBy(packets.recieved, packets.timestamp);
            return c.json(devicePackets);
        }
    );

/** The payload is stored as a JSON-encoded string inside the JSON column. */
function decodeJson(value: unknown): unknown {
    try {
        for (let i = 0; i < 2 && typeof value === 'string'; i++) value = JSON.parse(value);
        return value;
    } catch {
        return undefined;
    }
}
