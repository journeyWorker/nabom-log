import { sqliteTable, text } from "drizzle-orm/sqlite-core";

/** The trial plugin's one table. Trial data is public test data, so there is no owner column. */
export const trialItems = sqliteTable("trial_items", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  on: text("on").notNull(),
  status: text("status").notNull(),
});
