import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * The reports people send to the maker (ADR 0013): what they wrote, what the device sent beside it, and how far the report
 * is on its way to an issue. An operational table, not the journal: a report is not a record of the person's days.
 * `day` is the calendar day of the person's time zone it was taken on, which the day's count is made of; `state` is
 * `received`, `filed` or `failed`; `issue_state` is the issue as it was last read.
 */
export const feedback = sqliteTable(
  "feedback",
  {
    owner: text("owner").notNull(),
    id: text("id").notNull(),
    kind: text("kind").notNull(),
    text: text("text").notNull(),
    /** The device's context as JSON text, read with its Schema. */
    context: text("context").notNull(),
    createdAt: integer("created_at").notNull(),
    day: text("day").notNull(),
    state: text("state").notNull(),
    issueNumber: integer("issue_number"),
    issueState: text("issue_state"),
    checkedAt: integer("checked_at"),
    reason: text("reason"),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.owner, table.id] }),
    index("feedback_owner_day").on(table.owner, table.day),
    index("feedback_owner_created").on(table.owner, table.createdAt),
    index("feedback_state_updated").on(table.state, table.updatedAt),
  ],
);
