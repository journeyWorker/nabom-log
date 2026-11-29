import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * One fact in a person's journal (ADR 0004). `owner` is the route of the event's subject; `seq` runs from 1 without
 * gaps for each owner and `(owner, seq)` is the unique constraint a concurrent writer collides on. The columns are the
 * ones a reader looks events up by; `payload` is the event's data as JSON text. A trigger (the custom migration)
 * refuses every `UPDATE` and `DELETE` of this table unless a marker row allows it.
 */
export const journal = sqliteTable(
  "journal",
  {
    owner: text("owner").notNull(),
    seq: integer("seq").notNull(),
    id: text("id").notNull(),
    module: text("module").notNull(),
    type: text("type").notNull(),
    subjectKind: text("subject_kind").notNull(),
    subjectId: text("subject_id").notNull(),
    occurredAt: text("occurred_at"),
    recordedAt: integer("recorded_at").notNull(),
    actor: text("actor").notNull(),
    schemaVersion: integer("schema_version").notNull(),
    cause: text("cause"),
    payload: text("payload").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.owner, table.seq] }),
    // which of these events a person already holds (a restore asks by id)
    index("journal_owner_id").on(table.owner, table.id),
  ],
);

/**
 * What a command answered, kept for 90 days from `committed_at` (architecture 4.2). The key is the unique constraint
 * a retry of the same command collides on. `input` is the canonical JSON of the command's input, `result` its answer.
 */
export const idempotency = sqliteTable(
  "idempotency",
  {
    owner: text("owner").notNull(),
    port: text("port").notNull(),
    method: text("method").notNull(),
    key: text("key").notNull(),
    input: text("input").notNull(),
    result: text("result").notNull(),
    committedAt: integer("committed_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.owner, table.port, table.method, table.key] }),
    // the daily clean-up takes what is past its 90 days
    index("idempotency_committed_at").on(table.committedAt),
  ],
);

/** "Erase for good": a row here lets the `UPDATE` that clears the `payload` of that one event through the trigger. */
export const erasures = sqliteTable(
  "erasures",
  {
    owner: text("owner").notNull(),
    seq: integer("seq").notNull(),
    requestedBy: text("requested_by").notNull(),
    at: integer("at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.owner, table.seq] })],
);

/** Account deletion: a row here lets the `DELETE` of that owner's journal rows through the trigger. */
export const purges = sqliteTable("purges", {
  owner: text("owner").primaryKey(),
  at: integer("at").notNull(),
});
