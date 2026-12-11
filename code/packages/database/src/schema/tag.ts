import { sql } from "drizzle-orm/sql/sql";
import { sqliteTable } from "drizzle-orm/sqlite-core";

export const tags = sqliteTable('tag', t => ({
    epc: t.text('epc').primaryKey(),
    createdAt: t
            .integer({ mode: 'timestamp_ms' })
            .notNull()
            .default(sql`(unixepoch('subsec') * 1000)`),
    /** When a van last read the tag. Kept here so the tag list does not have to read every reading. */
    lastReadAt: t.integer('last_read_at', { mode: 'timestamp_ms' })
}))
