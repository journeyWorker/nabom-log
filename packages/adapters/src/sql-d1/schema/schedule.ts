import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * The plan items as the journal folds them (ADR 0004 decision 7): a projection, which can be dropped and made again
 * from the journal. `owner` is the person; no row is read without it. A plan on the someday list has no `on`. `moved`
 * is 1 when the item was moved on (its `moved_to_*` is the trace); `chain_root` is shared by a whole postponement chain.
 */
export const planItems = sqliteTable(
  "plan_items",
  {
    owner: text("owner").notNull(),
    id: text("id").notNull(),
    title: text("title").notNull(),
    category: text("category").notNull(),
    placement: text("placement").notNull().default("date"),
    on: text("on"),
    // all day has none of these: `timed` has `start_time` and maybe `end_time`, `span` has `end_on` (its last day)
    whenKind: text("when_kind"),
    startTime: text("start_time"),
    endTime: text("end_time"),
    endOn: text("end_on"),
    memo: text("memo"),
    outcome: text("outcome").notNull(),
    doneOn: text("done_on"),
    // the day a to-do of the someday list was ticked (D69): only the month of growth counts it in; it has no day of its own
    somedayDoneOn: text("someday_done_on"),
    // when it really was, once it is done at a time: a start and an end (`HH:MM`)
    actualStart: text("actual_start"),
    actualEnd: text("actual_end"),
    // 1 when it was done as it was put on today from the someday list: a bonus, in no day's plan
    bonus: integer("bonus").notNull().default(0),
    moved: integer("moved").notNull().default(0),
    movedToKind: text("moved_to_kind"),
    movedToOn: text("moved_to_on"),
    movedFromId: text("moved_from_id"),
    movedFromOn: text("moved_from_on"),
    chainRoot: text("chain_root").notNull(),
    chainRootOn: text("chain_root_on"),
    // what a to-do hangs on: the first plan of a chain, or `<series id>/<day>`; null when it hangs on nothing
    parentRoot: text("parent_root"),
    // where it is: text, and the city, county or district (a code of the region table) when it is not where the person lives
    placeText: text("place_text"),
    placeRegion: text("place_region"),
    outdoor: integer("outdoor").notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.owner, table.id] }),
    index("plan_items_owner_on").on(table.owner, table.on, table.id),
    index("plan_items_owner_parent").on(table.owner, table.parentRoot),
    index("plan_items_owner_chain").on(table.owner, table.chainRoot),
    // the numbers of a month read what was done in it
    index("plan_items_owner_done").on(table.owner, table.doneOn),
    // the Cron asks for the places of the outdoor plans of every person: by the mark and the day, not by a person
    index("plan_items_outdoor_on").on(table.outdoor, table.outcome, table.on),
  ],
);

/** A monthly repeat. `by_month_day` is -1 for the last day of the month. */
export const planSeries = sqliteTable(
  "plan_series",
  {
    owner: text("owner").notNull(),
    id: text("id").notNull(),
    title: text("title").notNull(),
    category: text("category").notNull(),
    // an RRULE (RFC 5545) without its DTSTART, which is `start`; the stretches changed from a day on are JSON in `later`
    rrule: text("rrule"),
    start: text("start").notNull(),
    until: text("until"),
    whenKind: text("when_kind"),
    startTime: text("start_time"),
    endTime: text("end_time"),
    memo: text("memo"),
    later: text("later"),
    placeText: text("place_text"),
    placeRegion: text("place_region"),
    outdoor: integer("outdoor").notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.owner, table.id] }),
    index("plan_series_owner_start").on(table.owner, table.start),
    index("plan_series_outdoor_start").on(table.outdoor, table.start),
  ],
);

/** What was recorded on one occurrence of a repeat, keyed by the day the rule made it. A bare occurrence has no row. */
export const occurrenceOverrides = sqliteTable(
  "occurrence_overrides",
  {
    owner: text("owner").notNull(),
    seriesId: text("series_id").notNull(),
    originalDate: text("original_date").notNull(),
    outcome: text("outcome"),
    doneOn: text("done_on"),
    actualStart: text("actual_start"),
    actualEnd: text("actual_end"),
    excluded: integer("excluded").notNull().default(0),
    movedToKind: text("moved_to_kind"),
    movedToOn: text("moved_to_on"),
    movedItemId: text("moved_item_id"),
    // what this occurrence alone was changed to: none of these is the repeat's own; `allDay` takes the time off, `""` the memo
    title: text("title"),
    category: text("category"),
    whenKind: text("when_kind"),
    startTime: text("start_time"),
    endTime: text("end_time"),
    memo: text("memo"),
    // a place of this occurrence alone (`""` takes the repeat's place off) and its outdoor mark (1 on, 0 off, none: the repeat's)
    placeText: text("place_text"),
    placeRegion: text("place_region"),
    outdoor: integer("outdoor"),
  },
  (table) => [
    primaryKey({ columns: [table.owner, table.seriesId, table.originalDate] }),
    index("occurrence_overrides_outdoor_date").on(table.outdoor, table.originalDate),
  ],
);

/**
 * The order a person gave a list (D100): its rows' names, first to last, as JSON (`["itm_…","ser_…/2026-12-01"]`). `list` is
 * the list's name (`day:<day>`, `someday`, `children:<key>`, `upcoming`); `on` is the day of a day's list, so a month's
 * orders are read by their days. A list that was never put in order has no row.
 */
export const listOrders = sqliteTable(
  "list_orders",
  {
    owner: text("owner").notNull(),
    list: text("list").notNull(),
    on: text("on"),
    names: text("names").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.owner, table.list] }),
    index("list_orders_owner_on").on(table.owner, table.on),
  ],
);
