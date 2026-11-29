import { idSchema } from "@nabom/kernel";
import { Schema } from "effect";

export const RoutineId = idSchema("rtn");
export const RestId = idSchema("rst");
export const StickerId = idSchema("stk");

/** The five colors of a routine: the five of the stickers (docs/design/system/tokens.md); more routines than colors share them. */
export const ROUTINE_COLORS = ["green", "coral", "yellow", "blue", "purple"] as const;
export const RoutineColor = Schema.Literals(ROUTINE_COLORS);
export type RoutineColor = typeof RoutineColor.Type;

export const NAME_MAX = 8;
/** One to eight characters; a name of blanks is refused by the rule, which trims first. */
export const RoutineName = Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(NAME_MAX));

/** A weekday: 0 is Sunday, 6 is Saturday. */
export const Weekday = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 6 }));

/**
 * The weekdays a routine is planned on, sorted and without repeats once the rule has read it. An empty list is "no
 * weekday" (D68): the routine has no occurrence, and any day that has come can be marked done.
 */
export const Weekdays = Schema.Array(Weekday);

/** Sorted and unique: the one form a weekday set is kept in, so two sets are equal when their arrays are. */
export const normalizeDays = (days: ReadonlyArray<number>): ReadonlyArray<number> =>
  [...new Set(days)].sort((a, b) => a - b);

export const sameDays = (a: ReadonlyArray<number>, b: ReadonlyArray<number>): boolean =>
  a.length === b.length && a.every((day, index) => day === b[index]);
