import { index, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** The red days of South Korea. The same for everyone, so there is no owner column. `id` is `<on>/<name>`. */
export const holidays = sqliteTable(
  "holidays",
  {
    id: text("id").primaryKey(),
    on: text("on").notNull(),
    name: text("name").notNull(),
  },
  (table) => [index("holidays_by_on").on(table.on)],
);
