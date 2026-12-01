import { idSchema } from "@nabom/kernel";
import { Schema } from "effect";
import { Day } from "../day.ts";
import { regionOf } from "../regions.ts";

export const PlanItemId = idSchema("itm");

/** The five categories of a plan item (docs/design/decisions.md D4). */
export const CATEGORIES = ["todo", "appointment", "anniversary", "important", "fixed"] as const;
export const Category = Schema.Literals(CATEGORIES);
export type Category = typeof Category.Type;

/**
 * What a person calls a plan item: a to-do, a plan or an event. It is read from the category and never stored
 * (docs/design/service-v3/03-data-and-server.md 2): `todo` is a to-do, `anniversary` an event, the other three are plans.
 */
export type ItemKind = "todo" | "plan" | "event";
export const kindOf = (category: Category): ItemKind =>
  category === "todo" ? "todo" : category === "anniversary" ? "event" : "plan";

export const TITLE_MAX = 100;
/** One to a hundred characters. A title of blanks is refused by the rule, which trims first. */
export const Title = Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(TITLE_MAX));

/** Where a plan item is: on a day, or on the someday list, which is a place and not a missing date. */
export const DatePlacement = Schema.Struct({ kind: Schema.Literal("date"), on: Day });
export const SomedayPlacement = Schema.Struct({ kind: Schema.Literal("someday") });
export const Placement = Schema.Union([DatePlacement, SomedayPlacement]);
export type Placement = typeof Placement.Type;

export const SeriesId = idSchema("ser");

/**
 * What a to-do hangs on (a plan or an event). `item`: the plan whose postponement chain this is (`id` is the first of
 * the chain, so the to-do follows the plan when it is postponed; a request may name any plan of the chain, the server
 * keeps the first). `occurrence`: one day of a repeat, the same key a chain that began on it is rooted in. A repeat as a
 * whole has no to-dos, only its days do.
 */
export const ItemParent = Schema.Union([
  Schema.Struct({ kind: Schema.Literal("item"), id: PlanItemId }),
  Schema.Struct({ kind: Schema.Literal("occurrence"), seriesId: SeriesId, originalDate: Day }),
]);
export type ItemParent = typeof ItemParent.Type;

/** The most to-dos that hang on one plan. */
export const MAX_CHILDREN = 50;

/** The key a parent is kept and asked by: the first plan's id, or `<seriesId>/<day>`: what `chainRoot` is. */
export const parentKey = (parent: ItemParent): string =>
  parent.kind === "item" ? parent.id : `${parent.seriesId}/${parent.originalDate}`;

/** The parent a key names (the key of a chain that began on an occurrence has a `/`). */
export const parentOfKey = (key: string): ItemParent => {
  const at = key.indexOf("/");
  return at < 0
    ? { kind: "item", id: key }
    : { kind: "occurrence", seriesId: key.slice(0, at), originalDate: key.slice(at + 1) };
};

/** The name of a row in a list's order: a plan's id, `<seriesId>/<day>` of a day of a repeat, or `holiday:<day>` of a red day. */
export const RowName = Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(80));

/** `-1` is the last day of every month; `31` is the 31st, which a short month gives its last day to. Never 0. */
export const ByMonthDay = Schema.Int.check(
  Schema.makeFilter((n: number) => n === -1 || (n >= 1 && n <= 31) || "-1, or a day 1 to 31"),
);

/**
 * The repeat rule of the first version, which the journal still holds in `SeriesStarted`: a monthly day. It reads as a
 * rule text (`monthlyRrule`); nothing writes it any more.
 */
export const LegacyRule = Schema.Struct({
  freq: Schema.Literal("monthly"),
  byMonthDay: ByMonthDay,
});
export type LegacyRule = typeof LegacyRule.Type;

export const Outcome = Schema.Literals(["open", "done"]);
export type Outcome = typeof Outcome.Type;

/** A time of day, written `HH:MM` on a 24-hour clock in the profile's zone (the app rolls it in five-minute steps). */
export const Time = Schema.String.check(Schema.isPattern(/^([01]\d|2[0-3]):[0-5]\d$/));
export type Time = typeof Time.Type;

/**
 * When a plan that is done really was, on the day it was done: a start and an end of the same clock the plan's time is on.
 * The end is after the start and the day is not left, so no time past midnight is one. The plan's own `when` is not changed.
 */
export const Actual = Schema.Struct({ start: Time, end: Time });
export type Actual = typeof Actual.Type;

/** The note a plan carries: several lines, two thousand characters at most. Places are written in it. */
export const MEMO_MAX = 2000;
export const Memo = Schema.String.check(Schema.isMaxLength(MEMO_MAX));

/** The five digits of a city, county or district, as the journal and the rows keep them: a table that changes does not unread what was written. */
export const RegionCode = Schema.String.check(Schema.isPattern(/^\d{5}$/));

/** The code of a city, county or district of the region table (`regions.ts`): what a person may choose. */
export const ChosenRegion = RegionCode.check(
  Schema.makeFilter(
    (code: string) =>
      regionOf(code) !== undefined || "a city, county or district of the region table",
  ),
);

/**
 * Where a plan is: one to a hundred characters of text, and the city, county or district it is in when that is not where
 * the person lives. A place is text and nothing more: no address, no coordinates, no map in the app.
 */
export const PLACE_MAX = 100;
export const Place = Schema.Struct({
  text: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(PLACE_MAX)),
  region: Schema.optionalKey(RegionCode),
});
export type Place = typeof Place.Type;
/** A place as a change says it: text of no characters takes the place off (the way `""` takes a memo off). */
export const PlaceChange = Schema.Struct({
  text: Schema.String.check(Schema.isMaxLength(PLACE_MAX)),
  region: Schema.optionalKey(RegionCode),
});
export type PlaceChange = typeof PlaceChange.Type;
/** A place a person writes: the same, with a region only of the table. */
export const PlaceInput = Schema.Struct({
  text: PlaceChange.fields.text,
  region: Schema.optionalKey(ChosenRegion),
});
export type PlaceInput = typeof PlaceInput.Type;

/**
 * When on its day a plan is. All day (the default), at a time (`end` may be left out), or over several days: the day it
 * is placed on is the first one and `to` the last, which comes after it. A plan of the someday list is always all day.
 */
export const AllDay = Schema.Struct({ kind: Schema.Literal("allDay") });
export const Timed = Schema.Struct({
  kind: Schema.Literal("timed"),
  start: Time,
  end: Schema.optionalKey(Time),
});
export const Span = Schema.Struct({ kind: Schema.Literal("span"), to: Day });
export const When = Schema.Union([AllDay, Timed, Span]);
export type When = typeof When.Type;
/** What the journal and the rows keep: a plan that is all day keeps no `when`. */
export const KeptWhen = Schema.Union([Timed, Span]);
export type KeptWhen = typeof KeptWhen.Type;
/** The `when` of a repeat and of one of its occurrences: all day, or at a time. A repeat does not span days. */
export const DayTime = Schema.Union([AllDay, Timed]);
export type DayTime = typeof DayTime.Type;
