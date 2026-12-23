/**
 * The days a repeat makes, for the repeats that wait on the device (`overlay.ts`); the server makes the days of every
 * other. The library that counts them is a tenth of the app's code and most opens have no use for it, so it comes in a
 * file of its own, after the first screen is drawn (`app/load-ahead.ts`). When a repeat waits as the app opens, it comes
 * before the first screen (`repeatDaysFor`), so no row of the repeat arrives after the page. The file is kept on the
 * device with the rest of the app's (the worker's precache), with no connection too.
 */
import type { expandRrule } from "@nabom/domain/expand";
import type { OutboxRow } from "~/shared/outbox/index.ts";

/** The writes that make a repeat. */
const MAKES_REPEAT: ReadonlySet<string> = new Set(["plan-series.create", "plan-items.repeat"]);

let expand: typeof expandRrule | undefined;
let coming: Promise<void> | undefined;

const load = async (): Promise<void> => {
  try {
    ({ expandRrule: expand } = await import("@nabom/domain/expand"));
  } catch (error) {
    coming = undefined;
    throw error;
  }
};

/** Loads the library, once; one that could not be had is asked for again the next time. */
export const loadRepeatDays = (): Promise<void> => (coming ??= load());

/** Ready once the days of every repeat among `rows` can be drawn: at once when none of them makes one. */
export const repeatDaysFor = async (rows: ReadonlyArray<OutboxRow>): Promise<void> => {
  if (rows.some((row) => MAKES_REPEAT.has(row.operation))) await loadRepeatDays();
};

/**
 * The days a rule makes between `from` and `to`. Before the library has come it is the day the repeat starts on, which
 * is always its first; the server's answer to the write brings the others.
 */
export const repeatDays: typeof expandRrule = (rrule, start, from, to) => {
  if (expand !== undefined) return expand(rrule, start, from, to);
  return start >= from && start <= to ? [start] : [];
};
