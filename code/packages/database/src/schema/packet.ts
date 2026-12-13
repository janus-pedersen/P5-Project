import { index, sqliteTable } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

export const packets = sqliteTable(
    'packet',
    t => ({
        id: t
            .text('id')
            .primaryKey()
            .$defaultFn(() => crypto.randomUUID()),
        deviceCn: t.text('device_cn').notNull(),
        type: t.text('type').notNull(),
        timestamp: t.integer({ mode: 'timestamp_ms' }).notNull(),
        payload: t.text({ mode: 'json' }).notNull(),
        recieved: t
            .integer({ mode: 'timestamp_ms' })
            .notNull()
            .default(sql`(unixepoch('subsec') * 1000)`)
    }),
    /**
     * D1's free plan allows 5 million rows read a day, and a query without an index reads the whole table.
     * These let the website ask for one van's newest packets of a type, or every packet of a type received
     * since it last asked, while reading only those rows.
     */
    t => [
        index('packet_device_type_recieved_idx').on(t.deviceCn, t.type, t.recieved),
        index('packet_type_recieved_idx').on(t.type, t.recieved)
    ]
);
