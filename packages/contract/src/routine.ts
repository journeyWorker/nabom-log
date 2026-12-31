import {
  Day,
  RestId,
  RoutineColor,
  RoutineId,
  RoutineName,
  RoutineState,
  RestRow,
  StickerId,
  StickerState,
  Weekdays,
} from "@nabom/domain";
import { definePort, StoreFailed } from "@nabom/kernel";
import { Schema } from "effect";
import {
  RestPeriodConflict,
  RestPeriodNotFound,
  RoutineConflict,
  RoutineNotFound,
  StickerConflict,
  StickerNotFound,
} from "./errors.ts";
import { QueryInvalid } from "./failures.ts";
import { AUTH_ERRORS, KEY_ERRORS, WRITE_AUTH_ERRORS } from "./operation-errors.ts";

/** A routine as the screens read it, with the weekday history that keeps a past day's occurrences from changing. */
export const Routine = RoutineState;
export type Routine = typeof Routine.Type;

/** A routine is made today: its first occurrence is today if today's weekday is one of `days`. There is no default day; an empty `days` is a routine with no weekday (D68), which has no occurrence and is marked on any day that has come. */
export const NewRoutine = Schema.Struct({
  id: RoutineId,
  name: RoutineName,
  color: RoutineColor,
  days: Weekdays,
  today: Day,
});
export type NewRoutine = typeof NewRoutine.Type;

/** The name and the color change at once and show on old stickers; the weekdays change from today, or from tomorrow when today has a sticker. */
export const RoutineChange = Schema.Struct({
  id: RoutineId,
  name: Schema.optionalKey(RoutineName),
  color: Schema.optionalKey(RoutineColor),
  days: Schema.optionalKey(Weekdays),
  today: Day,
});
export type RoutineChange = typeof RoutineChange.Type;

export const ArchiveRoutine = Schema.Struct({ id: RoutineId, today: Day });
export type ArchiveRoutine = typeof ArchiveRoutine.Type;

/**
 * The active routines first to last: the ones it leaves out stand after them as they were, a name of no active routine is
 * passed over, and a name twice or more than 500 names are refused (`list-order.ts`).
 */
export const ReorderRoutines = Schema.Struct({ order: Schema.Array(RoutineId), today: Day });
export type ReorderRoutines = typeof ReorderRoutines.Type;

export const Sticker = StickerState;
export type Sticker = typeof Sticker.Type;

/** `on` is a day that has come: only what was done is stuck. A routine with weekdays is stuck on its occurrences; one with none, on any day. */
export const NewSticker = Schema.Struct({
  id: StickerId,
  routineId: RoutineId,
  on: Day,
  today: Day,
});
export type NewSticker = typeof NewSticker.Type;

export const StickerRef = Schema.Struct({ id: StickerId });
export type StickerRef = typeof StickerRef.Type;

/** One routine's days off. A rest period of several routines is one row for each, so each can end on its own day. */
export const RestPeriod = RestRow;
export type RestPeriod = typeof RestPeriod.Type;

/** From today on only. Without `to` it needs `reviewOn`, the day the routine asks again; the app never ends a rest itself. */
export const NewRestPeriod = Schema.Struct({
  id: RestId,
  routines: Schema.Array(RoutineId).check(Schema.isMinLength(1)),
  from: Day,
  to: Schema.optionalKey(Day),
  reviewOn: Schema.optionalKey(Day),
  today: Day,
});
export type NewRestPeriod = typeof NewRestPeriod.Type;

export const EndRestPeriod = Schema.Struct({ id: RestId, today: Day });
export type EndRestPeriod = typeof EndRestPeriod.Type;

export const ExtendRestPeriod = Schema.Struct({ id: RestId, reviewOn: Day, today: Day });
export type ExtendRestPeriod = typeof ExtendRestPeriod.Type;

/** The rows of a rest period after a command: the days off of each routine in it that still has any. */
export const RestPeriods = Schema.Struct({ items: Schema.Array(RestPeriod) });

const write = {
  effect: "write",
  schemaVersion: "1.0",
  idempotency: "replay-safe",
  key: "required",
  completion: "now",
  audience: ["member"],
  surfaces: ["http", "cli", "mcp"],
} as const;

const read = {
  effect: "read",
  schemaVersion: "1.0",
  idempotency: "none",
  key: "none",
  completion: "now",
  audience: ["member"],
  surfaces: ["http", "cli", "mcp"],
} as const;

const routineWrite = [
  ...WRITE_AUTH_ERRORS,
  ...KEY_ERRORS,
  RoutineNotFound,
  RoutineConflict,
  RestPeriodNotFound,
  RestPeriodConflict,
  StickerNotFound,
  StickerConflict,
  StoreFailed,
] as const;

/**
 * The `routine` plugin's port: routines and their weekdays, the stickers stuck on them, and the days off. Every write is a
 * fact in the person's journal. The rules are the server's: one sticker a day, a routine with weekdays is stuck only on
 * its occurrences (a day off or an unplanned weekday is none), and a change to the weekdays, archiving or the end of a rest begins today, or tomorrow when today has a
 * sticker.
 */
export const RoutineSpec = definePort("routine/Routine", {
  version: 1,
  stability: "alpha",
  suite: "routine/Routine@1",
  collections: {
    routines: {
      id: RoutineId,
      item: Routine,
      query: { where: {}, sort: ["order"], include: [], maxLimit: 200 },
      operations: {
        list: {
          ...read,
          summary: "List your routines, archived ones too (their past stickers keep their names)",
          errors: [...AUTH_ERRORS, QueryInvalid, StoreFailed],
          examples: [],
        },
        create: {
          ...write,
          summary: "Make a routine: a name, a color and the weekdays it is planned on",
          input: NewRoutine,
          output: Routine,
          errors: routineWrite,
          examples: [],
        },
        update: {
          ...write,
          summary: "Change the name, the color or the weekdays of a routine",
          input: RoutineChange,
          output: Routine,
          errors: routineWrite,
          examples: [],
        },
        archive: {
          ...write,
          effect: "destructive",
          on: "item",
          summary:
            "Archive a routine from today (tomorrow when today has a sticker); its past stays",
          input: ArchiveRoutine,
          output: Routine,
          errors: routineWrite,
          examples: [],
        },
        reorder: {
          ...write,
          summary:
            "Put the active routines in this order; the ones it leaves out stand after them as they were",
          input: ReorderRoutines,
          output: Schema.Struct({ order: Schema.Array(RoutineId) }),
          errors: routineWrite,
          examples: [],
        },
      },
    },
    stickers: {
      id: StickerId,
      item: Sticker,
      query: {
        where: {
          on: { type: "date", operators: ["$eq", "$lt", "$lte", "$gt", "$gte", "$in"] },
          routineId: { type: "string", operators: ["$eq", "$in"] },
        },
        sort: ["on"],
        include: [],
        maxLimit: 200,
      },
      operations: {
        list: {
          ...read,
          summary: "List your stickers, with conditions",
          errors: [...AUTH_ERRORS, QueryInvalid, StoreFailed],
          examples: [],
        },
        create: {
          ...write,
          summary:
            "Stick a routine on a day that has come: one of its occurrences, or any day when it has no weekday",
          input: NewSticker,
          output: Sticker,
          errors: routineWrite,
          examples: [],
        },
        delete: {
          ...write,
          effect: "destructive",
          summary: "Take a sticker off; the journal keeps that it was stuck and taken off",
          input: StickerRef,
          output: StickerRef,
          errors: routineWrite,
          examples: [],
        },
      },
    },
    "rest-periods": {
      id: RestId,
      item: RestPeriod,
      query: {
        where: {
          routineId: { type: "string", operators: ["$eq", "$in"] },
          from: { type: "date", operators: ["$eq", "$lt", "$lte", "$gt", "$gte"] },
        },
        sort: ["from"],
        include: [],
        maxLimit: 200,
        thenBy: ["routineId"],
      },
      operations: {
        list: {
          ...read,
          summary: "List the days off of each routine",
          errors: [...AUTH_ERRORS, QueryInvalid, StoreFailed],
          examples: [],
        },
        create: {
          ...write,
          summary:
            "Rest routines from today on: a day, or from and to, or from and a day to ask again",
          input: NewRestPeriod,
          output: RestPeriods,
          errors: routineWrite,
          examples: [],
        },
        end: {
          ...write,
          on: "item",
          summary:
            "End a rest: a rest that has not begun goes away; one that has begun ends today, or tomorrow when today has a sticker",
          input: EndRestPeriod,
          output: RestPeriods,
          errors: routineWrite,
          examples: [],
        },
        extend: {
          ...write,
          on: "item",
          summary: "Rest longer: a new day to ask again",
          input: ExtendRestPeriod,
          output: RestPeriods,
          errors: routineWrite,
          examples: [],
        },
      },
    },
  },
});
