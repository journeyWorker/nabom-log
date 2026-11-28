import { compareDays, previousDay } from "../calendar.ts";
import { accepted, type Decision, keptOf, refused, seriesRef, whenRefusal } from "./decision.ts";
import type { ScheduleEvent } from "./events.ts";
import { hasOccurrence } from "./occurrence-rules.ts";
import { detachAll, detachOrphans } from "./parents.ts";
import { outdoorChange, placeChange, writtenPlace } from "./place-rules.ts";
import { canonicalRrule, parseRrule } from "./recurrence.ts";
import {
  faceOf,
  overrideKey,
  segmentAt,
  type SeriesFace,
  type SeriesState,
  type World,
} from "./state.ts";
import type { Category, DayTime, PlaceChange, Timed } from "./values.ts";
import { Result } from "effect";

/** The commands on a repeat, on one of its occurrences' words, and the one that makes a plan repeat. */
export type SeriesCommand =
  | {
      readonly kind: "start-series";
      readonly id: string;
      readonly title: string;
      readonly category: Category;
      readonly rrule: string;
      readonly start: string;
      readonly when?: DayTime;
      readonly memo?: string;
      readonly place?: PlaceChange;
      readonly outdoor?: boolean;
    }
  | {
      readonly kind: "revise-series";
      readonly id: string;
      /** `all`: every occurrence, the past ones' records stay. `following`: `from` and the ones after it. */
      readonly scope: "all" | "following";
      readonly from?: string;
      readonly title?: string;
      readonly category?: Category;
      readonly rrule?: string;
      readonly when?: DayTime;
      /** `""` takes the memo off. */
      readonly memo?: string;
      /** Text of no characters takes the place off. */
      readonly place?: PlaceChange;
      readonly outdoor?: boolean;
    }
  | {
      readonly kind: "end-series";
      readonly id: string;
      readonly today: string;
      /** `following` (the default) ends it before `from`, which is today when it is not given; `all` ends it before it began. */
      readonly scope?: "all" | "following";
      readonly from?: string;
    }
  | {
      /** A plan on one day that has none of the marks of a postponement becomes the first occurrence of a repeat. */
      readonly kind: "repeat-item";
      readonly id: string;
      readonly seriesId: string;
      readonly rrule: string;
    }
  | {
      readonly kind: "occurrence-revise";
      readonly seriesId: string;
      readonly date: string;
      readonly title?: string;
      readonly category?: Category;
      readonly when?: DayTime;
      readonly memo?: string;
      readonly place?: PlaceChange;
      readonly outdoor?: boolean;
    };

const timedOf = (when: DayTime | undefined): typeof Timed.Type | undefined => {
  const kept = keptOf(when);
  return kept?.kind === "timed" ? kept : undefined;
};

const sameTime = (a: typeof Timed.Type | undefined, b: typeof Timed.Type | undefined): boolean =>
  a === undefined || b === undefined ? a === b : a.start === b.start && a.end === b.end;

/** The rule in its one order, with the day its end names (a rule that ends before the day it starts on is refused). */
const ruleOf = (text: string, start: string): Result.Result<string, "bad-rule" | "bad-until"> => {
  const parsed = parseRrule(text);
  if (Result.isFailure(parsed)) return Result.fail("bad-rule");
  if (parsed.success.until !== undefined && compareDays(parsed.success.until, start) < 0)
    return Result.fail("bad-until");
  return Result.mapError(canonicalRrule(text), () => "bad-rule" as const);
};

/** What a command really changes in a stretch: each field only when it differs from what the stretch has. */
interface Diff {
  readonly title: string | undefined;
  readonly category: Category | undefined;
  readonly rrule: string | undefined;
  readonly when: DayTime | undefined;
  readonly memo: string | undefined;
  readonly place: PlaceChange | undefined;
  readonly outdoor: boolean | undefined;
}

const changed = (
  face: SeriesFace,
  command: {
    readonly title?: string | undefined;
    readonly category?: Category | undefined;
    readonly rrule?: string | undefined;
    readonly when?: DayTime | undefined;
    readonly memo?: string | undefined;
    readonly place?: PlaceChange | undefined;
    readonly outdoor?: boolean | undefined;
  },
): Diff => {
  const title = command.title?.trim();
  return {
    title: title !== undefined && title !== face.title ? title : undefined,
    category:
      command.category !== undefined && command.category !== face.category
        ? command.category
        : undefined,
    rrule: command.rrule !== undefined && command.rrule !== face.rrule ? command.rrule : undefined,
    when:
      command.when !== undefined && !sameTime(timedOf(command.when), face.when)
        ? command.when
        : undefined,
    memo:
      command.memo !== undefined && command.memo !== (face.memo ?? "") ? command.memo : undefined,
    place: placeChange(face.place, command.place),
    outdoor: outdoorChange(face.outdoor, command.outdoor),
  };
};

const nothing = (command: {
  readonly title?: unknown;
  readonly category?: unknown;
  readonly rrule?: unknown;
  readonly when?: unknown;
  readonly memo?: unknown;
  readonly place?: unknown;
  readonly outdoor?: unknown;
}): boolean =>
  command.title === undefined &&
  command.category === undefined &&
  command.rrule === undefined &&
  command.when === undefined &&
  command.memo === undefined &&
  command.place === undefined &&
  command.outdoor === undefined;

const fields = (diff: Diff) => ({
  ...(diff.title === undefined ? {} : { title: diff.title }),
  ...(diff.category === undefined ? {} : { category: diff.category }),
  ...(diff.rrule === undefined ? {} : { rrule: diff.rrule }),
  ...(diff.when === undefined ? {} : { when: diff.when }),
  ...(diff.memo === undefined ? {} : { memo: diff.memo }),
  ...(diff.place === undefined ? {} : { place: diff.place }),
  ...(diff.outdoor === undefined ? {} : { outdoor: diff.outdoor }),
});

const occurrenceExists = (world: World, series: SeriesState, date: string): boolean => {
  const override = world.overrides.get(overrideKey(series.id, date));
  return hasOccurrence(series, date, override) && override?.excluded !== true;
};

const reviseSeries = (
  world: World,
  command: Extract<SeriesCommand, { kind: "revise-series" }>,
): Decision => {
  const series = world.series.get(command.id);
  if (series === undefined) return refused("series-missing");
  if (nothing(command)) return refused("nothing-to-change");
  if (command.title !== undefined && command.title.trim() === "") return refused("blank-title");
  if (command.scope === "following" && command.from === undefined) return refused("bad-scope");
  const following =
    command.scope === "following" && command.from !== undefined && command.from > series.start;
  const from = following ? (command.from ?? series.start) : series.start;
  if (following && !occurrenceExists(world, series, from)) return refused("series-missing");
  const face = segmentAt(series, from);
  const wantedRule = command.rrule === undefined ? undefined : ruleOf(command.rrule, from);
  if (wantedRule !== undefined && Result.isFailure(wantedRule)) return refused(wantedRule.failure);
  const bad = whenRefusal(from, command.when);
  if (bad !== undefined) return refused(bad);
  const diff = changed(face, {
    title: command.title,
    category: command.category,
    rrule: wantedRule?.success,
    when: command.when,
    memo: command.memo,
    place: command.place,
    outdoor: command.outdoor,
  });
  // a stretch that follows changes nothing, but everything after it goes: "all" collapses the stretches too
  if (nothing(fields(diff)) && !(command.scope === "all" && series.later !== undefined))
    return accepted();
  const revised: ScheduleEvent = {
    type: "schedule/SeriesRevised",
    subject: seriesRef(command.id),
    occurredAt: from,
    data: {
      scope: following ? "following" : "all",
      ...(following ? { from } : {}),
      ...fields(diff),
    },
  };
  // the to-dos that hung on a day the new rule no longer makes are let go
  return accepted(revised, ...detachOrphans(world, command.id, [revised]));
};

const repeatItem = (
  world: World,
  command: Extract<SeriesCommand, { kind: "repeat-item" }>,
): Decision => {
  const current = world.items.get(command.id);
  if (current === undefined) return refused("missing");
  if (world.series.has(command.seriesId)) return refused("series-exists");
  if (current.placement.kind !== "date") return refused("someday-when");
  if (current.movedTo !== undefined || current.movedFrom !== undefined) return refused("moved");
  if (current.when?.kind === "span") return refused("repeat-span");
  const { on } = current.placement;
  const made = ruleOf(command.rrule, on);
  if (Result.isFailure(made)) return refused(made.failure);
  const rrule = made.success;
  const when = current.when?.kind === "timed" ? current.when : undefined;
  const events: Array<ScheduleEvent> = [
    {
      type: "schedule/ItemDiscarded",
      subject: { kind: "plan-item", id: command.id },
      occurredAt: on,
      data: { on },
    },
    {
      type: "schedule/SeriesStarted",
      subject: seriesRef(command.seriesId),
      occurredAt: on,
      data: {
        title: current.title,
        category: current.category,
        rrule,
        start: on,
        ...(when === undefined ? {} : { when }),
        ...(current.memo === undefined ? {} : { memo: current.memo }),
        ...(current.place === undefined ? {} : { place: current.place }),
        ...(current.outdoor === undefined ? {} : { outdoor: current.outdoor }),
      },
    },
  ];
  // the to-dos that hung on the plan are let go: a repeat has to-dos on its days, not as a whole
  events.push(...detachAll(world, current.chainRoot));
  // what was done stays done: on the first occurrence, the day the plan is
  if (current.outcome === "done")
    events.push({
      type: "schedule/OccurrenceDone",
      subject: seriesRef(command.seriesId),
      occurredAt: current.doneOn ?? on,
      data: { originalDate: on, doneOn: current.doneOn ?? on },
    });
  return accepted(...events);
};

const reviseOccurrence = (
  world: World,
  command: Extract<SeriesCommand, { kind: "occurrence-revise" }>,
): Decision => {
  const series = world.series.get(command.seriesId);
  if (series === undefined || !occurrenceExists(world, series, command.date))
    return refused("series-missing");
  if (nothing(command)) return refused("nothing-to-change");
  if (command.title !== undefined && command.title.trim() === "") return refused("blank-title");
  const override = world.overrides.get(overrideKey(series.id, command.date));
  if (override?.movedTo !== undefined) return refused("moved");
  const bad = whenRefusal(command.date, command.when);
  if (bad !== undefined) return refused(bad);
  const diff = changed(faceOf(series, command.date, override), command);
  if (nothing(fields(diff))) return accepted();
  const { rrule: _none, ...own } = fields(diff);
  return accepted({
    type: "schedule/OccurrenceRevised",
    subject: seriesRef(series.id),
    occurredAt: command.date,
    data: { originalDate: command.date, ...own },
  });
};

/** `decide` for the commands on repeats. */
export const decideSeries = (world: World, command: SeriesCommand): Decision => {
  switch (command.kind) {
    case "start-series": {
      if (world.series.has(command.id)) return refused("series-exists");
      const title = command.title.trim();
      if (title === "") return refused("blank-title");
      const made = ruleOf(command.rrule, command.start);
      if (Result.isFailure(made)) return refused(made.failure);
      const rrule = made.success;
      const bad = whenRefusal(command.start, command.when);
      if (bad !== undefined) return refused(bad);
      const when = timedOf(command.when);
      const place = writtenPlace(command.place);
      return accepted({
        type: "schedule/SeriesStarted",
        subject: seriesRef(command.id),
        occurredAt: command.start,
        data: {
          title,
          category: command.category,
          rrule,
          start: command.start,
          ...(when === undefined ? {} : { when }),
          ...(command.memo === undefined || command.memo === "" ? {} : { memo: command.memo }),
          ...(place === undefined ? {} : { place }),
          ...(command.outdoor === true ? { outdoor: true as const } : {}),
        },
      });
    }
    case "revise-series":
      return reviseSeries(world, command);
    case "end-series": {
      const series = world.series.get(command.id);
      if (series === undefined) return refused("series-missing");
      const until =
        command.scope === "all"
          ? previousDay(series.start)
          : previousDay(command.from ?? command.today);
      if (series.until !== undefined && compareDays(series.until, until) <= 0)
        return refused("series-missing");
      const ended: ScheduleEvent = {
        type: "schedule/SeriesEnded",
        subject: seriesRef(command.id),
        occurredAt: command.from ?? command.today,
        data: { until },
      };
      return accepted(ended, ...detachOrphans(world, command.id, [ended]));
    }
    case "repeat-item":
      return repeatItem(world, command);
    case "occurrence-revise":
      return reviseOccurrence(world, command);
  }
};
