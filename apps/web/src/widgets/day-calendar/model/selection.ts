import type { ReactNode } from "react";
import type { DaySticker } from "~/entities/routine/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";

/** A range of days: one day while it has no end, the days from `from` to `to` after. */
export interface Picked {
  readonly from: LocalDate;
  readonly to?: LocalDate | undefined;
}

/**
 * What a press on `tapped` makes of the range: the first press is the start; a day after the start is the end; a day
 * before the start is the new start (the end is left empty); a press once the end is chosen starts a new range.
 */
export const nextPicked = (current: Picked | undefined, tapped: LocalDate): Picked => {
  if (current === undefined || current.to !== undefined) return { from: tapped };
  return tapped > current.from ? { from: current.from, to: tapped } : { from: tapped };
};

/** How a day stands in a range: the start or the end, a day between them, or none of these. */
export const standingIn = (
  picked: Picked | undefined,
  date: LocalDate,
): "edge" | "between" | undefined => {
  if (picked === undefined) return undefined;
  if (date === picked.from || date === picked.to) return "edge";
  return picked.to !== undefined && date > picked.from && date < picked.to ? "between" : undefined;
};

/** How a month's days are drawn and pressed: set by the calendar from the mode it is in, read by every cell. */
export interface PickView {
  /** `false` is a calendar that is only looked at. */
  readonly interactive: boolean;
  readonly standing: (date: LocalDate) => "edge" | "between" | undefined;
  readonly disabled: (date: LocalDate) => boolean;
  /** The day Tab stops on. */
  readonly tabStop: LocalDate | undefined;
  /** The days are places a row is dropped on. */
  readonly drop: boolean;
  /** The day a carried row is over: outlined, it is where the row would be put. */
  readonly dropOver?: string | undefined;
  readonly overlay:
    | ((date: LocalDate, day: { readonly stickers: ReadonlyArray<DaySticker> }) => ReactNode)
    | undefined;
}

/** A calendar with nothing chosen and nothing barred: every day is pressed (a view of one month that is not in a calendar). */
export const OPEN_PICK: PickView = {
  interactive: true,
  standing: () => undefined,
  disabled: () => false,
  tabStop: undefined,
  drop: false,
  overlay: undefined,
};
