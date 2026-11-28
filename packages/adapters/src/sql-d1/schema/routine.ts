import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

/**
 * The routines as the journal folds them (ADR 0004 decision 7): a projection. `day_rules` is the weekday history as JSON
 * (`[{ from, days }]`); `archived_from` is the first day the routine makes no occurrence.
 */
export const routines = sqliteTable(
  "routines",
  {
    owner: text("owner").notNull(),
    id: text("id").notNull(),
    name: text("name").notNull(),
    color: text("color").notNull(),
    position: integer("position").notNull(),
    createdOn: text("created_on").notNull(),
    dayRules: text("day_rules").notNull(),
    archivedFrom: text("archived_from"),
  },
  (table) => [
    primaryKey({ columns: [table.owner, table.id] }),
    index("routines_owner_position").on(table.owner, table.position, table.id),
  ],
);

/** One routine's days off: a row for each routine of a rest period, so each can end on its own day. */
export const restPeriods = sqliteTable(
  "rest_periods",
  {
    owner: text("owner").notNull(),
    restId: text("rest_id").notNull(),
    routineId: text("routine_id").notNull(),
    startsOn: text("starts_on").notNull(),
    endsOn: text("ends_on"),
    reviewOn: text("review_on"),
  },
  (table) => [
    primaryKey({ columns: [table.owner, table.restId, table.routineId] }),
    index("rest_periods_owner_routine").on(table.owner, table.routineId, table.startsOn),
  ],
);

/** A sticker stuck on a routine for a day. A routine has one a day: the unique index is the rule's last line of defence. */
export const stickers = sqliteTable(
  "stickers",
  {
    owner: text("owner").notNull(),
    id: text("id").notNull(),
    routineId: text("routine_id").notNull(),
    on: text("on").notNull(),
    kind: text("kind").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.owner, table.id] }),
    uniqueIndex("stickers_owner_routine_on").on(table.owner, table.routineId, table.on),
    index("stickers_owner_on").on(table.owner, table.on, table.id),
  ],
);
