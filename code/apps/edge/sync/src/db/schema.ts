import type { PacketSchemas } from '@rfidtool/contract';
import { sqliteTable } from 'drizzle-orm/sqlite-core';
import type { z } from 'zod';

type WithoutCounter<Packet> = Packet extends unknown ? Omit<Packet, 'counter'> : never;
/** A packet without its counter, which is the id it gets in the database. */
export type NewPacket = WithoutCounter<z.infer<typeof PacketSchemas>>;

/** The packets for the server. Sent packets are kept, so the last position is known after a restart. */
export const packets = sqliteTable('packet', t => ({
    // Never reused, so the server can use it to find packets it got twice
    id: t.integer().primaryKey({ autoIncrement: true }),
    type: t.text().notNull(),
    payload: t.text({ mode: 'json' }).$type<NewPacket>().notNull(),
    sent: t.integer({ mode: 'boolean' }).notNull().default(false)
}));
