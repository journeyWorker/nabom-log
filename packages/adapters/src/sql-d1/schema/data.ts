import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * The pieces of work that take more than a request (ADR 0014): an export a person asked for, the weekly copy of the
 * server, the restore of a file. An operational table, not the journal: `state` and `detail` (JSON, read with the
 * Schema of the kind) say how far the job is, so a run that stopped is taken up where it stopped. After `expires_at` the
 * Cron deletes the job and its files.
 */
export const jobs = sqliteTable(
  "jobs",
  {
    owner: text("owner").notNull(),
    id: text("id").notNull(),
    kind: text("kind").notNull(),
    state: text("state").notNull(),
    reason: text("reason"),
    createdAt: integer("created_at").notNull(),
    expiresAt: integer("expires_at").notNull(),
    detail: text("detail").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.owner, table.id] }),
    index("jobs_state_created").on(table.state, table.createdAt),
    index("jobs_expires").on(table.expiresAt),
  ],
);
