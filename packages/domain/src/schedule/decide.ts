import { addDaysTo, compareDays, spanDays } from "../calendar.ts";
import {
  accepted,
  type Decision,
  keptOf,
  type Refusal,
  refused,
  seriesRef,
  whenRefusal,
} from "./decision.ts";
import { decideSeries } from "./decide-series.ts";
import { decideListOrder } from "./list-order.ts";
import { hasOccurrence } from "./occurrence-rules.ts";
import { outdoorChange, placeChange, writtenPlace } from "./place-rules.ts";
import { detachAll, detached, findParent, hangRefusal, hangingOn } from "./parents.ts";
import type { ScheduleEvent } from "./events.ts";
import {
  lastDayOf,
  type OverrideState,
  faceOf,
  overrideKey,
  type PlanItemState,
  type SeriesState,
  type World,
} from "./state.ts";
import { type KeptWhen, kindOf, type Placement, parentKey, type When } from "./values.ts";

export { REFUSALS, type Decision, type Refusal } from "./decision.ts";
export type { Command } from "./command.ts";
import type { Command } from "./command.ts";

/**
 * The day a done item is dated: the day it was planned for when that is today or past, and today when it was planned
 * for a later day. A later plan done today is done before its day, which is the fact "done early".
 */
export const doneOnOf = (planned: string, today: string): string =>
  compareDays(planned, today) <= 0 ? planned : today;

const item = (id: string): { readonly kind: "plan-item"; readonly id: string } => ({
  kind: "plan-item",
  id,
});

const dayOf = (placement: Placement): string | undefined =>
  placement.kind === "date" ? placement.on : undefined;

/** Why a target cannot be chosen, or nothing when it can: past days are not chosen, and a move leaves where it is. */
const targetRefusal = (
  from: string | undefined,
  to: Placement,
  today: string,
): Refusal | undefined => {
  if (to.kind === "someday") return from === undefined ? "bad-target" : undefined;
  if (compareDays(to.on, today) < 0) return "past-day";
  if (to.on === from) return "same-day";
  return undefined;
};

const sameWhen = (a: KeptWhen | undefined, b: KeptWhen | undefined): boolean => {
  if (a === undefined || b === undefined) return a === b;
  if (a.kind === "span") return b.kind === "span" && a.to === b.to;
  return b.kind === "timed" && a.start === b.start && a.end === b.end;
};

/** The last day of a plan over several days, as an event says it; none for a plan on one day. */
const spanEnd = (state: Pick<PlanItemState, "when">): { readonly to?: string } =>
  state.when?.kind === "span" ? { to: state.when.to } : {};

const decideItem = (
  world: World,
  command: Command & {
    readonly kind:
      | "revise"
      | "complete"
      | "reopen"
      | "discard"
      | "move"
      | "attach"
      | "detach"
      | "record-time";
  },
): Decision => {
  const current = world.items.get(command.id);
  if (current === undefined) return refused("missing");
  const on = dayOf(current.placement);
  switch (command.kind) {
    case "revise": {
      if (
        command.title === undefined &&
        command.category === undefined &&
        command.placement === undefined &&
        command.when === undefined &&
        command.memo === undefined &&
        command.place === undefined &&
        command.outdoor === undefined
      )
        return refused("nothing-to-change");
      const title = command.title?.trim();
      if (title === "") return refused("blank-title");
      const changedTitle = title !== undefined && title !== current.title;
      const changedCategory =
        command.category !== undefined && command.category !== current.category;
      const changedMemo = command.memo !== undefined && command.memo !== (current.memo ?? "");
      const place = placeChange(current.place, command.place);
      const outdoor = outdoorChange(current.outdoor, command.outdoor);
      if (changedCategory && command.category !== undefined) {
        // a to-do hangs on a plan and a plan has to-dos hanging on it: neither changes kind under the other
        if (current.parent !== undefined && kindOf(command.category) !== "todo")
          return refused("bad-parent");
        if (kindOf(command.category) === "todo" && hangingOn(world, current.chainRoot).length > 0)
          return refused("has-children");
      }
      if (command.placement?.kind === "someday") return refused("bad-target");
      // only a to-do is on the someday list: another kind has a day first
      if (on === undefined && command.category !== undefined && kindOf(command.category) !== "todo")
        return refused("someday-kind");
      if (on === undefined && (command.placement !== undefined || command.when !== undefined))
        return refused("someday-when");
      // the day and the time of a plan on a day, taken as they will be
      let newOn: string | undefined;
      let when: When | undefined;
      if (on !== undefined) {
        const wantedOn = command.placement?.kind === "date" ? command.placement.on : on;
        const moving = wantedOn !== on;
        // asked for, or the same length when a plan over several days is put on another day
        const wanted: When | undefined =
          command.when ??
          (moving && current.when?.kind === "span"
            ? { kind: "span", to: addDaysTo(wantedOn, spanDays(on, current.when.to)) }
            : undefined);
        const bad = whenRefusal(wantedOn, wanted === undefined ? current.when : keptOf(wanted));
        if (bad !== undefined) return refused(bad);
        if (moving) {
          if (command.today === undefined) return refused("no-today");
          if (current.movedTo !== undefined) return refused("moved");
          if (current.outcome === "done") return refused("done");
          if (compareDays(on, command.today) < 0) return refused("date-locked");
          // a day that has passed is not put on by changing a plan, as a move does not either: the past stays as it was
          if (compareDays(wantedOn, command.today) < 0) return refused("past-day");
          newOn = wantedOn;
        }
        if (wanted !== undefined && (moving || !sameWhen(keptOf(wanted), current.when)))
          when = wanted;
      }
      if (
        !changedTitle &&
        !changedCategory &&
        !changedMemo &&
        place === undefined &&
        outdoor === undefined &&
        newOn === undefined &&
        when === undefined
      )
        return accepted();
      return accepted({
        type: "schedule/ItemRevised",
        subject: item(command.id),
        occurredAt: on,
        data: {
          ...(changedTitle ? { title } : {}),
          ...(changedCategory ? { category: command.category } : {}),
          ...(on === undefined ? {} : { on, ...spanEnd(current) }),
          ...(newOn === undefined ? {} : { newOn }),
          ...(when === undefined ? {} : { when }),
          ...(changedMemo ? { memo: command.memo } : {}),
          ...(place === undefined ? {} : { place }),
          ...(outdoor === undefined ? {} : { outdoor }),
        },
      });
    }
    case "complete": {
      if (on === undefined) {
        // a to-do with no day, ticked: it is done where it is and stays on the someday list (D69); it is in no day, no calendar
        // and no rate, and the day it was ticked is only what the month of growth counts it in
        if (current.movedTo !== undefined) return refused("moved");
        if (current.outcome === "done") return accepted();
        return accepted({
          type: "schedule/ItemDone",
          subject: item(command.id),
          occurredAt: command.today,
          data: { tickedOn: command.today },
        });
      }
      if (current.movedTo !== undefined) return refused("moved");
      if (current.outcome === "done") return accepted();
      const doneOn = doneOnOf(lastDayOf(current) ?? on, command.today);
      return accepted({
        type: "schedule/ItemDone",
        subject: item(command.id),
        occurredAt: doneOn,
        data: { on, doneOn, ...spanEnd(current) },
      });
    }
    case "reopen":
      if (current.outcome === "open") return accepted();
      return accepted({
        type: "schedule/ItemReopened",
        subject: item(command.id),
        occurredAt: on,
        cause: "correction",
        data: on === undefined ? {} : { on, ...spanEnd(current) },
      });
    case "discard":
      if (current.movedTo !== undefined) return refused("moved");
      // the to-dos that hung on it stay, let go, where they are
      return accepted(
        {
          type: "schedule/ItemDiscarded",
          subject: item(command.id),
          occurredAt: on,
          data: on === undefined ? {} : { on, ...spanEnd(current) },
        },
        ...detachAll(world, current.chainRoot),
      );
    case "attach": {
      if (current.movedTo !== undefined) return refused("moved");
      const found = findParent(world, command.parent);
      if (typeof found === "string") return refused(found);
      const bad = hangRefusal(world, current, found);
      if (bad !== undefined) return refused(bad);
      if (current.parent !== undefined && parentKey(current.parent) === found.key)
        return accepted();
      return accepted({
        type: "schedule/ItemAttached",
        subject: item(command.id),
        occurredAt: on,
        data: { parent: found.parent, ...(on === undefined ? {} : { on, ...spanEnd(current) }) },
      });
    }
    case "record-time": {
      if (on === undefined || current.when?.kind !== "timed") return refused("no-actual-time");
      if (current.outcome !== "done" || current.doneOn === undefined) return refused("not-done");
      if (command.end <= command.start) return refused("bad-actual");
      if (current.actual?.start === command.start && current.actual.end === command.end)
        return accepted();
      return accepted({
        type: "schedule/ItemTimeRecorded",
        subject: item(command.id),
        occurredAt: current.doneOn,
        data: { on, ...spanEnd(current), start: command.start, end: command.end },
      });
    }
    case "detach": {
      const event = detached(current);
      return event === undefined ? accepted() : accepted(event);
    }
    case "move": {
      if (current.movedTo !== undefined) return refused("moved");
      if (current.outcome === "done") return refused("done");
      if (command.to.kind === "someday" && kindOf(current.category) !== "todo")
        return refused("someday-kind");
      const target = targetRefusal(on, command.to, command.today);
      if (target !== undefined) return refused(target);
      if (world.items.has(command.newId)) return refused("exists");
      if (command.when !== undefined) {
        if (command.to.kind !== "date") return refused("someday-when");
        if (current.when?.kind === "span") return refused("bad-time");
        const bad = whenRefusal(command.to.on, command.when);
        if (bad !== undefined) return refused(bad);
      }
      return accepted({
        type: "schedule/ItemMoved",
        subject: item(command.id),
        occurredAt: command.today,
        cause: "change",
        data: {
          newId: command.newId,
          from: current.placement,
          to: command.to,
          ...(command.when === undefined ? {} : { toWhen: command.when }),
          kind: on === undefined ? "promoted" : "postponed",
          ...(current.when?.kind === "span" ? { fromTo: current.when.to } : {}),
          ...(current.when?.kind === "span" && command.to.kind === "date" && on !== undefined
            ? { toTo: addDaysTo(command.to.on, spanDays(on, current.when.to)) }
            : {}),
        },
      });
    }
  }
};

const chainOf = (world: World, root: string): ReadonlyArray<PlanItemState> =>
  [...world.items.values()].filter((each) => each.chainRoot === root);

/** The end of a chain: the one item that is not moved on. A chain whose end is done cannot be given back. */
const chainRefusal = (chain: ReadonlyArray<PlanItemState>): Refusal | undefined => {
  const end = chain.find((each) => each.movedTo === undefined);
  // a to-do checked from the someday list is given back with its day (the undo of the check): that is the one done end that goes
  return end?.outcome === "done" && end.bonus !== true ? "chain-done" : undefined;
};

const revert = (
  root: string,
  rootPlacement: Placement,
  chain: ReadonlyArray<PlanItemState>,
  correction: boolean,
  rootTo?: string,
): ScheduleEvent => ({
  type: "schedule/MoveChainReverted",
  subject: { kind: "plan-chain", id: root },
  occurredAt: dayOf(rootPlacement),
  cause: correction ? "correction" : "change",
  data: {
    root,
    rootPlacement,
    ...(rootTo === undefined ? {} : { rootTo }),
    removed: chain
      .filter((each) => each.id !== root)
      .map((each) => ({
        id: each.id,
        placement: each.placement,
        ...(each.when?.kind === "span" ? { to: each.when.to } : {}),
      })),
  },
});

const decideRevert = (world: World, id: string, correction: boolean): Decision => {
  const current = world.items.get(id);
  if (current === undefined) return refused("missing");
  if (current.movedTo === undefined) return refused("not-moved");
  const chain = chainOf(world, current.chainRoot);
  const blocked = chainRefusal(chain);
  if (blocked !== undefined) return refused(blocked);
  const root = world.items.get(current.chainRoot);
  if (root !== undefined)
    return accepted(
      revert(
        root.id,
        root.placement,
        chain,
        correction,
        root.when?.kind === "span" ? root.when.to : undefined,
      ),
    );
  const series = world.series.get(current.chainRoot.split("/")[0] ?? "");
  const originalDate = current.chainRootOn;
  if (
    series === undefined ||
    originalDate === undefined ||
    !hasOccurrence(series, originalDate, world.overrides.get(overrideKey(series.id, originalDate)))
  )
    return refused("chain-ended");
  return accepted(revert(current.chainRoot, { kind: "date", on: originalDate }, chain, correction));
};

const occurrenceOf = (world: World, seriesId: string, date: string): SeriesState | Refusal => {
  const series = world.series.get(seriesId);
  if (series === undefined) return "series-missing";
  const override = world.overrides.get(overrideKey(seriesId, date));
  if (!hasOccurrence(series, date, override) || override?.excluded === true)
    return "series-missing";
  return series;
};

const subjectOfSeries = (seriesId: string) => seriesRef(seriesId);

/** The commands on one occurrence; `occurrence-revise` is a change of the repeat (`decideSeries`). */
type OccurrenceCommand = Exclude<
  Extract<Command, { readonly kind: `occurrence-${string}` }>,
  { readonly kind: "occurrence-revise" }
>;

const decideOccurrence = (world: World, command: OccurrenceCommand): Decision => {
  const found = occurrenceOf(world, command.seriesId, command.date);
  if (typeof found === "string") return refused(found);
  const override: OverrideState | undefined = world.overrides.get(
    overrideKey(command.seriesId, command.date),
  );
  const subject = subjectOfSeries(command.seriesId);
  switch (command.kind) {
    case "occurrence-complete":
      if (override?.movedTo !== undefined) return refused("moved");
      if (override?.outcome === "done") return accepted();
      return accepted({
        type: "schedule/OccurrenceDone",
        subject,
        occurredAt: doneOnOf(command.date, command.today),
        data: { originalDate: command.date, doneOn: doneOnOf(command.date, command.today) },
      });
    case "occurrence-record-time": {
      if (faceOf(found, command.date, override).when === undefined)
        return refused("no-actual-time");
      if (override?.outcome !== "done" || override.doneOn === undefined) return refused("not-done");
      if (command.end <= command.start) return refused("bad-actual");
      if (override.actual?.start === command.start && override.actual.end === command.end)
        return accepted();
      return accepted({
        type: "schedule/OccurrenceTimeRecorded",
        subject,
        occurredAt: override.doneOn,
        data: { originalDate: command.date, start: command.start, end: command.end },
      });
    }
    case "occurrence-reopen":
      if (override?.outcome !== "done") return accepted();
      return accepted({
        type: "schedule/OccurrenceReopened",
        subject,
        occurredAt: command.date,
        cause: "correction",
        data: { originalDate: command.date },
      });
    case "occurrence-exclude":
      if (override?.movedTo !== undefined) return refused("moved");
      // the to-dos that hung on that day stay, let go
      return accepted(
        {
          type: "schedule/OccurrenceExcluded",
          subject,
          occurredAt: command.date,
          data: { originalDate: command.date },
        },
        ...detachAll(world, overrideKey(command.seriesId, command.date)),
      );
    case "occurrence-move": {
      if (override?.movedTo !== undefined) return refused("moved");
      if (override?.outcome === "done") return refused("done");
      if (
        command.to.kind === "someday" &&
        kindOf(faceOf(found, command.date, override).category) !== "todo"
      )
        return refused("someday-kind");
      const target = targetRefusal(command.date, command.to, command.today);
      if (target !== undefined) return refused(target);
      if (world.items.has(command.newId)) return refused("exists");
      return accepted({
        type: "schedule/OccurrenceMoved",
        subject,
        occurredAt: command.today,
        cause: "change",
        data: { originalDate: command.date, newId: command.newId, to: command.to },
      });
    }
    case "occurrence-revert-move": {
      if (override?.movedTo === undefined) return refused("not-moved");
      const key = overrideKey(command.seriesId, command.date);
      const chain = chainOf(world, key);
      const blocked = chainRefusal(chain);
      if (blocked !== undefined) return refused(blocked);
      return accepted(revert(key, { kind: "date", on: command.date }, chain, command.correction));
    }
  }
};

/** `decide(world, command)`: the events a command makes, or why it cannot. A command that changes nothing is accepted with no events. */
export const decide = (world: World, command: Command): Decision => {
  switch (command.kind) {
    case "add": {
      if (world.items.has(command.id)) return refused("exists");
      const title = command.title.trim();
      if (title === "") return refused("blank-title");
      const memo = command.memo === undefined || command.memo === "" ? {} : { memo: command.memo };
      const found = command.parent === undefined ? undefined : findParent(world, command.parent);
      if (typeof found === "string") return refused(found);
      if (found !== undefined) {
        const bad = hangRefusal(world, { category: command.category, chainRoot: undefined }, found);
        if (bad !== undefined) return refused(bad);
      }
      const hangs = found === undefined ? {} : { parent: found.parent };
      const place = writtenPlace(command.place);
      const where = {
        ...(place === undefined ? {} : { place }),
        ...(command.outdoor === true ? { outdoor: true as const } : {}),
      };
      if (command.placement.kind === "someday")
        return kindOf(command.category) !== "todo"
          ? refused("someday-kind")
          : keptOf(command.when) !== undefined
            ? refused("someday-when")
            : accepted({
                type: "schedule/SomedayAdded",
                subject: item(command.id),
                occurredAt: undefined,
                data: { title, category: command.category, ...memo, ...hangs, ...where },
              });
      const bad = whenRefusal(command.placement.on, command.when);
      if (bad !== undefined) return refused(bad);
      const when = keptOf(command.when);
      return accepted({
        type: "schedule/ItemAdded",
        subject: item(command.id),
        occurredAt: command.placement.on,
        data: {
          title,
          category: command.category,
          on: command.placement.on,
          ...(when === undefined ? {} : { when }),
          ...memo,
          ...hangs,
          ...where,
        },
      });
    }
    case "revise":
    case "complete":
    case "reopen":
    case "discard":
    case "move":
    case "attach":
    case "detach":
    case "record-time":
      return decideItem(world, command);
    case "revert-move":
      return decideRevert(world, command.id, command.correction);
    case "start-series":
    case "revise-series":
    case "end-series":
    case "repeat-item":
    case "occurrence-revise":
      return decideSeries(world, command);
    case "reorder-list":
      return decideListOrder(world, command);
    case "occurrence-complete":
    case "occurrence-record-time":
    case "occurrence-reopen":
    case "occurrence-exclude":
    case "occurrence-move":
    case "occurrence-revert-move":
      return decideOccurrence(world, command);
  }
};
