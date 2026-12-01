import { compareDays, previousDay } from "../calendar.ts";
import { arrange, orderRefusal } from "../list-order.ts";
import type { RoutineEvent } from "./events.ts";
import { effectiveDay, isAnydayOn, isArchivedOn, isMarkableDay, stickerOn } from "./plan.ts";
import { rulesAfter, sameRules } from "./evolve.ts";
import type { RestRow, RoutineState, RoutineWorld } from "./state.ts";
import { normalizeDays, type RoutineColor } from "./values.ts";

/** Why a command is refused. The use case turns each into the failure of its operation. */
export const ROUTINE_REFUSALS = [
  "routine-exists",
  "routine-missing",
  "archived",
  "blank-name",
  "future-day",
  "before-created",
  "not-planned",
  "sticker-exists",
  "sticker-missing",
  "boundary",
  "order-repeats",
  "order-too-long",
  "rest-exists",
  "rest-missing",
  "rest-closed",
  "rest-past",
  "rest-range",
  "rest-open-end",
  "rest-sticker",
  "rest-anyday",
] as const;
export type RoutineRefusal = (typeof ROUTINE_REFUSALS)[number];

export type RoutineDecision =
  | { readonly refused: false; readonly events: ReadonlyArray<RoutineEvent> }
  | { readonly refused: true; readonly refusal: RoutineRefusal };

export type RoutineCommand =
  | {
      readonly kind: "add";
      readonly id: string;
      readonly name: string;
      readonly color: RoutineColor;
      readonly days: ReadonlyArray<number>;
      readonly today: string;
    }
  | {
      readonly kind: "revise";
      readonly id: string;
      readonly name?: string;
      readonly color?: RoutineColor;
      readonly days?: ReadonlyArray<number>;
      readonly today: string;
    }
  | { readonly kind: "archive"; readonly id: string; readonly today: string }
  | { readonly kind: "reorder"; readonly order: ReadonlyArray<string>; readonly today: string }
  | {
      readonly kind: "place-sticker";
      readonly id: string;
      readonly routineId: string;
      readonly on: string;
      readonly today: string;
    }
  | { readonly kind: "remove-sticker"; readonly id: string }
  | {
      readonly kind: "start-rest";
      readonly id: string;
      readonly routines: ReadonlyArray<string>;
      readonly from: string;
      readonly to?: string;
      readonly reviewOn?: string;
      readonly today: string;
    }
  | { readonly kind: "end-rest"; readonly id: string; readonly today: string }
  | {
      readonly kind: "extend-rest";
      readonly id: string;
      readonly reviewOn: string;
      readonly today: string;
    };

const accepted = (...events: ReadonlyArray<RoutineEvent>): RoutineDecision => ({
  refused: false,
  events,
});
const refused = (refusal: RoutineRefusal): RoutineDecision => ({ refused: true, refusal });

const restsOf = (world: RoutineWorld, routineId: string): ReadonlyArray<RestRow> =>
  [...world.rests.values()].filter((row) => row.routineId === routineId);

/**
 * A change that takes effect from `from`: refused when the routine already has a sticker on that day or after it. The
 * effective day is chosen so that cannot happen with a true "today"; it can with a device whose clock is wrong.
 */
const stickerFrom = (world: RoutineWorld, routineId: string, from: string): boolean =>
  [...world.stickers.values()].some(
    (sticker) => sticker.routineId === routineId && compareDays(sticker.on, from) >= 0,
  );

const effectiveFor = (world: RoutineWorld, routineId: string, today: string): string =>
  effectiveDay(today, stickerOn(world.stickers.values(), routineId, today) !== undefined);

const revise = (
  world: RoutineWorld,
  routine: RoutineState,
  command: Extract<RoutineCommand, { kind: "revise" }>,
): RoutineDecision => {
  if (isArchivedOn(routine, command.today)) return refused("archived");
  const name = command.name?.trim();
  if (name === "") return refused("blank-name");
  const changedName = name !== undefined && name !== routine.name;
  const changedColor = command.color !== undefined && command.color !== routine.color;
  const effectiveFrom = effectiveFor(world, routine.id, command.today);
  const days = command.days === undefined ? undefined : normalizeDays(command.days);
  const changedDays =
    days !== undefined &&
    !sameRules(rulesAfter(routine.dayRules, days, effectiveFrom), routine.dayRules);
  if (!changedName && !changedColor && !changedDays) return accepted();
  if (changedDays && stickerFrom(world, routine.id, effectiveFrom)) return refused("boundary");
  return accepted({
    type: "routine/RoutineRevised",
    subject: { kind: "routine", id: routine.id },
    occurredAt: command.today,
    cause: "change",
    data: {
      ...(changedName ? { name } : {}),
      ...(changedColor ? { color: command.color } : {}),
      ...(changedDays ? { days, effectiveFrom } : {}),
    },
  });
};

const place = (
  world: RoutineWorld,
  command: Extract<RoutineCommand, { kind: "place-sticker" }>,
): RoutineDecision => {
  const routine = world.routines.get(command.routineId);
  if (routine === undefined) return refused("routine-missing");
  if (isArchivedOn(routine, command.on)) return refused("archived");
  if (compareDays(command.on, command.today) > 0) return refused("future-day");
  const anyday = isAnydayOn(routine, command.on);
  if (!anyday && compareDays(command.on, routine.createdOn) < 0) return refused("before-created");
  const same = world.stickers.get(command.id);
  const there = stickerOn(world.stickers.values(), command.routineId, command.on);
  if (same !== undefined && there?.id === same.id) return accepted();
  if (same !== undefined || there !== undefined) return refused("sticker-exists");
  if (!isMarkableDay(routine, restsOf(world, routine.id), command.on))
    return refused("not-planned");
  return accepted({
    type: "routine/StickerPlaced",
    subject: { kind: "sticker", id: command.id },
    occurredAt: command.on,
    data: { routineId: routine.id, on: command.on },
  });
};

const startRest = (
  world: RoutineWorld,
  command: Extract<RoutineCommand, { kind: "start-rest" }>,
): RoutineDecision => {
  const routines = [...new Set(command.routines)];
  if (routines.length === 0) return refused("routine-missing");
  for (const id of routines) {
    const routine = world.routines.get(id);
    if (routine === undefined) return refused("routine-missing");
    if (routine.archivedFrom !== undefined) return refused("archived");
    if (isAnydayOn(routine, command.from)) return refused("rest-anyday");
  }
  if (compareDays(command.from, command.today) < 0) return refused("rest-past");
  if (command.to !== undefined && compareDays(command.to, command.from) < 0)
    return refused("rest-range");
  if (command.to === undefined && command.reviewOn === undefined) return refused("rest-open-end");
  if (command.reviewOn !== undefined && compareDays(command.reviewOn, command.from) < 0)
    return refused("rest-range");
  if ([...world.rests.values()].some((row) => row.restId === command.id))
    return refused("rest-exists");
  const last = command.to ?? "9999-12-31";
  const conflict = [...world.stickers.values()].some(
    (sticker) =>
      routines.includes(sticker.routineId) &&
      compareDays(sticker.on, command.from) >= 0 &&
      compareDays(sticker.on, last) <= 0,
  );
  if (conflict) return refused("rest-sticker");
  return accepted({
    type: "routine/RestStarted",
    subject: { kind: "rest-period", id: command.id },
    occurredAt: command.today,
    cause: "change",
    data: {
      routines,
      from: command.from,
      ...(command.to === undefined ? {} : { to: command.to }),
      ...(command.reviewOn === undefined ? {} : { reviewOn: command.reviewOn }),
    },
  });
};

const endRest = (
  world: RoutineWorld,
  command: Extract<RoutineCommand, { kind: "end-rest" }>,
): RoutineDecision => {
  const rows = [...world.rests.values()].filter((row) => row.restId === command.id);
  if (rows.length === 0) return refused("rest-missing");
  const ends: Array<{ routineId: string; to: string | null }> = [];
  for (const row of rows) {
    if (row.to !== undefined && compareDays(row.to, command.today) < 0) continue;
    if (compareDays(row.from, command.today) > 0) {
      ends.push({ routineId: row.routineId, to: null });
      continue;
    }
    const last = previousDay(effectiveFor(world, row.routineId, command.today));
    if (compareDays(last, row.from) < 0) ends.push({ routineId: row.routineId, to: null });
    else if (row.to === undefined || compareDays(last, row.to) < 0)
      ends.push({ routineId: row.routineId, to: last });
  }
  if (ends.length === 0) return accepted();
  return accepted({
    type: "routine/RestEnded",
    subject: { kind: "rest-period", id: command.id },
    occurredAt: command.today,
    cause: "change",
    data: { ends },
  });
};

const extendRest = (
  world: RoutineWorld,
  command: Extract<RoutineCommand, { kind: "extend-rest" }>,
): RoutineDecision => {
  const rows = [...world.rests.values()].filter((row) => row.restId === command.id);
  if (rows.length === 0) return refused("rest-missing");
  const open = rows.filter((row) => row.to === undefined);
  if (open.length === 0) return refused("rest-closed");
  if (compareDays(command.reviewOn, command.today) < 0) return refused("rest-range");
  return accepted({
    type: "routine/RestExtended",
    subject: { kind: "rest-period", id: command.id },
    occurredAt: command.today,
    cause: "change",
    data: { routines: open.map((row) => row.routineId), reviewOn: command.reviewOn },
  });
};

/** `decide(world, command)`: the events a command makes, or why it cannot. A command that changes nothing is accepted with no events. */
export const decideRoutine = (world: RoutineWorld, command: RoutineCommand): RoutineDecision => {
  switch (command.kind) {
    case "add": {
      if (world.routines.has(command.id)) return refused("routine-exists");
      const name = command.name.trim();
      if (name === "") return refused("blank-name");
      const order = Math.max(0, ...[...world.routines.values()].map((each) => each.order)) + 1;
      return accepted({
        type: "routine/RoutineAdded",
        subject: { kind: "routine", id: command.id },
        occurredAt: command.today,
        data: {
          name,
          color: command.color,
          days: normalizeDays(command.days),
          order,
          createdOn: command.today,
        },
      });
    }
    case "revise": {
      const routine = world.routines.get(command.id);
      return routine === undefined ? refused("routine-missing") : revise(world, routine, command);
    }
    case "archive": {
      const routine = world.routines.get(command.id);
      if (routine === undefined) return refused("routine-missing");
      if (routine.archivedFrom !== undefined) return accepted();
      const effectiveFrom = effectiveFor(world, routine.id, command.today);
      if (stickerFrom(world, routine.id, effectiveFrom)) return refused("boundary");
      return accepted({
        type: "routine/RoutineArchived",
        subject: { kind: "routine", id: routine.id },
        occurredAt: command.today,
        cause: "change",
        data: { effectiveFrom },
      });
    }
    case "reorder": {
      const refusal = orderRefusal(command.order);
      if (refusal !== undefined) return refused(refusal);
      const active = [...world.routines.values()]
        .filter((each) => each.archivedFrom === undefined)
        .toSorted((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1))
        .map((each) => each.id);
      // a routine the order does not name stands after the ones it does; a name of no active routine is passed over
      const order = arrange(active, command.order, (id) => id);
      if (order.every((id, index) => id === active[index])) return accepted();
      return accepted({
        type: "routine/RoutinesReordered",
        subject: { kind: "routine-order", id: "list" },
        occurredAt: command.today,
        data: { order },
      });
    }
    case "place-sticker":
      return place(world, command);
    case "remove-sticker": {
      const sticker = world.stickers.get(command.id);
      if (sticker === undefined) return refused("sticker-missing");
      return accepted({
        type: "routine/StickerRemoved",
        subject: { kind: "sticker", id: command.id },
        occurredAt: sticker.on,
        cause: "correction",
        data: { routineId: sticker.routineId, on: sticker.on },
      });
    }
    case "start-rest":
      return startRest(world, command);
    case "end-rest":
      return endRest(world, command);
    case "extend-rest":
      return extendRest(world, command);
  }
};
