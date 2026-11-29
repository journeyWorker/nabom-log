/**
 * The bands of a month: a plan over several days is one line across the cells of its days, in its category's colour. Each
 * band has a lane (a line of the cell it is drawn on), the same on every cell it crosses, so it is one straight line
 * and two bands that overlap are one above the other. The sticker of such a plan is on its last day's cell (`slots.ts`).
 */
import type { Entry } from "~/entities/plan-item/index.ts";
import type { Category } from "~/shared/api/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";

export interface Band {
  readonly key: string;
  readonly category: Category;
  readonly done: boolean;
  /** The first and the last day of the plan. */
  readonly from: LocalDate;
  readonly to: LocalDate;
  readonly lane: number;
}

/** The lanes a cell has room for: a third band over a day is counted for a reader and not drawn. */
export const MAX_LANES = 2;

/**
 * The bands of the plans over several days that are on the screen, longest-first from the earliest day, each in the
 * first lane that is free over all its days. A plan that was postponed is a trace and has none (the plan it became has).
 */
export const bandsOf = (entries: ReadonlyArray<Entry>): ReadonlyArray<Band> => {
  const spans = entries
    .filter((entry) => entry.when?.kind === "span" && entry.state !== "postponed")
    .toSorted((a, b) => a.on.localeCompare(b.on) || b.lastOn.localeCompare(a.lastOn));
  const placed: Array<Band> = [];
  for (const entry of spans) {
    let lane = 0;
    while (
      placed.some((band) => band.lane === lane && band.from <= entry.lastOn && entry.on <= band.to)
    )
      lane += 1;
    placed.push({
      key: entry.key,
      category: entry.category,
      done: entry.state === "done",
      from: entry.on,
      to: entry.lastOn,
      lane,
    });
  }
  return placed;
};

/** How many lanes the cells of a month hold: the most the bands of the month stand in, up to what a cell has room for. */
export const lanesOf = (bands: ReadonlyArray<Band>): number =>
  Math.min(
    MAX_LANES,
    bands.reduce((most, band) => Math.max(most, band.lane + 1), 0),
  );

/** The bands that cross a day. */
export const bandsOn = (bands: ReadonlyArray<Band>, day: LocalDate): ReadonlyArray<Band> =>
  bands.filter((band) => band.from <= day && day <= band.to);
