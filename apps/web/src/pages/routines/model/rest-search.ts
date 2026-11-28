import type { LocalDate } from "~/shared/lib/dates.ts";

/**
 * What the rest page has been given, in its address: the routine it was opened from, and the choices of the form
 * as they are made (the routines, the days). The address is what the history keeps, so coming back from a day it
 * opened (`11/26 보기`) is coming back to the form as it was left.
 */
export interface RestSearch {
  /** The routine whose page the rest was opened from: chosen until the person chooses otherwise. */
  readonly routine?: string | undefined;
  readonly chosen?: ReadonlyArray<string> | undefined;
  readonly span?: "today" | "range" | undefined;
  readonly from?: LocalDate | undefined;
  readonly to?: LocalDate | undefined;
  readonly review?: LocalDate | undefined;
}

const text = (value: unknown): string | undefined =>
  typeof value === "string" ? value : undefined;

export const parseRestSearch = (search: Record<string, unknown>): RestSearch => ({
  routine: text(search["routine"]),
  chosen: Array.isArray(search["chosen"])
    ? search["chosen"].filter((id): id is string => typeof id === "string")
    : undefined,
  span: search["span"] === "today" || search["span"] === "range" ? search["span"] : undefined,
  from: text(search["from"]),
  to: text(search["to"]),
  review: text(search["review"]),
});
