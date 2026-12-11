import { packet_tags, packets, tags, ToolInsertSchema, tools } from '@rfidtool/database/schema';
import { Hono } from 'hono';
import { db } from './lib/drizzle';
import { zValidator } from '@hono/zod-validator';
import { RFIDTagDataSchema } from '@rfidtool/contract';
import z from 'zod';
import { and, desc, eq, gt, inArray } from 'drizzle-orm';

/** The packets that name tags. */
const TAG_PACKET_TYPES = ['RFID_TAG_EVENT', 'RFID_TAG_SNAPSHOT'];

/**
 * The tool router should be responsible for the following
 * - registering new tags
 * - creating new tools (names, images etc.)
 * - linking tags with tools (1:1 db relation)
 *
 * It should also be responsible for the actualy finding of a tool, and the last known location
 */
export const toolRouter = new Hono()
    .post('/tag', zValidator('json', RFIDTagDataSchema.pick({ epc: true })), async c => {
        const insertedTag = await db(c)
            .insert(tags)
            .values({
                epc: c.req.valid('json').epc
            })
            .onConflictDoNothing({
                target: tags.epc
            })
            .returning();

        return c.json(insertedTag);
    })
    /** Every tag the server knows, including ones a van has read but nobody has put on a tool yet, with when a van last read it. */
    .get('/tag', async c => {
        const result = await db(c).query.tags.findMany({ with: { tool: true } });
        return c.json(result.map(tag => ({ ...tag, lastReadAt: tag.lastReadAt ? tag.lastReadAt.toISOString() : null })));
    })
    /** Remove a tag, the tool it is on and the readings of it. A van that reads it again adds it back as a new tag. */
    .delete('/tag/:epc', async c => {
        const epc = c.req.param('epc');
        await db(c).batch([
            db(c).delete(packet_tags).where(eq(packet_tags.epc, epc)),
            db(c).delete(tools).where(eq(tools.epc, epc)),
            db(c).delete(tags).where(eq(tags.epc, epc))
        ]);
        return c.json({ success: true });
    })
    .post(
        '/',
        zValidator('json', ToolInsertSchema.omit({ id: true, createdAt: true })),
        async c => {
            const toolData = c.req.valid('json');
            const insertedTool = await db(c).insert(tools).values(toolData).returning();
            return c.json(insertedTool);
        }
    )
    .put(
        '/link',
        zValidator('json', z.object({ toolId: z.uuid(), epc: ToolInsertSchema.shape.epc })),
        async c => {
            const updatedTool = await db(c)
                .update(tools)
                .set({
                    epc: c.req.valid('json').epc
                })
                .where(eq(tools.id, c.req.valid('json').toolId))
                .returning();
            return c.json(updatedTool);
        }
    )
    /** Set which van a tool belongs in, or null to take it off every van's list. */
    .put(
        '/van',
        zValidator('json', z.object({ toolId: z.uuid(), deviceCn: z.string().min(1).nullable() })),
        async c => {
            const { toolId, deviceCn } = c.req.valid('json');
            const updatedTool = await db(c)
                .update(tools)
                .set({ deviceCn })
                .where(eq(tools.id, toolId))
                .returning();
            if (!updatedTool.length) return c.json({ error: 'Tool not found' }, 404);
            return c.json(updatedTool);
        }
    )
    /** Rename a tool or change its description. */
    .patch(
        '/:id',
        zValidator('json', z.object({ name: z.string().trim().min(1).optional(), description: z.string().nullable().optional() })),
        async c => {
            const updatedTool = await db(c)
                .update(tools)
                .set(c.req.valid('json'))
                .where(eq(tools.id, c.req.param('id')))
                .returning();
            if (!updatedTool.length) return c.json({ error: 'Tool not found' }, 404);
            return c.json(updatedTool);
        }
    )
    /** Delete a tool. Its tag stays registered, so it can go on another tool. */
    .delete('/:id', async c => {
        const deletedTool = await db(c).delete(tools).where(eq(tools.id, c.req.param('id'))).returning();
        if (!deletedTool.length) return c.json({ error: 'Tool not found' }, 404);
        return c.json(deletedTool);
    })
    .get('/', zValidator('query', z.object({ q: z.string().optional() })), async c => {
        const { q } = c.req.valid('query');
        const result = await db(c).query.tools.findMany({
            limit: 100,
            where: {
                OR: [
                    {
                        name: {
                            like: `%${q ?? ''}%`
                        }
                    },
                    {
                        description: {
                            like: `%${q ?? ''}%`
                        }
                    }
                ]
            }
        });
        return c.json(result);
    })

    /** The packets that mention a tool's tag. Reads only those, through the tag's readings. */
    .get('/packets', zValidator('query', z.object({ toolId: z.string() })), async c => {
        const { toolId } = c.req.valid('query');
        const tool = await db(c).select().from(tools).where(eq(tools.id, toolId)).get();
        if (!tool) {
            return c.json({ error: 'Tool not found' }, 404);
        }
        if (!tool.epc) {
            return c.json({ error: 'No tag assigned' }, 400);
        }
        const rows = await db(c)
            .select({ packet: packets })
            .from(packet_tags)
            .innerJoin(packets, eq(packets.id, packet_tags.packetId))
            .where(eq(packet_tags.epc, tool.epc));
        return c.json(rows.map(row => row.packet));
    })
    /**
     * Tag packets from every van that the server received after `after` (milliseconds), and `cursor` to pass as
     * `after` next time. Without `after` it returns no packets, only the cursor to start from.
     */
    .get('/events', zValidator('query', z.object({ after: z.coerce.number().optional() })), async c => {
        const { after } = c.req.valid('query');
        if (after === undefined) {
            const [first, ...rest] = TAG_PACKET_TYPES.map(type =>
                db(c).select({ recieved: packets.recieved }).from(packets).where(eq(packets.type, type)).orderBy(desc(packets.recieved)).limit(1)
            );
            const newest = await db(c).batch([first, ...rest]);
            return c.json({ cursor: Math.max(0, ...newest.map(rows => rows[0]?.recieved.getTime() ?? 0)), packets: [] });
        }
        const found = await db(c)
            .select()
            .from(packets)
            .where(and(inArray(packets.type, TAG_PACKET_TYPES), gt(packets.recieved, new Date(after))))
            .orderBy(packets.recieved);
        return c.json({ cursor: Math.max(after, ...found.map(packet => packet.recieved.getTime())), packets: found });
    });
