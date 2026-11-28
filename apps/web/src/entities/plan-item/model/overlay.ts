/**
 * What the screen shows is the server's answer with the writes that have not gone yet applied on top, by the same
 * rules in the same order (the rules are `@nabom/domain`'s: `doneOnOf`, `expandRrule`; a chain is given back whole).
 * A write the server refuses leaves the outbox and the view returns to the server's answer; a closed app draws its
 * waiting writes again from the outbox.
 */
import {
  actualOf,
  doneOnOf,
  expandRrule,
  lastDayOf,
  parentKey,
  parentOfKey,
  spanDays,
  type ItemParent,
  type KeptWhen,
  type PlaceChange,
  type When,
} from "@nabom/domain";
import type { OutboxRow } from "~/shared/outbox/index.ts";
import type { Occurrence, PlanItem, PlanSeries, Placement } from "~/shared/api/index.ts";
import { addDays, type LocalDate } from "~/shared/lib/dates.ts";
import type { Snapshot } from "./snapshot.ts";

export interface OverlayContext {
  readonly today: LocalDate;
  /** The stretch the snapshot covers, to expand a new rule inside it. */
  readonly from: LocalDate;
  readonly to: LocalDate;
}

type Input = Record<string, unknown>;

const str = (input: Input, key: string): string => String(input[key]);
const placementOf = (input: Input, key: string): Placement => input[key] as Placement;

const withoutChainAfter = (items: ReadonlyArray<PlanItem>, id: string): ReadonlyArray<PlanItem> => {
  let result = items;
  let current: string | undefined = id;
  while (current !== undefined) {
    const next: PlanItem | undefined = result.find((item) => item.movedFrom?.id === current);
    result = result.filter((item) => item !== next);
    current = next?.id;
  }
  return result;
};

/** Where a chain began: an item's id, or `<seriesId>/<day>` when it began on an occurrence of a repeat. */
const chainRootOf = (items: ReadonlyArray<PlanItem>, id: string): string => {
  let current = id;
  for (;;) {
    const from = items.find((item) => item.id === current)?.movedFrom?.id;
    if (from === undefined) return current;
    current = from;
  }
};

/** The plan a write is about: the one in the snapshot, else the one the screen knew when it was pressed. */
const originOf = (
  items: ReadonlyArray<PlanItem>,
  id: string,
  input: Input,
): PlanItem | undefined => {
  const seen = input["seen"] as PlanItem | undefined;
  return items.find((item) => item.id === id) ?? (seen?.id === id ? seen : undefined);
};

/**
 * The rows with the to-do the screen pressed a write on, when the read lacks it (a to-do with no day is in no plan's group
 * and a to-do of a group is not on the list of those that hang on nothing): it is drawn where the write puts it.
 */
const withSeen = (
  items: ReadonlyArray<PlanItem>,
  id: string,
  input: Input,
): ReadonlyArray<PlanItem> => {
  const seen = input["seen"] as PlanItem | undefined;
  return seen?.id === id &&
    seen.placement.kind === "someday" &&
    !items.some((item) => item.id === id)
    ? [...items, seen]
    : items;
};

/** The key a plan is the parent of to-dos by: the first plan of its chain (`<seriesId>/<day>` when it began on a repeat's day). */
const keyOf = (items: ReadonlyArray<PlanItem>, id: string): string =>
  items.find((item) => item.id === id)?.chainRoot ?? id;

/** The parent as the rows keep it: a request may name any plan of the chain, the first of it is kept. */
const keptParent = (items: ReadonlyArray<PlanItem>, wanted: ItemParent): ItemParent =>
  wanted.kind === "item" ? parentOfKey(keyOf(items, wanted.id)) : wanted;

/** The to-dos that hung on a plan let go of it: they stay where they are. */
const detachedFrom = (items: ReadonlyArray<PlanItem>, key: string): ReadonlyArray<PlanItem> =>
  items.map((item) =>
    item.parent !== undefined && parentKey(item.parent) === key ? without(item, "parent") : item,
  );

/** A place as the rule writes it: its text trimmed, none when nothing is left. */
const writtenPlace = (place: PlaceChange | undefined): PlanItem["place"] => {
  if (place === undefined) return undefined;
  const text = place.text.trim();
  return text === ""
    ? undefined
    : { text, ...(place.region === undefined ? {} : { region: place.region }) };
};

/** The place and the outdoor mark after a change: none given keeps them, an empty text and `false` take them off. */
const placeAndOutdoor = (
  was: Pick<PlanItem, "place" | "outdoor">,
  input: Input,
): Pick<PlanItem, "place" | "outdoor"> => {
  const place =
    input["place"] === undefined ? was.place : writtenPlace(input["place"] as PlaceChange);
  const outdoor =
    input["outdoor"] === undefined ? was.outdoor : input["outdoor"] === true ? true : undefined;
  return {
    ...(place === undefined ? {} : { place }),
    ...(outdoor === undefined ? {} : { outdoor }),
  };
};

const patchItem = (
  items: ReadonlyArray<PlanItem>,
  id: string,
  patch: (item: PlanItem) => PlanItem,
): ReadonlyArray<PlanItem> => items.map((item) => (item.id === id ? patch(item) : item));

const without = <K extends keyof PlanItem>(item: PlanItem, key: K): PlanItem => {
  const { [key]: _removed, ...rest } = item;
  return rest as PlanItem;
};

const dateOf = (placement: Placement): LocalDate | undefined =>
  placement.kind === "date" ? placement.on : undefined;

/** What a plan keeps of a `when` it is given: all day keeps nothing. */
const keptOf = (when: When | undefined): KeptWhen | undefined =>
  when === undefined || when.kind === "allDay" ? undefined : when;

/** What a plan keeps of its time when it goes to another day: a time stays, a plan over several days keeps its length. */
const movedWhen = (item: PlanItem, to: Placement): KeptWhen | undefined => {
  const on = dateOf(item.placement);
  const toOn = dateOf(to);
  if (item.when?.kind === "span" && on !== undefined && toOn !== undefined)
    return { kind: "span", to: addDays(toOn, spanDays(on, item.when.to)) };
  return item.when?.kind === "timed" ? item.when : undefined;
};

const patchOccurrence = (
  occurrences: ReadonlyArray<Occurrence>,
  seriesId: string,
  date: LocalDate,
  patch: (occurrence: Occurrence) => Occurrence | undefined,
): ReadonlyArray<Occurrence> =>
  occurrences.flatMap((occurrence) =>
    occurrence.seriesId === seriesId && occurrence.originalDate === date
      ? (patch(occurrence) ?? [])
      : [occurrence],
  );

/**
 * A plan with a change applied, as the rule applies it: the words, the category, the note (`""` takes it off), the time
 * (all day takes it off), and a day, which leaves no trace. A plan over several days put on another day keeps its length.
 */
const changed = (item: PlanItem, input: Input): PlanItem => {
  const placement =
    input["placement"] === undefined ? item.placement : placementOf(input, "placement");
  const wanted = input["when"] as When | undefined;
  const when =
    wanted !== undefined
      ? keptOf(wanted)
      : dateOf(placement) !== dateOf(item.placement)
        ? movedWhen(item, placement)
        : item.when;
  const memo = typeof input["memo"] === "string" ? input["memo"] : item.memo;
  const { when: _when, memo: _memo, place: _place, outdoor: _outdoor, ...rest } = item;
  return {
    ...rest,
    ...placeAndOutdoor(item, input),
    ...(typeof input["title"] === "string" ? { title: input["title"] } : {}),
    ...(typeof input["category"] === "string"
      ? { category: input["category"] as PlanItem["category"] }
      : {}),
    placement,
    ...(when === undefined ? {} : { when }),
    ...(memo === undefined || memo === "" ? {} : { memo }),
  };
};

/**
 * A to-do with no day, checked: it is put on today and done there as the plan `newId` (a bonus that was never in the
 * day's plan, an acorn), and the to-do it was keeps its trace. A to-do that was moved on already, or an id that is
 * already there, changes nothing.
 */
const doneToday = (snapshot: Snapshot, origin: PlanItem, input: Input): Snapshot => {
  const newId = input["newId"];
  const today = str(input, "today");
  if (typeof newId !== "string" || origin.movedTo !== undefined) return snapshot;
  if (snapshot.items.some((item) => item.id === newId)) return snapshot;
  const to: Placement = { kind: "date", on: today };
  const made: PlanItem = {
    id: newId,
    title: origin.title,
    category: origin.category,
    placement: to,
    ...(origin.memo === undefined ? {} : { memo: origin.memo }),
    ...placeAndOutdoor(origin, {}),
    ...(origin.parent === undefined ? {} : { parent: origin.parent }),
    outcome: "done",
    doneOn: today,
    early: true,
    movedFrom: { id: origin.id },
    chainRoot: origin.chainRoot ?? origin.id,
  };
  return {
    ...snapshot,
    items: [...patchItem(snapshot.items, origin.id, (item) => ({ ...item, movedTo: to })), made],
  };
};

const applyOne = (snapshot: Snapshot, row: OutboxRow, context: OverlayContext): Snapshot => {
  const input = row.input as Input;
  const { items, occurrences, series } = snapshot;
  switch (row.operation) {
    case "plan-items.create": {
      // the server's answer may already hold it (a write sent and read back): one id, one row
      if (items.some((item) => item.id === str(input, "id"))) return snapshot;
      const placement = placementOf(input, "placement");
      const when = keptOf(input["when"] as When | undefined);
      const memo =
        typeof input["memo"] === "string" && input["memo"] !== "" ? input["memo"] : undefined;
      const parent =
        input["parent"] === undefined
          ? undefined
          : keptParent(items, input["parent"] as ItemParent);
      return {
        ...snapshot,
        items: [
          ...items,
          {
            id: str(input, "id"),
            title: str(input, "title"),
            category: (input["category"] ?? "todo") as PlanItem["category"],
            placement,
            ...(when === undefined || placement.kind !== "date" ? {} : { when }),
            ...(memo === undefined ? {} : { memo }),
            ...placeAndOutdoor({}, input),
            ...(parent === undefined ? {} : { parent }),
            outcome: "open",
            ...(placement.kind === "date" ? { chainRootOn: placement.on } : {}),
          },
        ],
      };
    }
    case "plan-items.update":
      return {
        ...snapshot,
        items: patchItem(items, str(input, "id"), (item) => changed(item, input)),
      };
    case "plan-items.delete": {
      // the to-dos that hung on it stay, let go of it
      const gone = items.find((item) => item.id === str(input, "id"));
      const left = items.filter((item) => item !== gone);
      return {
        ...snapshot,
        items: gone === undefined ? left : detachedFrom(left, gone.chainRoot ?? gone.id),
      };
    }
    case "plan-items.complete": {
      const today = str(input, "today");
      const origin = originOf(items, str(input, "id"), input);
      // a to-do with no day is put on today and done there, in one write, as the plan that is made with `newId`: a bonus
      if (origin?.placement.kind === "someday") return doneToday(snapshot, origin, input);
      return {
        ...snapshot,
        items: patchItem(items, str(input, "id"), (item) => {
          // a plan over several days is planned on its last; a moved one is done where it went
          const planned = lastDayOf(item);
          if (item.outcome === "done" || planned === undefined || item.movedTo !== undefined)
            return item;
          const doneOn = doneOnOf(planned, today);
          const actual = actualOf(item.when);
          return {
            ...item,
            outcome: "done",
            doneOn,
            ...(actual === undefined ? {} : { actual }),
            ...(planned > doneOn ? { early: true } : {}),
          };
        }),
      };
    }
    case "plan-items.reopen":
      return {
        ...snapshot,
        items: patchItem(items, str(input, "id"), (item) =>
          without(without(without({ ...item, outcome: "open" }, "doneOn"), "early"), "actual"),
        ),
      };
    case "plan-items.record-time":
      return {
        ...snapshot,
        items: patchItem(items, str(input, "id"), (item) => {
          // the time a plan really took is written for a plan at a time that is done, inside its day
          if (item.when?.kind !== "timed" || item.outcome !== "done" || item.doneOn === undefined)
            return item;
          const [start, end] = [str(input, "start"), str(input, "end")];
          return end <= start ? item : { ...item, actual: { start, end } };
        }),
      };
    case "plan-items.attach": {
      const id = str(input, "id");
      const parent = keptParent(items, input["parent"] as ItemParent);
      return {
        ...snapshot,
        items: patchItem(withSeen(items, id, input), id, (item) =>
          item.movedTo === undefined ? { ...item, parent } : item,
        ),
      };
    }
    case "plan-items.detach":
      return {
        ...snapshot,
        items: patchItem(withSeen(items, str(input, "id"), input), str(input, "id"), (item) =>
          without(item, "parent"),
        ),
      };
    case "plan-items.move": {
      const id = str(input, "id");
      const origin = originOf(items, id, input);
      if (origin === undefined) return snapshot;
      const to = placementOf(input, "to");
      const on = dateOf(origin.placement);
      // the time the person gave on that day, else what the plan keeps of its own
      const when = (input["when"] as KeptWhen | undefined) ?? movedWhen(origin, to);
      const next: PlanItem = {
        id: str(input, "newId"),
        title: origin.title,
        category: origin.category,
        placement: to,
        ...(when === undefined ? {} : { when }),
        ...(origin.memo === undefined ? {} : { memo: origin.memo }),
        ...placeAndOutdoor(origin, {}),
        ...(origin.parent === undefined ? {} : { parent: origin.parent }),
        outcome: "open",
        movedFrom: { id, ...(on === undefined ? {} : { on }) },
        chainRoot: origin.chainRoot ?? origin.id,
        ...(origin.chainRootOn === undefined ? {} : { chainRootOn: origin.chainRootOn }),
      };
      const moved = patchItem(items, id, (item) => ({ ...item, movedTo: to }));
      return {
        ...snapshot,
        items: items.some((item) => item.id === next.id) ? moved : [...moved, next],
      };
    }
    case "plan-items.revert-move": {
      // the whole chain goes back, whichever of its items was named
      const root = chainRootOf(items, str(input, "id"));
      const [seriesId, date] = root.split("/");
      return {
        ...snapshot,
        items: patchItem(withoutChainAfter(items, root), root, (item) => without(item, "movedTo")),
        occurrences:
          seriesId === undefined || date === undefined
            ? occurrences
            : patchOccurrence(occurrences, seriesId, date, ({ movedTo: _m, ...rest }) => rest),
      };
    }
    case "plan-items.repeat": {
      // a plan on one day, with no mark of a postponement, becomes the first occurrence of a repeat, as the rule decides it
      const id = str(input, "id");
      const origin = items.find((item) => item.id === id);
      if (
        origin === undefined ||
        origin.placement.kind !== "date" ||
        origin.movedTo !== undefined ||
        origin.movedFrom !== undefined ||
        origin.when?.kind === "span" ||
        series.some((each) => each.id === str(input, "seriesId"))
      )
        return snapshot;
      const on = origin.placement.on;
      const when = origin.when?.kind === "timed" ? origin.when : undefined;
      const made: PlanSeries = {
        id: str(input, "seriesId"),
        title: origin.title,
        category: origin.category,
        rrule: input["rrule"] as PlanSeries["rrule"],
        start: on,
        ...(when === undefined ? {} : { when }),
        ...(origin.memo === undefined ? {} : { memo: origin.memo }),
        ...placeAndOutdoor(origin, {}),
      };
      const days = expandRrule(made.rrule, made.start, context.from, context.to).filter(
        (date) =>
          !occurrences.some((each) => each.seriesId === made.id && each.originalDate === date),
      );
      const doneOn = origin.doneOn ?? on;
      const first = (date: LocalDate): Occurrence => ({
        seriesId: made.id,
        originalDate: date,
        title: made.title,
        category: made.category,
        rrule: made.rrule,
        ...(made.when === undefined ? {} : { when: made.when }),
        ...(made.memo === undefined ? {} : { memo: made.memo }),
        ...placeAndOutdoor(made, {}),
        // what was done stays done, on the first occurrence, the day the plan is
        ...(origin.outcome === "done" && date === on
          ? {
              outcome: "done" as const,
              doneOn,
              ...(on > doneOn ? { early: true as const } : {}),
            }
          : { outcome: "open" as const }),
      });
      return {
        ...snapshot,
        // the to-dos that hung on the plan are let go: a repeat has to-dos on its days, not as a whole
        items: detachedFrom(
          items.filter((item) => item !== origin),
          origin.chainRoot ?? origin.id,
        ),
        series: [...series, made],
        occurrences: [...occurrences, ...days.map(first)],
      };
    }
    case "plan-series.create": {
      const when = keptOf(input["when"] as When | undefined);
      const memo =
        typeof input["memo"] === "string" && input["memo"] !== "" ? input["memo"] : undefined;
      const created: PlanSeries = {
        id: str(input, "id"),
        title: str(input, "title"),
        category: (input["category"] ?? "todo") as PlanSeries["category"],
        rrule: input["rrule"] as PlanSeries["rrule"],
        start: str(input, "start"),
        ...(when?.kind === "timed" ? { when } : {}),
        ...(memo === undefined ? {} : { memo }),
        ...placeAndOutdoor({}, input),
      };
      const made = expandRrule(created.rrule, created.start, context.from, context.to)
        .filter(
          (date) =>
            !occurrences.some((each) => each.seriesId === created.id && each.originalDate === date),
        )
        .map((date): Occurrence => ({
          seriesId: created.id,
          originalDate: date,
          title: created.title,
          category: created.category,
          rrule: created.rrule,
          ...(created.when === undefined ? {} : { when: created.when }),
          ...(created.memo === undefined ? {} : { memo: created.memo }),
          ...placeAndOutdoor(created, {}),
          outcome: "open",
        }));
      return { ...snapshot, series: [...series, created], occurrences: [...occurrences, ...made] };
    }
    case "plan-series.delete": {
      const id = str(input, "id");
      const ends = addDays(str(input, "today"), -1);
      const stays = (occurrence: Occurrence): boolean =>
        occurrence.seriesId !== id ||
        occurrence.originalDate <= ends ||
        occurrence.outcome === "done" ||
        occurrence.movedTo !== undefined;
      return {
        ...snapshot,
        series: series.map((entry) => (entry.id === id ? { ...entry, until: ends } : entry)),
        occurrences: occurrences.filter(stays),
        // the to-dos that hung on a day the repeat no longer makes stay, let go
        items: occurrences
          .filter((occurrence) => !stays(occurrence))
          .reduce(
            (left, gone) => detachedFrom(left, `${gone.seriesId}/${gone.originalDate}`),
            items,
          ),
      };
    }
    case "occurrences.complete": {
      const today = str(input, "today");
      return {
        ...snapshot,
        occurrences: patchOccurrence(
          occurrences,
          str(input, "seriesId"),
          str(input, "date"),
          (occurrence) => {
            if (occurrence.movedTo !== undefined) return occurrence;
            const doneOn = doneOnOf(occurrence.originalDate, today);
            const actual = actualOf(occurrence.when);
            return {
              ...occurrence,
              outcome: "done",
              doneOn,
              ...(actual === undefined ? {} : { actual }),
              ...(occurrence.originalDate > doneOn ? { early: true } : {}),
            };
          },
        ),
      };
    }
    case "occurrences.reopen":
      return {
        ...snapshot,
        occurrences: patchOccurrence(
          occurrences,
          str(input, "seriesId"),
          str(input, "date"),
          (occurrence) => {
            const { doneOn: _doneOn, early: _early, actual: _actual, ...rest } = occurrence;
            return { ...rest, outcome: "open" };
          },
        ),
      };
    case "occurrences.record-time":
      return {
        ...snapshot,
        occurrences: patchOccurrence(
          occurrences,
          str(input, "seriesId"),
          str(input, "date"),
          (occurrence) => {
            if (occurrence.when === undefined || occurrence.outcome !== "done") return occurrence;
            const [start, end] = [str(input, "start"), str(input, "end")];
            return end <= start ? occurrence : { ...occurrence, actual: { start, end } };
          },
        ),
      };
    case "occurrences.exclude":
      return {
        ...snapshot,
        occurrences: patchOccurrence(
          occurrences,
          str(input, "seriesId"),
          str(input, "date"),
          () => undefined,
        ),
        // the to-dos that hung on that day stay, let go
        items: detachedFrom(items, `${str(input, "seriesId")}/${str(input, "date")}`),
      };
    case "occurrences.move": {
      const seriesId = str(input, "seriesId");
      const date = str(input, "date");
      const origin = occurrences.find(
        (occurrence) => occurrence.seriesId === seriesId && occurrence.originalDate === date,
      );
      if (origin === undefined) return snapshot;
      const to = placementOf(input, "to");
      const next: PlanItem = {
        id: str(input, "newId"),
        title: origin.title,
        category: origin.category,
        placement: to,
        ...(origin.when === undefined ? {} : { when: origin.when }),
        ...(origin.memo === undefined ? {} : { memo: origin.memo }),
        ...placeAndOutdoor(origin, {}),
        outcome: "open",
        movedFrom: { id: `${seriesId}/${date}`, on: date },
        chainRoot: `${seriesId}/${date}`,
        chainRootOn: date,
      };
      const moved = patchOccurrence(occurrences, seriesId, date, (occurrence) => ({
        ...occurrence,
        movedTo: to,
      }));
      return {
        ...snapshot,
        occurrences: moved,
        items: items.some((item) => item.id === next.id) ? items : [...items, next],
      };
    }
    case "occurrences.revert-move": {
      const seriesId = str(input, "seriesId");
      const date = str(input, "date");
      return {
        ...snapshot,
        occurrences: patchOccurrence(
          occurrences,
          seriesId,
          date,
          ({ movedTo: _m, ...rest }) => rest,
        ),
        items: withoutChainAfter(items, `${seriesId}/${date}`),
      };
    }
    default:
      return snapshot;
  }
};

export const applyPending = (
  snapshot: Snapshot,
  rows: ReadonlyArray<OutboxRow>,
  context: OverlayContext,
): Snapshot => rows.reduce((state, row) => applyOne(state, row, context), snapshot);
