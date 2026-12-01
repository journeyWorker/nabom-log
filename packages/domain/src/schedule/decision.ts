import { compareDays } from "../calendar.ts";
import type { ScheduleEvent } from "./events.ts";
import type { KeptWhen, When } from "./values.ts";

/** Why a command is refused. The use case turns each into the failure of its operation. */
export const REFUSALS = [
  "exists",
  "missing",
  "series-exists",
  "series-missing",
  "blank-title",
  "nothing-to-change",
  "same-day",
  "past-day",
  "bad-target",
  "someday-kind",
  "bad-parent",
  "bad-actual",
  "no-actual-time",
  "not-done",
  "parent-missing",
  "too-many-children",
  "has-children",
  "moved",
  "done",
  "not-moved",
  "chain-done",
  "chain-ended",
  "bad-time",
  "bad-span",
  "someday-when",
  "date-locked",
  "no-today",
  "bad-rule",
  "bad-until",
  "bad-scope",
  "repeat-span",
  "order-repeats",
  "order-too-long",
] as const;
export type Refusal = (typeof REFUSALS)[number];

export type Decision =
  | { readonly refused: false; readonly events: ReadonlyArray<ScheduleEvent> }
  | { readonly refused: true; readonly refusal: Refusal };

export const accepted = (...events: ReadonlyArray<ScheduleEvent>): Decision => ({
  refused: false,
  events,
});
export const refused = (refusal: Refusal): Decision => ({ refused: true, refusal });

export const seriesRef = (id: string): { readonly kind: "plan-series"; readonly id: string } => ({
  kind: "plan-series",
  id,
});

/** What a plan keeps of a `when`: all day keeps nothing. */
export const keptOf = (when: When | undefined): KeptWhen | undefined =>
  when === undefined || when.kind === "allDay" ? undefined : when;

/**
 * Why a `when` cannot be, or nothing when it can: a time that ends is after it starts, and a plan over several days
 * ends after the day it is on.
 */
export const whenRefusal = (on: string, when: When | undefined): Refusal | undefined => {
  if (when?.kind === "timed" && when.end !== undefined && when.end <= when.start) return "bad-time";
  if (when?.kind === "span" && compareDays(when.to, on) <= 0) return "bad-span";
  return undefined;
};
