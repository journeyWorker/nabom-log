/**
 * A row of the schedule as a screen draws it: an item, or an occurrence of a rule, with one state of three
 * (함 `done`, 안함 `open`, 미룸 `postponed`). A postponed row is the trace left where the plan used to be.
 */
import type { LocalDate } from "~/shared/lib/dates.ts";
import { lastDayOf, parentKey, type KeptWhen } from "@nabom/domain";
import type { Category, Placement, PlanItem } from "~/shared/api/index.ts";
import type { Snapshot } from "./snapshot.ts";

export type EntryRef =
  | { readonly kind: "item"; readonly id: string }
  | { readonly kind: "occurrence"; readonly seriesId: string; readonly date: LocalDate };

export type EntryState = "open" | "done" | "postponed";

export interface Entry {
  /** Stable across redraws: the item id, or `<seriesId>/<date>` for an occurrence. */
  readonly key: string;
  readonly ref: EntryRef;
  readonly title: string;
  readonly category: Category;
  /** The day the row sits on: the first day of a plan over several days. */
  readonly on: LocalDate;
  /** The day the plan counts on: its last (`on` for a plan on one day). The sticker is there and the month counts it once. */
  readonly lastOn: LocalDate;
  /** A time, or the last day of several; none for a plan that is all day. */
  readonly when?: KeptWhen;
  /** The note, when there is one. */
  readonly memo?: string;
  /** Where it is, when it has a place: the text, and the city, county or district when that is not where the person lives. */
  readonly place?: NonNullable<PlanItem["place"]>;
  readonly outdoor?: true;
  /** The key the to-dos that hang on this plan are asked by (`children.ts`): the first plan of its chain, or `<seriesId>/<day>`. */
  readonly childKey: string;
  /** The key of the plan this to-do hangs on, when it hangs on one. */
  readonly parentKey?: string;
  /** It was put here by a postponement (a plan that was moved on, or came from a day or from 언젠가): it does not become a repeat. */
  readonly cameFrom: boolean;
  readonly state: EntryState;
  readonly doneOn?: LocalDate;
  /** When it really was, once it is done and was at a time: beside `when`, which stays what was planned. */
  readonly actual?: NonNullable<PlanItem["actual"]>;
  /** Done before its day: it also earns a bonus sticker on the day it was done. */
  readonly early: boolean;
  readonly movedTo?: Placement;
  /** The date this plan's chain began on (every plan on a day has one: its own day when it was never moved). */
  readonly chainRootOn?: LocalDate;
  /** The end of a chain that was postponed from a day at least once: it counts as 다시 챙긴 일 when done. */
  readonly recovered: boolean;
  readonly recurring: boolean;
}

const stateOf = (outcome: "open" | "done", movedTo: Placement | undefined): EntryState =>
  movedTo !== undefined ? "postponed" : outcome;

/**
 * Whether a plan is the later end of a chain that was postponed from a day at least once. A chain that began on a day
 * (every item the server writes there carries `chainRootOn`) was moved off it by its first step; one that began in
 * 언젠가 was postponed when some item on the way came from a day (`movedFrom.on`).
 */
const cameFromDay = (items: ReadonlyArray<PlanItem>, item: PlanItem): boolean => {
  if (item.movedFrom === undefined) return false;
  if (item.chainRootOn !== undefined) return true;
  for (let at: PlanItem | undefined = item; at !== undefined;) {
    if (at.movedFrom?.on !== undefined) return true;
    const from: string | undefined = at.movedFrom?.id;
    at = items.find((each) => each.id === from);
  }
  return false;
};

/** Every row that sits on a day, in the order it was written (items first, then the rule's occurrences). */
export const datedEntries = (snapshot: Snapshot): ReadonlyArray<Entry> => [
  ...snapshot.items.flatMap((item): ReadonlyArray<Entry> =>
    item.placement.kind === "date"
      ? [
          {
            key: item.id,
            ref: { kind: "item", id: item.id },
            title: item.title,
            category: item.category,
            on: item.placement.on,
            lastOn: lastDayOf(item) ?? item.placement.on,
            ...(item.when === undefined ? {} : { when: item.when }),
            ...(item.memo === undefined ? {} : { memo: item.memo }),
            ...(item.place === undefined ? {} : { place: item.place }),
            ...(item.outdoor === undefined ? {} : { outdoor: item.outdoor }),
            childKey: item.chainRoot ?? item.id,
            ...(item.parent === undefined ? {} : { parentKey: parentKey(item.parent) }),
            state: stateOf(item.outcome, item.movedTo),
            ...(item.doneOn === undefined ? {} : { doneOn: item.doneOn }),
            ...(item.actual === undefined ? {} : { actual: item.actual }),
            early: item.early === true,
            ...(item.movedTo === undefined ? {} : { movedTo: item.movedTo }),
            ...(item.chainRootOn === undefined ? {} : { chainRootOn: item.chainRootOn }),
            cameFrom: item.movedFrom !== undefined,
            recovered: cameFromDay(snapshot.items, item),
            recurring: false,
          },
        ]
      : [],
  ),
  ...snapshot.occurrences.map((occurrence): Entry => ({
    key: `${occurrence.seriesId}/${occurrence.originalDate}`,
    ref: { kind: "occurrence", seriesId: occurrence.seriesId, date: occurrence.originalDate },
    title: occurrence.title,
    category: occurrence.category,
    on: occurrence.originalDate,
    lastOn: occurrence.originalDate,
    ...(occurrence.when === undefined ? {} : { when: occurrence.when }),
    ...(occurrence.memo === undefined ? {} : { memo: occurrence.memo }),
    ...(occurrence.place === undefined ? {} : { place: occurrence.place }),
    ...(occurrence.outdoor === undefined ? {} : { outdoor: occurrence.outdoor }),
    childKey: `${occurrence.seriesId}/${occurrence.originalDate}`,
    state: stateOf(occurrence.outcome, occurrence.movedTo),
    ...(occurrence.doneOn === undefined ? {} : { doneOn: occurrence.doneOn }),
    ...(occurrence.actual === undefined ? {} : { actual: occurrence.actual }),
    early: occurrence.early === true,
    ...(occurrence.movedTo === undefined ? {} : { movedTo: occurrence.movedTo }),
    cameFrom: false,
    recovered: false,
    recurring: true,
  })),
];

/** A to-do with no day as the list of them draws it. */
export interface SomedayRow {
  readonly id: string;
  readonly title: string;
  readonly category: Category;
  readonly memo?: string;
  readonly from?: LocalDate;
}

const somedayRows = (snapshot: Snapshot, outcome: "open" | "done"): ReadonlyArray<SomedayRow> =>
  snapshot.items
    .filter(
      (item) =>
        item.placement.kind === "someday" &&
        item.movedTo === undefined &&
        item.parent === undefined &&
        item.outcome === outcome,
    )
    .map((item) => ({
      id: item.id,
      title: item.title,
      category: item.category,
      ...(item.memo === undefined ? {} : { memo: item.memo }),
      ...(item.movedFrom?.on === undefined ? {} : { from: item.movedFrom.on }),
    }));

/** The plans waiting in 언젠가, oldest first: they are on no day and in no count, and hang on no plan (one that does is in its plan's group). */
export const somedayEntries = (snapshot: Snapshot): ReadonlyArray<SomedayRow> =>
  somedayRows(snapshot, "open");

/** The to-dos of 언젠가 that are done where they are (D69): they keep no day and stay on the list. */
export const somedayDoneEntries = (snapshot: Snapshot): ReadonlyArray<SomedayRow> =>
  somedayRows(snapshot, "done");

/** The rows by the day they count on (`lastOn`): a plan over several days has its place and its sticker on its last. */
export const entriesByDay = (
  entries: ReadonlyArray<Entry>,
): ReadonlyMap<LocalDate, ReadonlyArray<Entry>> => {
  const days = new Map<LocalDate, Entry[]>();
  for (const entry of entries) days.set(entry.lastOn, [...(days.get(entry.lastOn) ?? []), entry]);
  return days;
};

/**
 * The bonus stickers of a day: plans done that day that were planned for a later one, and to-dos with no day that were
 * checked into that day (put on it and done in one write: an acorn that was never in the day's plan).
 */
export const bonusOn = (entries: ReadonlyArray<Entry>, day: LocalDate): ReadonlyArray<Entry> =>
  entries.filter((entry) => entry.early && entry.doneOn === day);

/** The same for every day of the entries at once (`bonusOn` for each day, read once): a day with no bonus is not a key. */
export const bonusByDay = (
  entries: ReadonlyArray<Entry>,
): ReadonlyMap<LocalDate, ReadonlyArray<Entry>> => {
  const days = new Map<LocalDate, Array<Entry>>();
  for (const entry of entries) {
    if (!entry.early || entry.doneOn === undefined) continue;
    const held = days.get(entry.doneOn);
    if (held === undefined) days.set(entry.doneOn, [entry]);
    else held.push(entry);
  }
  return days;
};

/** A to-do with no day that was checked into its day: it is on that day's page, and in none of its numbers but the bonus. */
const checkedIntoDay = (entry: Entry): boolean => entry.early && entry.doneOn === entry.lastOn;

export interface DaySummary {
  readonly total: number;
  readonly done: number;
  readonly postponed: number;
  readonly bonus: number;
}

/** "계획한 일 4개 중 3개 해냄 · 미룸 1 · 보너스 스티커 1": a postponed plan and a bonus sticker are not in the 4. */
export const summarize = (
  dayEntries: ReadonlyArray<Entry>,
  bonus: ReadonlyArray<Entry>,
): DaySummary => {
  const planned = dayEntries.filter(
    (entry) => entry.state !== "postponed" && !checkedIntoDay(entry),
  );
  return {
    total: planned.length,
    done: planned.filter((entry) => entry.state === "done").length,
    postponed: dayEntries.filter((entry) => entry.state === "postponed").length,
    bonus: bonus.length,
  };
};
