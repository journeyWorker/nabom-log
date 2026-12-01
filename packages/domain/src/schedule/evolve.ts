import type { ScheduleEvent } from "./events.ts";
import type { KeptWhen, PlaceChange, When } from "./values.ts";
import { addDaysTo, spanDays } from "../calendar.ts";
import { monthlyRrule } from "./recurrence.ts";
import {
  actualOf,
  faceOf,
  outdoorAfter,
  placeAfter,
  type OverrideState,
  overrideKey,
  type PlanItemState,
  segmentAt,
  type SeriesFace,
  type SeriesState,
  type World,
} from "./state.ts";

const setIn = <V>(map: ReadonlyMap<string, V>, key: string, value: V): ReadonlyMap<string, V> =>
  new Map([...map, [key, value]]);

const without = <V>(map: ReadonlyMap<string, V>, ...keys: ReadonlyArray<string>) =>
  new Map([...map].filter(([key]) => !keys.includes(key)));

const keptOf = (when: When | undefined): KeptWhen | undefined =>
  when === undefined || when.kind === "allDay" ? undefined : when;

/** What a postponed plan keeps of its time: the time itself, and the length of a plan over several days. */
const movedWhen = (item: PlanItemState, to: PlanItemState["placement"]): KeptWhen | undefined =>
  item.when?.kind === "span" && item.placement.kind === "date" && to.kind === "date"
    ? { kind: "span", to: addDaysTo(to.on, spanDays(item.placement.on, item.when.to)) }
    : item.when?.kind === "timed"
      ? item.when
      : undefined;

const dateOf = (placement: PlanItemState["placement"]): { readonly on?: string } =>
  placement.kind === "date" ? { on: placement.on } : {};

/** The override of an occurrence as it is now, or an empty one: an occurrence nobody touched has none stored. */
const overrideOf = (world: World, seriesId: string, originalDate: string): OverrideState =>
  world.overrides.get(overrideKey(seriesId, originalDate)) ?? { seriesId, originalDate };

const withOverride = (world: World, override: OverrideState): World => ({
  ...world,
  overrides: setIn(
    world.overrides,
    overrideKey(override.seriesId, override.originalDate),
    override,
  ),
});

const movedItem = (
  series: SeriesState | undefined,
  face: SeriesFace,
  id: string,
  from: { readonly id: string; readonly on: string },
  to: PlanItemState["placement"],
): PlanItemState | undefined =>
  series === undefined
    ? undefined
    : {
        id,
        title: face.title,
        category: face.category,
        placement: to,
        ...(face.when === undefined ? {} : { when: face.when }),
        ...(face.memo === undefined ? {} : { memo: face.memo }),
        ...(face.place === undefined ? {} : { place: face.place }),
        ...(face.outdoor === undefined ? {} : { outdoor: face.outdoor }),
        outcome: "open",
        movedFrom: from,
        chainRoot: overrideKey(series.id, from.on),
        chainRootOn: from.on,
      };

/** A stretch of a repeat with a change applied: `allDay` takes the time off, `""` the memo. */
const changedFace = (
  face: SeriesFace,
  data: {
    readonly title?: string | undefined;
    readonly category?: SeriesFace["category"] | undefined;
    readonly rrule?: string | undefined;
    readonly when?: { readonly kind: string } | undefined;
    readonly memo?: string | undefined;
    readonly place?: PlaceChange | undefined;
    readonly outdoor?: boolean | undefined;
  },
): SeriesFace => {
  const when =
    data.when === undefined
      ? face.when
      : data.when.kind === "allDay"
        ? undefined
        : (data.when as SeriesFace["when"]);
  const memo = data.memo === undefined ? face.memo : data.memo === "" ? undefined : data.memo;
  const place = placeAfter(face.place, data.place);
  const outdoor = outdoorAfter(face.outdoor, data.outdoor);
  return {
    title: data.title ?? face.title,
    category: data.category ?? face.category,
    rrule: data.rrule ?? face.rrule,
    ...(when === undefined ? {} : { when }),
    ...(memo === undefined ? {} : { memo }),
    ...(place === undefined ? {} : { place }),
    ...(outdoor === undefined ? {} : { outdoor }),
  };
};

/**
 * `evolve(world, event)`: the rows after an event. An event on a row the world does not hold changes nothing: a command
 * loads every row it decides on, so a missing row is one that is not there.
 */
export const evolve = (world: World, event: ScheduleEvent): World => {
  const id = event.subject.id;
  const item = world.items.get(id);
  switch (event.type) {
    case "schedule/ItemAdded":
      return {
        ...world,
        items: setIn(world.items, id, {
          id,
          title: event.data.title,
          category: event.data.category,
          placement: { kind: "date", on: event.data.on },
          ...(event.data.when === undefined ? {} : { when: event.data.when }),
          ...(event.data.memo === undefined ? {} : { memo: event.data.memo }),
          ...(event.data.parent === undefined ? {} : { parent: event.data.parent }),
          ...(event.data.place === undefined ? {} : { place: event.data.place }),
          ...(event.data.outdoor === undefined ? {} : { outdoor: event.data.outdoor }),
          outcome: "open",
          chainRoot: id,
          chainRootOn: event.data.on,
        }),
      };
    case "schedule/SomedayAdded":
      return {
        ...world,
        items: setIn(world.items, id, {
          id,
          title: event.data.title,
          category: event.data.category,
          placement: { kind: "someday" },
          ...(event.data.memo === undefined ? {} : { memo: event.data.memo }),
          ...(event.data.parent === undefined ? {} : { parent: event.data.parent }),
          ...(event.data.place === undefined ? {} : { place: event.data.place }),
          ...(event.data.outdoor === undefined ? {} : { outdoor: event.data.outdoor }),
          outcome: "open",
          chainRoot: id,
        }),
      };
    case "schedule/ItemRevised": {
      if (item === undefined) return world;
      const { when: _w, memo: _m, place: _p, outdoor: _o, ...kept } = item;
      const when = event.data.when === undefined ? item.when : keptOf(event.data.when);
      const memo =
        event.data.memo === undefined
          ? item.memo
          : event.data.memo === ""
            ? undefined
            : event.data.memo;
      const place = placeAfter(item.place, event.data.place);
      const outdoor = outdoorAfter(item.outdoor, event.data.outdoor);
      return {
        ...world,
        items: setIn(world.items, id, {
          ...kept,
          ...(place === undefined ? {} : { place }),
          ...(outdoor === undefined ? {} : { outdoor }),
          ...(event.data.title === undefined ? {} : { title: event.data.title }),
          ...(event.data.category === undefined ? {} : { category: event.data.category }),
          ...(event.data.newOn === undefined
            ? {}
            : { placement: { kind: "date" as const, on: event.data.newOn } }),
          ...(when === undefined ? {} : { when }),
          ...(memo === undefined ? {} : { memo }),
        }),
      };
    }
    case "schedule/ItemTimeRecorded":
      return item === undefined
        ? world
        : {
            ...world,
            items: setIn(world.items, id, {
              ...item,
              actual: { start: event.data.start, end: event.data.end },
            }),
          };
    case "schedule/OccurrenceTimeRecorded":
      return withOverride(world, {
        ...overrideOf(world, id, event.data.originalDate),
        actual: { start: event.data.start, end: event.data.end },
      });
    case "schedule/ItemAttached":
      return item === undefined
        ? world
        : { ...world, items: setIn(world.items, id, { ...item, parent: event.data.parent }) };
    case "schedule/ItemDetached": {
      if (item === undefined) return world;
      const { parent: _gone, ...free } = item;
      return { ...world, items: setIn(world.items, id, free) };
    }
    case "schedule/ItemDone": {
      if (item === undefined) return world;
      const actual = actualOf(item.when);
      return {
        ...world,
        items: setIn(world.items, id, {
          ...item,
          outcome: "done",
          ...(event.data.doneOn === undefined ? {} : { doneOn: event.data.doneOn }),
          ...(event.data.tickedOn === undefined ? {} : { somedayDoneOn: event.data.tickedOn }),
          ...(actual === undefined ? {} : { actual }),
          ...(event.data.bonus === true ? { bonus: true as const } : {}),
        }),
      };
    }
    case "schedule/ItemReopened": {
      if (item === undefined) return world;
      const {
        doneOn: _gone,
        somedayDoneOn: _ticked,
        bonus: _bonus,
        actual: _actual,
        ...open
      } = item;
      return { ...world, items: setIn(world.items, id, { ...open, outcome: "open" }) };
    }
    case "schedule/ItemDiscarded":
      return { ...world, items: without(world.items, id) };
    case "schedule/ItemMoved": {
      if (item === undefined) return world;
      const movedKeeps = event.data.toWhen ?? movedWhen(item, event.data.to);
      const made: PlanItemState = {
        id: event.data.newId,
        title: item.title,
        category: item.category,
        placement: event.data.to,
        ...(movedKeeps === undefined ? {} : { when: movedKeeps }),
        ...(item.memo === undefined ? {} : { memo: item.memo }),
        ...(item.parent === undefined ? {} : { parent: item.parent }),
        ...(item.place === undefined ? {} : { place: item.place }),
        ...(item.outdoor === undefined ? {} : { outdoor: item.outdoor }),
        outcome: "open",
        movedFrom: { id, ...dateOf(event.data.from) },
        chainRoot: item.chainRoot,
        ...(item.chainRootOn === undefined ? {} : { chainRootOn: item.chainRootOn }),
      };
      return {
        ...world,
        items: setIn(setIn(world.items, id, { ...item, movedTo: event.data.to }), made.id, made),
      };
    }
    case "schedule/MoveChainReverted": {
      const removed = event.data.removed.map((gone) => gone.id);
      const items = without(world.items, ...removed);
      const root = items.get(event.data.root);
      const override = world.overrides.get(event.data.root);
      if (root !== undefined) {
        const { movedTo: _moved, ...rest } = root;
        return { ...world, items: setIn(items, root.id, rest) };
      }
      if (override !== undefined) {
        const { movedTo: _moved, movedItemId: _item, ...rest } = override;
        return withOverride({ ...world, items }, rest);
      }
      return { ...world, items };
    }
    case "schedule/SeriesStarted": {
      const data = event.data;
      return {
        ...world,
        series: setIn(world.series, id, {
          id,
          title: data.title,
          category: data.category,
          rrule: "rrule" in data ? data.rrule : monthlyRrule(data.rule.byMonthDay),
          start: data.start,
          ...("when" in data && data.when !== undefined ? { when: data.when } : {}),
          ...("memo" in data && data.memo !== undefined ? { memo: data.memo } : {}),
          ...("place" in data && data.place !== undefined ? { place: data.place } : {}),
          ...("outdoor" in data && data.outdoor !== undefined ? { outdoor: data.outdoor } : {}),
        }),
      };
    }
    case "schedule/SeriesRevised": {
      const series = world.series.get(id);
      if (series === undefined) return world;
      const {
        later,
        title: _t,
        category: _c,
        rrule: _r,
        when: _w,
        memo: _m,
        place: _p,
        outdoor: _o,
        ...rest
      } = series;
      if (event.data.scope === "all")
        return {
          ...world,
          series: setIn(world.series, id, {
            ...rest,
            ...changedFace(segmentAt(series, series.start), event.data),
          }),
        };
      const from = event.data.from;
      if (from === undefined) return world;
      const { from: _from, ...face } = segmentAt(series, from);
      const next = { from, ...changedFace(face, event.data) };
      return {
        ...world,
        series: setIn(world.series, id, {
          ...series,
          later: [...(later ?? []).filter((each) => each.from < from), next],
        }),
      };
    }
    case "schedule/OccurrenceRevised": {
      const { originalDate, ...changes } = event.data;
      return withOverride(world, { ...overrideOf(world, id, originalDate), ...changes });
    }
    case "schedule/SeriesEnded": {
      const series = world.series.get(id);
      return series === undefined
        ? world
        : { ...world, series: setIn(world.series, id, { ...series, until: event.data.until }) };
    }
    case "schedule/OccurrenceDone": {
      const was = overrideOf(world, id, event.data.originalDate);
      const series = world.series.get(id);
      const actual =
        series === undefined
          ? undefined
          : actualOf(faceOf(series, event.data.originalDate, was).when);
      return withOverride(world, {
        ...was,
        outcome: "done",
        doneOn: event.data.doneOn,
        ...(actual === undefined ? {} : { actual }),
      });
    }
    case "schedule/OccurrenceReopened": {
      const {
        outcome: _o,
        doneOn: _d,
        actual: _a,
        ...rest
      } = overrideOf(world, id, event.data.originalDate);
      return withOverride(world, rest);
    }
    case "schedule/OccurrenceExcluded":
      return withOverride(world, {
        ...overrideOf(world, id, event.data.originalDate),
        excluded: true,
      });
    case "schedule/OccurrenceMoved": {
      const series = world.series.get(id);
      const made = movedItem(
        series,
        series === undefined
          ? { title: "", category: "todo", rrule: "" }
          : faceOf(
              series,
              event.data.originalDate,
              world.overrides.get(overrideKey(id, event.data.originalDate)),
            ),
        event.data.newId,
        { id: overrideKey(id, event.data.originalDate), on: event.data.originalDate },
        event.data.to,
      );
      if (made === undefined) return world;
      const moved = withOverride(world, {
        ...overrideOf(world, id, event.data.originalDate),
        movedTo: event.data.to,
        movedItemId: made.id,
      });
      return { ...moved, items: setIn(moved.items, made.id, made) };
    }
    case "schedule/ListReordered":
      return { ...world, orders: setIn(world.orders, id, event.data.order) };
  }
};
