/**
 * The `routine` plugin as the mock server runs it: the server's own rules. A write is a `RoutineCommand` that
 * `@nabom/domain`'s `decideRoutine` accepts or refuses; its events are folded by `evolveRoutines` and name the ranges
 * of the calendar they touch (`routineEventScopes`). Nothing of the rules is written twice.
 */
import {
  RestPeriodConflict,
  RestPeriodNotFound,
  RoutineConflict,
  RoutineNotFound,
  RoutineSpec,
  StickerConflict,
  StickerNotFound,
  failureParts,
  ORDER_REFUSAL_MESSAGES,
  parseQuery,
  type ArchiveRoutine,
  type EndRestPeriod,
  type ExtendRestPeriod,
  type FailureParts,
  type NewRestPeriod,
  type NewRoutine,
  type NewSticker,
  type QueryRequest,
  type ReorderRoutines,
  type RoutineChange,
  type StickerRef,
} from "@nabom/contract";
import {
  decideRoutine,
  evolveRoutines,
  restKey,
  routineEventScopes,
  spanDays,
  todayIn,
  type RoutineCommand,
  type RoutineRefusal,
  type RoutineWorld,
} from "@nabom/domain";
import { Result } from "effect";
import type { Implementation, Outcome } from "../outcome.ts";
import { listOf } from "../query.ts";
import { Failed } from "../schedule.ts";
import type { MockState } from "../types.ts";
import { seedRoutine } from "./seed.ts";
import type { RoutineMock } from "./state.ts";

export { seedRoutine };
export const emptyRoutine = (): RoutineMock => ({ routines: [], rests: [], stickers: [] });

const invalid = (message: string, field: string): FailureParts => ({
  code: "INPUT_INVALID",
  message,
  field,
});

/** The failure of a refusal, with the words of the server (`packages/application/src/routine/refusals.ts`). */
const refusalParts = (reason: RoutineRefusal, id: string): FailureParts => {
  switch (reason) {
    case "routine-exists":
      return failureParts(new RoutineConflict({ message: `a routine ${id} is already written` }));
    case "routine-missing":
      return failureParts(new RoutineNotFound({ message: `you have no routine ${id}` }));
    case "archived":
      return failureParts(
        new RoutineConflict({
          message: "the routine is archived there: archiving is not undone, make a new routine",
        }),
      );
    case "blank-name":
      return invalid("the name is blank: write one to eight characters", "/name");
    case "future-day":
      return invalid("a sticker is for a day that has come", "/on");
    case "before-created":
      return invalid("the routine did not exist yet on that day", "/on");
    case "not-planned":
      return invalid(
        "the routine is not planned on that day: change its weekdays, or make it a routine with no weekday",
        "/on",
      );
    case "rest-anyday":
      return invalid(
        "a routine with no weekday has no days to rest: choose a routine with weekdays",
        "/routines",
      );
    case "sticker-exists":
      return failureParts(
        new StickerConflict({ message: "the routine already has a sticker on that day" }),
      );
    case "sticker-missing":
      return failureParts(new StickerNotFound({ message: `you have no sticker ${id}` }));
    case "boundary":
      return failureParts(
        new RoutineConflict({
          message:
            "a sticker is on the day this would begin: take it off first, or check the clock of the device",
        }),
      );
    case "order-repeats":
    case "order-too-long":
      return invalid(ORDER_REFUSAL_MESSAGES[reason], "/order");
    case "rest-exists":
      return failureParts(
        new RestPeriodConflict({ message: `a rest period ${id} is already written` }),
      );
    case "rest-missing":
      return failureParts(new RestPeriodNotFound({ message: `you have no rest period ${id}` }));
    case "rest-closed":
      return failureParts(
        new RestPeriodConflict({ message: "this rest has an end: there is no day to ask again" }),
      );
    case "rest-past":
      return invalid("days off are chosen from today on", "/from");
    case "rest-range":
      return invalid("the days off end before they begin", "/to");
    case "rest-open-end":
      return invalid("a rest with no last day needs a day to ask again", "/reviewOn");
    case "rest-sticker":
      return failureParts(
        new RestPeriodConflict({
          message: "a day in it already has a sticker: take the sticker off first, then rest",
        }),
      );
  }
};

const worldOf = (state: RoutineMock): RoutineWorld => ({
  routines: new Map(state.routines.map((row) => [row.id, row])),
  rests: new Map(state.rests.map((row) => [restKey(row.restId, row.routineId), row])),
  stickers: new Map(state.stickers.map((row) => [row.id, row])),
});

/** The zones of the world span UTC-12 to UTC+14: a device that tells the truth is within a day of the server's day. */
const checkToday = (today: string): void => {
  if (Math.abs(spanDays(todayIn("UTC", Date.now()), today)) > 1)
    throw new Failed({
      code: "INPUT_INVALID",
      message: "today is more than a day from the server's day: check the clock of the device",
      field: "/today",
      hint: "set the date and time of the device to automatic and send again",
    });
};

interface Written {
  readonly world: RoutineWorld;
  readonly scopes: ReadonlyArray<string>;
}

/** One command: the rule decides, the events are folded over the rows, the rows are kept; the ranges they touch. */
const run = (state: MockState, command: RoutineCommand, subject: string): Written => {
  if ("today" in command) checkToday(command.today);
  const before = worldOf(state.routine);
  const decision = decideRoutine(before, command);
  if (decision.refused) throw new Failed(refusalParts(decision.refusal, subject));
  let world = before;
  const scopes = new Set<string>();
  for (const event of decision.events) {
    world = evolveRoutines(world, event);
    for (const scope of routineEventScopes(event)) scopes.add(scope);
  }
  state.routine = {
    routines: [...world.routines.values()],
    rests: [...world.rests.values()],
    stickers: [...world.stickers.values()],
  };
  state.head += decision.events.length;
  return { world, scopes: [...scopes].sort() };
};

const parsed = (registry: Parameters<typeof parseQuery>[0], input: QueryRequest) => {
  const result = parseQuery(registry, input);
  if (Result.isFailure(result)) throw new Failed(failureParts(result.failure));
  return result.success;
};

const { routines, stickers, "rest-periods": restPeriods } = RoutineSpec.collections;

const routineAnswer = ({ world, scopes }: Written, id: string): Outcome => {
  const found = world.routines.get(id);
  if (found === undefined) throw new Error(`the write left no routine ${id}`);
  return { data: found, scopes };
};

const restAnswer = ({ world, scopes }: Written, id: string): Outcome => ({
  data: { items: [...world.rests.values()].filter((row) => row.restId === id) },
  scopes,
});

const impl =
  <Input>(fn: (state: MockState, input: Input) => Outcome): Implementation =>
  (state, input) =>
    fn(state, input);

export const routineImplementations: Readonly<Record<string, Implementation>> = {
  "routines.list": impl((state, input: QueryRequest) => ({
    data: listOf(
      state.routine.routines,
      (row) => ({ id: row.id, order: row.order }),
      parsed(routines.query, { ...input, sort: input.sort ?? [{ field: "order", dir: "asc" }] }),
    ),
  })),
  "routines.create": impl((state, input: NewRoutine) =>
    routineAnswer(
      run(
        state,
        {
          kind: "add",
          id: input.id,
          name: input.name,
          color: input.color,
          days: input.days,
          today: input.today,
        },
        input.id,
      ),
      input.id,
    ),
  ),
  "routines.update": impl((state, input: RoutineChange) =>
    routineAnswer(
      run(
        state,
        {
          kind: "revise",
          id: input.id,
          ...(input.name === undefined ? {} : { name: input.name }),
          ...(input.color === undefined ? {} : { color: input.color }),
          ...(input.days === undefined ? {} : { days: input.days }),
          today: input.today,
        },
        input.id,
      ),
      input.id,
    ),
  ),
  "routines.archive": impl((state, input: ArchiveRoutine) =>
    routineAnswer(
      run(state, { kind: "archive", id: input.id, today: input.today }, input.id),
      input.id,
    ),
  ),
  "routines.reorder": impl((state, input: ReorderRoutines) => {
    const written = run(
      state,
      { kind: "reorder", order: input.order, today: input.today },
      "order",
    );
    const order = [...written.world.routines.values()]
      .filter((each) => each.archivedFrom === undefined)
      .toSorted((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1))
      .map((each) => each.id);
    return { data: { order }, scopes: written.scopes };
  }),

  "stickers.list": impl((state, input: QueryRequest) => ({
    data: listOf(
      state.routine.stickers,
      (row) => ({ id: row.id, on: row.on, routineId: row.routineId }),
      parsed(stickers.query, { ...input, sort: input.sort ?? [{ field: "on", dir: "asc" }] }),
    ),
  })),
  "stickers.create": impl((state, input: NewSticker) => {
    const written = run(
      state,
      {
        kind: "place-sticker",
        id: input.id,
        routineId: input.routineId,
        on: input.on,
        today: input.today,
      },
      input.routineId,
    );
    const placed = written.world.stickers.get(input.id);
    if (placed === undefined) throw new Error(`the write left no sticker ${input.id}`);
    return { data: placed, scopes: written.scopes };
  }),
  "stickers.delete": impl((state, input: StickerRef) => ({
    data: { id: input.id },
    scopes: run(state, { kind: "remove-sticker", id: input.id }, input.id).scopes,
  })),

  "rest-periods.list": impl((state, input: QueryRequest) => ({
    data: listOf(
      state.routine.rests,
      (row) => ({ id: row.restId, routineId: row.routineId, from: row.from }),
      parsed(restPeriods.query, { ...input, sort: input.sort ?? [{ field: "from", dir: "asc" }] }),
    ),
  })),
  "rest-periods.create": impl((state, input: NewRestPeriod) =>
    restAnswer(
      run(
        state,
        {
          kind: "start-rest",
          id: input.id,
          routines: input.routines,
          from: input.from,
          ...(input.to === undefined ? {} : { to: input.to }),
          ...(input.reviewOn === undefined ? {} : { reviewOn: input.reviewOn }),
          today: input.today,
        },
        input.id,
      ),
      input.id,
    ),
  ),
  "rest-periods.end": impl((state, input: EndRestPeriod) =>
    restAnswer(
      run(state, { kind: "end-rest", id: input.id, today: input.today }, input.id),
      input.id,
    ),
  ),
  "rest-periods.extend": impl((state, input: ExtendRestPeriod) =>
    restAnswer(
      run(
        state,
        { kind: "extend-rest", id: input.id, reviewOn: input.reviewOn, today: input.today },
        input.id,
      ),
      input.id,
    ),
  ),
};
